use std::error::Error as _;
use std::fmt;
use std::future::Future;
use std::io;
use std::sync::{Arc, OnceLock};

use deadpool_postgres::{Client, Manager, ManagerConfig, Pool, PoolError, RecyclingMethod, Runtime};
use rustls::{ClientConfig, RootCertStore};
use tokio::time::{Instant, sleep, timeout_at};
use tokio_postgres::config::SslMode;
use tokio_postgres::types::ToSql;
use tokio_postgres::{Config, IsolationLevel, NoTls, Row};
use tokio_postgres_rustls::MakeRustlsConnect;

use crate::domain::attempt::{
    Attempts, Cause, ConnectionFate, ConstraintName, Decision, Declared, Failure, RandomBits,
    Repetition, SqlState, Stage, TransactionError, UnixSeconds,
};
use crate::domain::connection::{
    CaCertificates, ConnectionSettings, Endpoint, SessionOptions, TimeLimits,
};
use crate::domain::record::UnreadableRows;
use crate::domain::schema::{Migration, RecordedVersion, SchemaVersion};

pub mod bearer;
pub mod exchange;
mod rows;
pub mod session;

const POOL_SIZE: usize = 10;
const MIGRATION_LOCK: i64 = 0x7361_6e69_7761_0001;

const READ_STATE: &str = "SELECT (SELECT version FROM saniwa_schema_version), \
    floor(extract(epoch FROM transaction_timestamp()))::bigint";
const FIND_TABLE: &str = "SELECT EXISTS (SELECT 1 FROM pg_catalog.pg_tables \
    WHERE schemaname = current_schema() AND tablename = 'saniwa_schema_version')";
