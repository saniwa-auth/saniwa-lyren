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

const TABLES: &str = "
    CREATE TABLE IF NOT EXISTS saniwa_lyren_codes (
        code TEXT PRIMARY KEY,
        client_id TEXT NOT NULL,
        expires_at BIGINT NOT NULL,
        version SMALLINT NOT NULL,
        with_challenge BOOLEAN NOT NULL,
        public_client BOOLEAN NOT NULL,
        used_by TEXT
    );
    CREATE TABLE IF NOT EXISTS saniwa_lyren_tokens (
        token TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        client_id TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('active', 'revoked'))
    )";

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

// The connection stays private so that no caller can wrap an operation in its own transaction.
pub struct PostgresStorage {
    client: Client,
}

impl PostgresStorage {
    pub fn connect(config: &Config) -> Result<Self, StorageError> {
        let mut client = config.connect(NoTls).map_err(failure)?;
        client
            .batch_execute("SET default_transaction_isolation = 'read committed'")
            .map_err(failure)?;
        Ok(Self { client })
    }

    pub fn create_tables(&mut self) -> Result<(), StorageError> {
        self.client.batch_execute(TABLES).map_err(failure)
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
        let inserted = self
            .client
            .execute(
                "INSERT INTO saniwa_lyren_codes \
                 (code, client_id, expires_at, version, with_challenge, public_client) \
                 VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (code) DO NOTHING",
                &[
                    &code.as_str(),
                    &client_id,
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
    }

    fn find(&mut self, code: &AuthorizationCode) -> Result<CodeState, StorageError> {
        let Some(row) = self
            .client
            .query_opt(
                "SELECT client_id, expires_at, version, with_challenge, public_client, used_by \
                 FROM saniwa_lyren_codes WHERE code = $1",
                &[&code.as_str()],
            )
            .map_err(failure)?
        else {
            return Ok(CodeState::Absent);
        };
        let columns = GrantColumns {
            client_id: row.try_get(0).map_err(failure)?,
            expires_at: row.try_get(1).map_err(failure)?,
            version: row.try_get(2).map_err(failure)?,
            with_challenge: row.try_get(3).map_err(failure)?,
            public_client: row.try_get(4).map_err(failure)?,
        };
        decode_code(&columns, row.try_get(5).map_err(failure)?).map_err(|_| corrupt())
    }

    fn exchange(&mut self, record: &ExchangeRecord) -> Result<Exchanged, StorageError> {
        let code = record.code.as_str();
        let token = record.token.as_str();
        // Dropping the transaction before the commit rolls it back.
        let mut transaction = self
            .client
            .build_transaction()
            .isolation_level(IsolationLevel::ReadCommitted)
            .start()
            .map_err(failure)?;
        let claimed = transaction
            .execute(
                "UPDATE saniwa_lyren_codes SET used_by = $2 WHERE code = $1 AND used_by IS NULL",
                &[&code, &token],
            )
            .map_err(failure)?;
        if claimed != 1 {
            return Ok(Exchanged::CodeNotUnused);
        }
        let recorded = transaction
            .execute(
                "INSERT INTO saniwa_lyren_tokens (token, code, client_id, status) \
                 VALUES ($1, $2, $3, 'active') ON CONFLICT (token) DO NOTHING",
                &[&token, &code, &record.granted.client.as_str()],
            )
            .map_err(failure)?;
        if recorded != 1 {
            return Ok(Exchanged::TokenTaken);
        }
        transaction.commit().map_err(failure)?;
        Ok(Exchanged::Exchanged)
    }

    fn revoke(&mut self, record: &ReplayRecord) -> Result<Revocation, StorageError> {
        let revoked = self
            .client
            .execute(
                "UPDATE saniwa_lyren_tokens SET status = 'revoked' \
                 WHERE token = $1 AND code = $2",
                &[&record.token.as_str(), &record.code.as_str()],
            )
            .map_err(failure)?;
        Ok(if revoked == 1 {
            Revocation::Revoked
        } else {
            Revocation::TokenNotRecorded
        })
    }
}

impl Inspect for PostgresStorage {
    fn token(&mut self, token: &TokenId) -> Result<TokenSlot, StorageError> {
        let Some(row) = self
            .client
            .query_opt(
                "SELECT code, client_id, status FROM saniwa_lyren_tokens WHERE token = $1",
                &[&token.as_str()],
            )
            .map_err(failure)?
        else {
            return Ok(TokenSlot::NoToken);
        };
        let code = AuthorizationCode::new(row.try_get(0).map_err(failure)?);
        let client = ClientId::new(row.try_get(1).map_err(failure)?);
        let status = match row.try_get(2).map_err(failure)? {
            "active" => TokenStatus::Active,
            "revoked" => TokenStatus::Revoked,
            _ => return Err(corrupt()),
        };
        Ok(TokenSlot::TokenOf(IssuedToken {
            code: code.map_err(|_| corrupt())?,
            client: client.map_err(|_| corrupt())?,
            status,
        }))
    }

    fn engine(&mut self) -> Result<Engine, StorageError> {
        let row = self
            .client
            .query_one("SHOW server_version", &[])
            .map_err(failure)?;
        let version: &str = row.try_get(0).map_err(failure)?;
        Ok(Engine::new(format!("PostgreSQL {version}")))
    }
}
