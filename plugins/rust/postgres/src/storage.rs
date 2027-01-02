use postgres::error::SqlState;
use postgres::{Client, Config, IsolationLevel, NoTls};
use saniwa_lyren_plugin::conformance::{Engine, Inspect};
use saniwa_lyren_plugin::rules::{
    AuthorizationCode, ClientId, CodeState, ExchangeRecord, Grant, IssuedToken, ReplayRecord,
    TokenId, TokenSlot, TokenStatus,
};
use saniwa_lyren_plugin::{
    Cause, Exchanged, GrantCodec, Issued, Revocation, Storage, StorageError,
};

use crate::codec::{GrantColumns, PostgresCodec, decode_code};

// The keys are hashes, because a B-tree index entry cannot hold a long identifier.
const TABLES: &str = "
    CREATE TABLE IF NOT EXISTS saniwa_lyren_codes (
        code BYTEA NOT NULL,
        code_hash BYTEA GENERATED ALWAYS AS (sha256(code)) STORED PRIMARY KEY,
        client_id BYTEA NOT NULL,
        expires_at BIGINT NOT NULL,
        version SMALLINT NOT NULL,
        with_challenge BOOLEAN NOT NULL,
        public_client BOOLEAN NOT NULL,
        used_by BYTEA
    );
    CREATE TABLE IF NOT EXISTS saniwa_lyren_tokens (
        token BYTEA NOT NULL,
        token_hash BYTEA GENERATED ALWAYS AS (sha256(token)) STORED PRIMARY KEY,
        code BYTEA NOT NULL,
        client_id BYTEA NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('active', 'revoked'))
    )";

// IF NOT EXISTS does not stop two concurrent creations from failing.
const SCHEMA_LOCK: i64 = 0x5341_4e49_5741;

// Identifiers are stored as bytes, because TEXT cannot hold NUL.
fn bytes(identifier: &str) -> &[u8] {
    identifier.as_bytes()
}

fn text(bytes: Vec<u8>) -> Result<String, StorageError> {
    String::from_utf8(bytes).map_err(|_| corrupt())
}

// The error of the driver is not kept, because its detail can quote a stored value.
fn failure(error: postgres::Error) -> StorageError {
    match error.code() {
        Some(&SqlState::T_R_SERIALIZATION_FAILURE | &SqlState::T_R_DEADLOCK_DETECTED) => {
            StorageError::Serialization
        }
        Some(state) => StorageError::Failed(Cause::new(format!("SQLSTATE {}", state.code()))),
        None => StorageError::Failed(Cause::new("the database client failed")),
    }
}

fn corrupt() -> StorageError {
    StorageError::Failed(Cause::new("a stored value is corrupt"))
}

fn open(config: &Config) -> Result<Client, StorageError> {
    let mut client = config.connect(NoTls).map_err(failure)?;
    client
        .batch_execute("SET default_transaction_isolation = 'read committed'")
        .map_err(failure)?;
    Ok(client)
}

// The connection stays private so that no caller can wrap an operation in its own transaction.
pub struct PostgresStorage {
    config: Config,
    client: Option<Client>,
}

impl PostgresStorage {
    pub fn connect(config: &Config) -> Result<Self, StorageError> {
        Ok(Self {
            client: Some(open(config)?),
            config: config.clone(),
        })
    }

    pub fn create_tables(&mut self) -> Result<(), StorageError> {
        self.with_client(|client| {
            let mut transaction = client.transaction().map_err(failure)?;
            transaction
                .execute("SELECT pg_advisory_xact_lock($1)", &[&SCHEMA_LOCK])
                .map_err(failure)?;
            transaction.batch_execute(TABLES).map_err(failure)?;
            transaction.commit().map_err(failure)
        })
    }

    // A failed operation is never run again here, because a lost write may have been committed.
    fn with_client<T>(
        &mut self,
        operation: impl FnOnce(&mut Client) -> Result<T, StorageError>,
    ) -> Result<T, StorageError> {
        let mut client = match self.client.take() {
            Some(client) => client,
            None => open(&self.config).map_err(|_| StorageError::ConnectionLost)?,
        };
        let result = operation(&mut client);
        if result.is_err() && client.batch_execute("SELECT 1").is_err() {
            return Err(StorageError::ConnectionLost);
        }
        self.client = Some(client);
        result
    }
}

impl Storage for PostgresStorage {
    fn issue(&mut self, code: &AuthorizationCode, grant: &Grant) -> Result<Issued, StorageError> {
        let GrantColumns {
            client_id,
            expires_at,
            version,
            with_challenge,
            public_client,
        } = PostgresCodec::encode(grant);
        self.with_client(|client| {
            let inserted = client
                .execute(
                    "INSERT INTO saniwa_lyren_codes \
                     (code, client_id, expires_at, version, with_challenge, public_client) \
                     VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (code_hash) DO NOTHING",
                    &[
                        &bytes(code.as_str()),
                        &bytes(&client_id),
                        &expires_at,
                        &version,
                        &with_challenge,
                        &public_client,
                    ],
                )
                .map_err(failure)?;
            Ok(if inserted == 1 {
                Issued::Saved
            } else {
                Issued::AlreadyRegistered
            })
        })
    }