const READ_VERSION: &str = "SELECT version FROM saniwa_schema_version";
const CREATE_TABLE: &str = "CREATE TABLE saniwa_schema_version (version integer NOT NULL);
CREATE UNIQUE INDEX saniwa_schema_version_one_row ON saniwa_schema_version ((true));
CREATE TABLE saniwa_session (
    session_digest bytea NOT NULL,
    user_id text NOT NULL,
    signed_in_at bigint NOT NULL,
    idle_until bigint NOT NULL,
    expires_at bigint NOT NULL,
    ended boolean NOT NULL,
    CONSTRAINT saniwa_session_pkey PRIMARY KEY (session_digest),
    CONSTRAINT saniwa_session_digest_length CHECK (octet_length(session_digest) = 32),
    CONSTRAINT saniwa_session_user_id_filled CHECK (user_id <> ''),
    CONSTRAINT saniwa_session_times_not_negative
        CHECK (signed_in_at >= 0 AND idle_until >= 0 AND expires_at >= 0)
);
CREATE TABLE saniwa_authorization_code (
    code_digest bytea NOT NULL,
    client_id text NOT NULL,
    oauth_version text NOT NULL,
    client_kind text NOT NULL,
    expires_at bigint NOT NULL,
    redirect_uri text NOT NULL,
    code_challenge text,
    nonce text,
    used_token_digest bytea,
    CONSTRAINT saniwa_authorization_code_pkey PRIMARY KEY (code_digest),
    CONSTRAINT saniwa_authorization_code_client_key UNIQUE (code_digest, client_id),
    CONSTRAINT saniwa_authorization_code_used_token_digest_key UNIQUE (used_token_digest),
    CONSTRAINT saniwa_authorization_code_digest_length CHECK (octet_length(code_digest) = 32),
    CONSTRAINT saniwa_authorization_code_client_id_filled CHECK (client_id <> ''),
    CONSTRAINT saniwa_authorization_code_oauth_version_known
        CHECK (oauth_version IN ('oauth_2_0', 'oauth_2_1')),
    CONSTRAINT saniwa_authorization_code_client_kind_known
        CHECK (client_kind IN ('confidential', 'public')),
    CONSTRAINT saniwa_authorization_code_expires_at_not_negative CHECK (expires_at >= 0),
    CONSTRAINT saniwa_authorization_code_redirect_uri_filled CHECK (redirect_uri <> ''),
    CONSTRAINT saniwa_authorization_code_code_challenge_form
        CHECK (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
    CONSTRAINT saniwa_authorization_code_nonce_filled CHECK (nonce <> ''),
    CONSTRAINT saniwa_authorization_code_used_token_digest_length
        CHECK (octet_length(used_token_digest) = 32),
    CONSTRAINT saniwa_authorization_code_challenge_or_nonce CHECK (
        code_challenge IS NOT NULL
        OR (oauth_version = 'oauth_2_0' AND client_kind = 'confidential' AND nonce IS NOT NULL)
    )
);
CREATE TABLE saniwa_code_binding (
    code_digest bytea NOT NULL,
    client_id text NOT NULL,
    user_id text NOT NULL,
    session_digest bytea NOT NULL,
    signed_in_at bigint NOT NULL,
    CONSTRAINT saniwa_code_binding_pkey PRIMARY KEY (code_digest),
    CONSTRAINT saniwa_code_binding_code_fkey FOREIGN KEY (code_digest, client_id)
        REFERENCES saniwa_authorization_code (code_digest, client_id),
    CONSTRAINT saniwa_code_binding_user_id_filled CHECK (user_id <> ''),
    CONSTRAINT saniwa_code_binding_session_digest_length
        CHECK (octet_length(session_digest) = 32),
    CONSTRAINT saniwa_code_binding_signed_in_at_not_negative CHECK (signed_in_at >= 0)
);
CREATE TABLE saniwa_access_token (
    token_digest bytea NOT NULL,
    code_digest bytea NOT NULL,
    client_id text NOT NULL,
    session_digest bytea NOT NULL,
    expires_at bigint NOT NULL,
    revoked boolean NOT NULL,
    CONSTRAINT saniwa_access_token_pkey PRIMARY KEY (token_digest),
    CONSTRAINT saniwa_access_token_code_digest_key UNIQUE (code_digest),
    CONSTRAINT saniwa_access_token_code_fkey FOREIGN KEY (code_digest, client_id)
        REFERENCES saniwa_authorization_code (code_digest, client_id),
    CONSTRAINT saniwa_access_token_digest_length CHECK (octet_length(token_digest) = 32),
    CONSTRAINT saniwa_access_token_session_digest_length
        CHECK (octet_length(session_digest) = 32),
    CONSTRAINT saniwa_access_token_expires_at_not_negative CHECK (expires_at >= 0)
)";
const WRITE_VERSION: &str = "INSERT INTO saniwa_schema_version (version) VALUES ($1)";

pub trait Operation: Sync {
    type Output: Send;

    fn repetition(&self) -> Repetition {
        Repetition::AfterConflict
    }

    fn retried_constraints(&self) -> &[ConstraintName] {
        &[]
    }

    fn run(
        &self,
        transaction: &Transaction<'_>,
        now: UnixSeconds,
    ) -> impl Future<Output = Result<Self::Output, OperationError>> + Send;
}

pub struct Transaction<'a> {
    inner: deadpool_postgres::Transaction<'a>,
    failure: OnceLock<Cause>,
}

impl Transaction<'_> {
    pub async fn query_opt(
        &self,
        statement: &str,
        parameters: &[&(dyn ToSql + Sync)],
    ) -> Result<Option<Row>, OperationError> {
        self.track(self.inner.query_opt(statement, parameters)).await
    }

    pub async fn query(
        &self,
        statement: &str,
        parameters: &[&(dyn ToSql + Sync)],
    ) -> Result<Vec<Row>, OperationError> {
        self.track(self.inner.query(statement, parameters)).await
    }

    pub async fn execute(
        &self,
        statement: &str,
        parameters: &[&(dyn ToSql + Sync)],
    ) -> Result<u64, OperationError> {
        self.track(self.inner.execute(statement, parameters)).await
    }

    async fn track<T>(
        &self,
        statement: impl Future<Output = Result<T, tokio_postgres::Error>>,
    ) -> Result<T, OperationError> {
        let mut abandoned = Abandoned(Some(&self.failure));
        let result = statement.await;
        abandoned.0 = None;
        result.map_err(|error| {
            let cause = cause_of(&error);
            let _ = self.failure.set(cause.clone());
            OperationError::Statement(StatementFailed(cause))
        })
    }
}

// A statement that is no longer awaited still runs, and nothing else would see it fail.
struct Abandoned<'a>(Option<&'a OnceLock<Cause>>);

impl Drop for Abandoned<'_> {
    fn drop(&mut self) {
        if let Some(failure) = self.0 {
            let _ = failure.set(Cause::TimedOut);
        }
    }
}

#[derive(Debug)]
pub struct StatementFailed(Cause);

#[derive(Debug)]
pub enum OperationError {
    Statement(StatementFailed),
    UnreadableRow,
}

impl From<UnreadableRows> for OperationError {
    fn from(_: UnreadableRows) -> Self {
        Self::UnreadableRow
    }
}

impl OperationError {
    fn into_failure(self) -> Failure {
        match self {
            Self::Statement(StatementFailed(cause)) => database(Stage::BeforeCommit, cause),
            Self::UnreadableRow => Failure::UnreadableRow,
        }
    }
}

#[must_use]
pub struct Committed<T>(T);

impl<T> Committed<T> {
    pub fn get(&self) -> &T {
        &self.0
    }

    pub fn into_inner(self) -> T {
        self.0
    }
}

impl<T> fmt::Debug for Committed<T> {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("Committed(..)")
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SetupError {
    UntrustedCertificate,
    Tls,
    Pool,
}

pub struct Database {
    pool: Pool,
    limits: TimeLimits,
}

impl Database {
    pub fn new(settings: &ConnectionSettings, limits: TimeLimits) -> Result<Self, SetupError> {
        let mut config = Config::new();
        config
            .port(settings.port.get())
            .dbname(settings.database.as_str())
            .user(settings.user.as_str())
            .options(SessionOptions::new(&settings.schema, &limits).as_str());
        if let Some(password) = &settings.password {
            config.password(password.as_bytes());
        }
        let recycling = ManagerConfig { recycling_method: RecyclingMethod::Verified };
        let manager = match &settings.endpoint {
            Endpoint::UnixSocket(directory) => {
                config.host_path(directory.as_path()).ssl_mode(SslMode::Disable);
                Manager::from_config(config, NoTls, recycling)
            }
            Endpoint::Loopback(address) => {
                config.host(address.get().to_string()).ssl_mode(SslMode::Disable);
                Manager::from_config(config, NoTls, recycling)
            }
            Endpoint::Remote { host, trusted } => {
                config.host(host.as_str()).ssl_mode(SslMode::Require);
                Manager::from_config(config, tls(trusted)?, recycling)
            }
        };
        let pool = Pool::builder(manager)
            .max_size(POOL_SIZE)
            .runtime(Runtime::Tokio1)
            .wait_timeout(Some(limits.pool_wait))
            .create_timeout(Some(limits.connect))
            .recycle_timeout(Some(limits.connect))
            .build()
            .map_err(|_| SetupError::Pool)?;
        Ok(Self { pool, limits })
    }

    pub async fn migrate(&self) -> Result<(), TransactionError> {
        let declared =
            Declared { repetition: Repetition::AfterConflict, retried_constraints: &[] };
        repeat(declared, || self.migration()).await.map(Committed::into_inner)
    }

    pub async fn check_schema(&self) -> Result<(), TransactionError> {
        self.execute(&SchemaCheck).await.map(Committed::into_inner)
    }

    pub async fn execute<O: Operation>(
        &self,
        operation: &O,
    ) -> Result<Committed<O::Output>, TransactionError> {
        let declared = Declared {
            repetition: operation.repetition(),
            retried_constraints: operation.retried_constraints(),
        };
        repeat(declared, || self.attempt(operation)).await
    }