    fn find(&mut self, code: &AuthorizationCode) -> Result<CodeState, StorageError> {
        self.with_client(|client| {
            let Some(row) = client
                .query_opt(
                    "SELECT client_id, expires_at, version, with_challenge, public_client, used_by \
                     FROM saniwa_lyren_codes WHERE code_hash = sha256($1) AND code = $1",
                    &[&bytes(code.as_str())],
                )
                .map_err(failure)?
            else {
                return Ok(CodeState::Absent);
            };
            let columns = GrantColumns {
                client_id: text(row.try_get(0).map_err(failure)?)?,
                expires_at: row.try_get(1).map_err(failure)?,
                version: row.try_get(2).map_err(failure)?,
                with_challenge: row.try_get(3).map_err(failure)?,
                public_client: row.try_get(4).map_err(failure)?,
            };
            let used_by: Option<Vec<u8>> = row.try_get(5).map_err(failure)?;
            decode_code(&columns, used_by.map(text).transpose()?).map_err(|_| corrupt())
        })
    }

    fn exchange(&mut self, record: &ExchangeRecord) -> Result<Exchanged, StorageError> {
        let code = bytes(record.code.as_str());
        let token = bytes(record.token.as_str());
        self.with_client(|client| {
            // Dropping the transaction before the commit rolls it back.
            let mut transaction = client
                .build_transaction()
                .isolation_level(IsolationLevel::ReadCommitted)
                .start()
                .map_err(failure)?;
            let claimed = transaction
                .execute(
                    "UPDATE saniwa_lyren_codes SET used_by = $2 \
                     WHERE code_hash = sha256($1) AND code = $1 AND used_by IS NULL",
                    &[&code, &token],
                )
                .map_err(failure)?;
            if claimed != 1 {
                return Ok(Exchanged::CodeNotUnused);
            }
            let recorded = transaction
                .execute(
                    "INSERT INTO saniwa_lyren_tokens (token, code, client_id, status) \
                     VALUES ($1, $2, $3, 'active') ON CONFLICT (token_hash) DO NOTHING",
                    &[&token, &code, &bytes(record.granted.client.as_str())],
                )
                .map_err(failure)?;
            if recorded != 1 {
                return Ok(Exchanged::TokenTaken);
            }
            transaction.commit().map_err(failure)?;
            Ok(Exchanged::Exchanged)
        })
    }

    fn revoke(&mut self, record: &ReplayRecord) -> Result<Revocation, StorageError> {
        self.with_client(|client| {
            let revoked = client
                .execute(
                    "UPDATE saniwa_lyren_tokens SET status = 'revoked' \
                     WHERE token_hash = sha256($1) AND token = $1 AND code = $2",
                    &[
                        &bytes(record.token.as_str()),
                        &bytes(record.code.as_str()),
                    ],
                )
                .map_err(failure)?;
            Ok(if revoked == 1 {
                Revocation::Revoked
            } else {
                Revocation::TokenNotRecorded
            })
        })
    }
}

impl Inspect for PostgresStorage {
    type Codec = PostgresCodec;

    fn token(&mut self, token: &TokenId) -> Result<TokenSlot, StorageError> {
        self.with_client(|client| {
            let Some(row) = client
                .query_opt(
                    "SELECT code, client_id, status FROM saniwa_lyren_tokens \
                     WHERE token_hash = sha256($1) AND token = $1",
                    &[&bytes(token.as_str())],
                )
                .map_err(failure)?
            else {
                return Ok(TokenSlot::NoToken);
            };
            let code = text(row.try_get(0).map_err(failure)?)?;
            let client_id = text(row.try_get(1).map_err(failure)?)?;
            let status = match row.try_get(2).map_err(failure)? {
                "active" => TokenStatus::Active,
                "revoked" => TokenStatus::Revoked,
                _ => return Err(corrupt()),
            };
            Ok(TokenSlot::TokenOf(IssuedToken {
                code: AuthorizationCode::new(code).map_err(|_| corrupt())?,
                client: ClientId::new(client_id).map_err(|_| corrupt())?,
                status,
            }))
        })
    }

    fn engine(&mut self) -> Result<Engine, StorageError> {
        self.with_client(|client| {
            let row = client
                .query_one("SHOW server_version", &[])
                .map_err(failure)?;
            let version: &str = row.try_get(0).map_err(failure)?;
            Ok(Engine::new(format!("PostgreSQL {version}")))
        })
    }
}