    async fn attempt<O: Operation>(&self, operation: &O) -> Result<Committed<O::Output>, Failure> {
        let mut lease = Lease(None);
        let client = lease.0.insert(self.connection().await?);
        let deadline = Instant::now() + self.limits.attempt;
        let result = commit_within(deadline, run(client, operation)).await;
        lease.settle(&result);
        result
    }

    async fn migration(&self) -> Result<Committed<()>, Failure> {
        let mut lease = Lease(None);
        let client = lease.0.insert(self.connection().await?);
        let deadline = Instant::now() + self.limits.attempt;
        let result = commit_within(deadline, upgrade(client)).await;
        lease.settle(&result);
        result
    }

    async fn connection(&self) -> Result<Client, Failure> {
        self.pool.get().await.map_err(|error| database(Stage::Connect, pool_cause(error)))
    }
}

// Dropping the lease closes the connection, also when the caller stops awaiting the attempt.
struct Lease(Option<Client>);

impl Lease {
    fn settle<T>(mut self, result: &Result<T, Failure>) {
        let fate = result.as_ref().err().map_or(ConnectionFate::Reusable, Failure::connection);
        if fate == ConnectionFate::Reusable {
            drop(self.0.take());
        }
    }
}

impl Drop for Lease {
    fn drop(&mut self) {
        if let Some(client) = self.0.take() {
            drop(Client::take(client));
        }
    }
}

struct SchemaCheck;

impl Operation for SchemaCheck {
    type Output = ();

    async fn run(&self, _: &Transaction<'_>, _: UnixSeconds) -> Result<(), OperationError> {
        Ok(())
    }
}

fn tls(trusted: &CaCertificates) -> Result<MakeRustlsConnect, SetupError> {
    let mut roots = RootCertStore::empty();
    for certificate in trusted.certificates() {
        roots.add(certificate.clone()).map_err(|_| SetupError::UntrustedCertificate)?;
    }
    let provider = Arc::new(rustls::crypto::aws_lc_rs::default_provider());
    let config = ClientConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()
        .map_err(|_| SetupError::Tls)?
        .with_root_certificates(roots)
        .with_no_client_auth();
    Ok(MakeRustlsConnect::new(config))
}

async fn repeat<T, F>(
    declared: Declared<'_>,
    mut attempt: impl FnMut() -> F,
) -> Result<T, TransactionError>
where
    F: Future<Output = Result<T, Failure>>,
{
    let mut attempts = Attempts::first();
    loop {
        let failure = match attempt().await {
            Ok(value) => return Ok(value),
            Err(failure) => failure,
        };
        match attempts.after(failure, declared) {
            Decision::Retry { next, delay } => {
                sleep(delay.within(random_bits())).await;
                attempts = next;
            }
            Decision::Stop(error) => return Err(error),
        }
    }
}

async fn commit_within<'a, T>(
    deadline: Instant,
    work: impl Future<Output = Result<(deadpool_postgres::Transaction<'a>, T), Failure>>,
) -> Result<Committed<T>, Failure> {
    let (transaction, output) = timeout_at(deadline, work)
        .await
        .map_err(|_| database(Stage::BeforeCommit, Cause::TimedOut))??;
    match timeout_at(deadline, transaction.commit()).await {
        Ok(Ok(())) => Ok(Committed(output)),
        Ok(Err(error)) => Err(database(Stage::Commit, cause_of(&error))),
        Err(_) => Err(database(Stage::Commit, Cause::TimedOut)),
    }
}

async fn run<'a, O: Operation>(
    client: &'a mut Client,
    operation: &O,
) -> Result<(deadpool_postgres::Transaction<'a>, O::Output), Failure> {
    #[expect(clippy::disallowed_methods)]
    let begin = client.build_transaction().isolation_level(IsolationLevel::Serializable).start();
    let inner = begin.await.map_err(before_commit)?;

    let state = inner
        .query_one(READ_STATE, &[])
        .await
        .map_err(|error| Failure::while_reading_schema(cause_of(&error)))?;
    let version: Option<i32> = state.try_get(0).map_err(|_| Failure::UnreadableRow)?;
    let now = state.try_get(1).map(UnixSeconds::new).map_err(|_| Failure::UnreadableRow)?;
    RecordedVersion::of_row(version.map(SchemaVersion::new)).for_use().map_err(Failure::Schema)?;

    let transaction = Transaction { inner, failure: OnceLock::new() };
    let outcome = operation.run(&transaction, now).await;
    let Transaction { inner, failure } = transaction;
    // PostgreSQL answers COMMIT after a failed statement with a rollback that looks like success.
    if let Some(cause) = failure.into_inner() {
        return Err(database(Stage::BeforeCommit, cause));
    }
    let output = outcome.map_err(OperationError::into_failure)?;
    Ok((inner, output))
}

async fn upgrade(
    client: &mut Client,
) -> Result<(deadpool_postgres::Transaction<'_>, ()), Failure> {
    // Each statement after the lock needs a new snapshot to see what the previous holder committed.
    #[expect(clippy::disallowed_methods)]
    let begin = client.build_transaction().isolation_level(IsolationLevel::ReadCommitted).start();
    let transaction = begin.await.map_err(before_commit)?;
    transaction
        .batch_execute(&format!("SELECT pg_advisory_xact_lock({MIGRATION_LOCK})"))
        .await
        .map_err(before_commit)?;

    let found: bool = transaction
        .query_one(FIND_TABLE, &[])
        .await
        .map_err(before_commit)?
        .try_get(0)
        .map_err(|_| Failure::UnreadableRow)?;
    let recorded = if found {
        let row = transaction.query_opt(READ_VERSION, &[]).await.map_err(before_commit)?;
        let version = row
            .map(|row| row.try_get(0).map(SchemaVersion::new))
            .transpose()
            .map_err(|_| Failure::UnreadableRow)?;
        RecordedVersion::of_row(version)
    } else {
        RecordedVersion::NoTable
    };

    let migration = recorded.for_migration().map_err(Failure::Schema)?;
    if migration == Migration::CreateTable {
        transaction.batch_execute(CREATE_TABLE).await.map_err(before_commit)?;
    }
    if migration != Migration::UpToDate {
        transaction
            .execute(WRITE_VERSION, &[&SchemaVersion::CURRENT.get()])
            .await
            .map_err(before_commit)?;
    }
    Ok((transaction, ()))
}

fn one_row(changed: u64) -> Result<(), OperationError> {
    (changed == 1).then_some(()).ok_or(OperationError::UnreadableRow)
}

fn database(stage: Stage, cause: Cause) -> Failure {
    Failure::Database { stage, cause }
}

fn before_commit(error: tokio_postgres::Error) -> Failure {
    database(Stage::BeforeCommit, cause_of(&error))
}

// The error of the library carries the DETAIL of the server, so only these parts leave this module.
fn cause_of(error: &tokio_postgres::Error) -> Cause {
    if let Some(server) = error.as_db_error() {
        Cause::Server {
            state: SqlState::new(server.code().code()),
            constraint: server.constraint().map(ConstraintName::new),
        }
    } else if error.is_closed() || error.source().is_some_and(|source| source.is::<io::Error>()) {
        Cause::ConnectionLost
    } else {
        Cause::Rejected
    }
}

fn pool_cause(error: PoolError) -> Cause {
    match error {
        PoolError::Timeout(_) => Cause::TimedOut,
        PoolError::Backend(error) => cause_of(&error),
        PoolError::Closed | PoolError::NoRuntimeSpecified | PoolError::PostCreateHook(_) => {
            Cause::ConnectionLost
        }
    }
}

fn random_bits() -> RandomBits {
    let mut bytes = [0; 8];
    // A failed generator leaves a delay of zero, which is no reason to fail the operation.
    let _ = aws_lc_rs::rand::fill(&mut bytes);
    RandomBits::new(u64::from_ne_bytes(bytes))
}
