use std::net::{IpAddr, Ipv4Addr};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicI32, AtomicU64, AtomicUsize, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use saniwa_server::domain::attempt::{
    ConstraintName, Repetition, SqlState, TransactionError, UnixSeconds,
};
use saniwa_server::domain::connection::{
    CaCertificates, CaPem, ConnectionSettings, DatabaseName, Endpoint, LoopbackAddress, Port,
    RemoteHost, SchemaName, TimeLimits, UserName,
};
use saniwa_server::domain::schema::{SchemaError, SchemaVersion};
use saniwa_server::storage::{Committed, Database, Operation, OperationError, Transaction};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::time::{Instant, timeout};
use tokio_postgres::types::FromSql;
use tokio_postgres::{Client, Config, NoTls, Row};

const PORT: &str = "SANIWA_SERVER_POSTGRES_PORT";
const CA: &str = "SANIWA_SERVER_POSTGRES_CA";
const OTHER_CA: &str = "SANIWA_SERVER_POSTGRES_OTHER_CA";
const DEADLINE: Duration = Duration::from_secs(60);

static CREATED: AtomicU64 = AtomicU64::new(0);

fn variable(name: &str) -> String {
    std::env::var(name)
        .unwrap_or_else(|_| panic!("set {name}, as scripts/check-server.sh does"))
}

fn postgres_port() -> u16 {
    variable(PORT).parse().expect("the port is a number")
}

fn certificates(name: &str) -> CaCertificates {
    let pem = std::fs::read(variable(name)).expect("the CA certificate is readable");
    CaCertificates::from_pem(CaPem::new(&pem)).expect("the file holds a certificate")
}

fn loopback() -> Endpoint {
    let address = LoopbackAddress::new(IpAddr::V4(Ipv4Addr::LOCALHOST)).unwrap();
    Endpoint::Loopback(address)
}

fn remote(host: &str, trusted: CaCertificates) -> Endpoint {
    Endpoint::Remote { host: RemoteHost::new(host).unwrap(), trusted }
}

fn settings(endpoint: Endpoint, port: u16, schema: &str) -> ConnectionSettings {
    ConnectionSettings {
        endpoint,
        port: Port::new(port).unwrap(),
        database: DatabaseName::new("postgres").unwrap(),
        user: UserName::new("postgres").unwrap(),
        password: None,
        schema: SchemaName::new(schema).unwrap(),
    }
}

async fn connect(port: u16, schema: &str) -> Client {
    let mut config = Config::new();
    config
        .host("127.0.0.1")
        .port(port)
        .user("postgres")
        .dbname("postgres")
        .options(format!("-c search_path={schema}"));
    let (client, connection) = config.connect(NoTls).await.expect("PostgreSQL is reachable");
    tokio::spawn(connection);
    client
}

// A schema of its own, so that the tests do not share any state.
struct Area {
    port: u16,
    schema: String,
}

impl Area {
    async fn empty() -> Self {
        let port = postgres_port();
        let nanoseconds = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let number = CREATED.fetch_add(1, Ordering::Relaxed);
        let schema = format!("saniwa_server_{}_{nanoseconds}_{number}", std::process::id());
        connect(port, &schema)
            .await
            .batch_execute(&format!("CREATE SCHEMA {schema}"))
            .await
            .expect("the schema is created");
        Self { port, schema }
    }

    async fn migrated() -> Self {
        let area = Self::empty().await;
        area.database().migrate().await.expect("the schema is migrated");
        area
    }

    async fn with_entries() -> Self {
        let area = Self::migrated().await;
        area.admin()
            .await
            .batch_execute(
                "CREATE TABLE entry (id integer NOT NULL, CONSTRAINT entry_key UNIQUE (id))",
            )
            .await
            .unwrap();
        area
    }

    fn database_at(&self, endpoint: Endpoint, port: u16) -> Database {
        Database::new(&settings(endpoint, port, &self.schema), TimeLimits::default()).unwrap()
    }

    fn database(&self) -> Database {
        self.database_at(loopback(), self.port)
    }

    async fn admin(&self) -> Client {
        connect(self.port, &self.schema).await
    }
}

impl Drop for Area {
    fn drop(&mut self) {
        let (port, schema) = (self.port, self.schema.clone());
        let removal = std::thread::spawn(move || {
            let runtime =
                tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
            runtime.block_on(async {
                let admin = connect(port, &schema).await;
                let _ = admin.batch_execute(&format!("DROP SCHEMA {schema} CASCADE")).await;
            });
        });
        let _ = removal.join();
    }
}

async fn numbers(admin: &Client, query: &str) -> Vec<i32> {
    admin.query(query, &[]).await.unwrap().iter().map(|row| row.get(0)).collect()
}

async fn entries(admin: &Client) -> Vec<i32> {
    numbers(admin, "SELECT id FROM entry ORDER BY id").await
}

async fn single(transaction: &Transaction<'_>, query: &str) -> Result<Row, OperationError> {
    transaction.query_opt(query, &[]).await?.ok_or(OperationError::UnreadableRow)
}

fn column<'a, T: FromSql<'a>>(row: &'a Row, index: usize) -> Result<T, OperationError> {
    row.try_get(index).map_err(|_| OperationError::UnreadableRow)
}

#[derive(Default)]
struct Counted {
    runs: AtomicUsize,
}

impl Operation for Counted {
    type Output = ();

    async fn run(&self, _: &Transaction<'_>, _: UnixSeconds) -> Result<(), OperationError> {
        self.runs.fetch_add(1, Ordering::SeqCst);
        Ok(())
    }
}

#[tokio::test]
async fn migrates_an_empty_schema_and_keeps_it_the_second_time() {
    let area = Area::empty().await;
    let database = area.database();
    let counted = Counted::default();
    let missing = Err(TransactionError::Schema(SchemaError::NoTable));
    assert_eq!(database.check_schema().await, missing);
    assert_eq!(database.execute(&counted).await.map(Committed::into_inner), missing);
    assert_eq!(counted.runs.load(Ordering::SeqCst), 0);

    assert_eq!(database.migrate().await, Ok(()));
    assert_eq!(database.migrate().await, Ok(()));
    assert_eq!(database.check_schema().await, Ok(()));
    let admin = area.admin().await;
    assert_eq!(
        numbers(&admin, "SELECT version FROM saniwa_schema_version").await,
        [SchemaVersion::CURRENT.get()]
    );
}

#[tokio::test]
async fn migrates_twice_at_the_same_time() {
    let area = Area::empty().await;
    let (first, second) = (area.database(), area.database());
    let results = tokio::join!(first.migrate(), second.migrate());
    assert_eq!(results, (Ok(()), Ok(())));
    assert_eq!(first.check_schema().await, Ok(()));
}

#[tokio::test]
async fn does_not_run_an_operation_on_another_version() {
    let area = Area::migrated().await;
    let database = area.database();
    let admin = area.admin().await;
    let counted = Counted::default();
    for (change, error) in [
        (
            "UPDATE saniwa_schema_version SET version = 2",
            SchemaError::Newer(SchemaVersion::new(2)),
        ),
        (
            "UPDATE saniwa_schema_version SET version = 0",
            SchemaError::Older(SchemaVersion::new(0)),
        ),
        ("DELETE FROM saniwa_schema_version", SchemaError::NoRow),
    ] {
        admin.batch_execute(change).await.unwrap();
        let expected = Err(TransactionError::Schema(error));
        assert_eq!(database.check_schema().await, expected, "{change}");
        assert_eq!(database.execute(&counted).await.map(Committed::into_inner), expected);
    }
    assert_eq!(counted.runs.load(Ordering::SeqCst), 0);

    assert_eq!(database.migrate().await, Ok(()));
    assert_eq!(database.check_schema().await, Ok(()));
}

#[tokio::test]
async fn does_not_change_a_newer_version() {
    let area = Area::migrated().await;
    let admin = area.admin().await;
    admin.batch_execute("UPDATE saniwa_schema_version SET version = 2").await.unwrap();
    assert_eq!(
        area.database().migrate().await,
        Err(TransactionError::Schema(SchemaError::Newer(SchemaVersion::new(2))))
    );
    assert_eq!(numbers(&admin, "SELECT version FROM saniwa_schema_version").await, [2]);
}

struct Session;

impl Operation for Session {
    type Output = (Vec<String>, UnixSeconds, UnixSeconds);

    async fn run(
        &self,
        transaction: &Transaction<'_>,
        now: UnixSeconds,
    ) -> Result<Self::Output, OperationError> {
        let row = single(
            transaction,
            "SELECT current_setting('transaction_isolation'), \
             current_setting('statement_timeout'), \
             current_setting('idle_in_transaction_session_timeout'), \
             current_schema()::text, \
             floor(extract(epoch FROM transaction_timestamp()))::bigint",
        )
        .await?;
        let settings: Vec<String> =
            (0..4).map(|index| column(&row, index)).collect::<Result<_, _>>()?;
        Ok((settings, now, UnixSeconds::new(column(&row, 4)?)))
    }
}

#[tokio::test]
async fn runs_in_a_serializable_transaction_with_its_time_and_limits() {
    let area = Area::migrated().await;
    let (settings, given, read) = area.database().execute(&Session).await.unwrap().into_inner();
    assert_eq!(settings, ["serializable", "5s", "10s", area.schema.as_str()]);
    assert_eq!(given, read);
}

struct Increment {
    other: Client,
    conflicts: usize,
    runs: AtomicUsize,
}

impl Increment {
    async fn with_counter(area: &Area, conflicts: usize) -> Self {
        let other = area.admin().await;
        other
            .batch_execute(
                "CREATE TABLE counter (value integer NOT NULL); \
                 CREATE TABLE written (value integer NOT NULL); \
                 INSERT INTO counter (value) VALUES (0)",
            )
            .await
            .unwrap();
        Self { other, conflicts, runs: AtomicUsize::new(0) }
    }
}

impl Operation for Increment {
    type Output = i32;

    async fn run(
        &self,
        transaction: &Transaction<'_>,
        _: UnixSeconds,
    ) -> Result<i32, OperationError> {
        let run = self.runs.fetch_add(1, Ordering::SeqCst);
        let row = single(transaction, "SELECT value FROM counter").await?;
        let value: i32 = column(&row, 0)?;
        if run < self.conflicts {
            let change = "UPDATE counter SET value = value + 10";
            self.other.batch_execute(change).await.expect("the other connection commits");
        }
        transaction.execute("INSERT INTO written (value) VALUES ($1)", &[&value]).await?;
        transaction.execute("UPDATE counter SET value = $1", &[&(value + 1)]).await?;
        Ok(value)
    }
}

#[tokio::test]
async fn keeps_the_updates_of_two_connections() {
    let area = Area::migrated().await;
    let increment = Increment::with_counter(&area, 1).await;
    let read = area.database().execute(&increment).await.map(Committed::into_inner);
    assert_eq!(read, Ok(10));
    assert_eq!(increment.runs.load(Ordering::SeqCst), 2);
    assert_eq!(numbers(&increment.other, "SELECT value FROM counter").await, [11]);
    assert_eq!(numbers(&increment.other, "SELECT value FROM written").await, [10]);
}

#[tokio::test]
async fn stops_after_five_conflicts_and_writes_nothing() {
    let area = Area::migrated().await;
    let increment = Increment::with_counter(&area, usize::MAX).await;
    let result = area.database().execute(&increment).await.map(Committed::into_inner);
    assert_eq!(result, Err(TransactionError::AttemptsExhausted));
    assert_eq!(increment.runs.load(Ordering::SeqCst), 5);
    assert_eq!(numbers(&increment.other, "SELECT value FROM counter").await, [50]);
    assert!(numbers(&increment.other, "SELECT value FROM written").await.is_empty());
}

struct IgnoresFailure;

impl Operation for IgnoresFailure {
    type Output = ();

    async fn run(
        &self,
        transaction: &Transaction<'_>,
        _: UnixSeconds,
    ) -> Result<(), OperationError> {
        transaction.execute("INSERT INTO entry (id) VALUES (1)", &[]).await?;
        let _ = transaction.execute("SELECT 1 / 0", &[]).await;
        Ok(())
    }
}

#[tokio::test]
async fn does_not_report_success_after_an_ignored_failure() {
    let area = Area::with_entries().await;
    let result = area.database().execute(&IgnoresFailure).await.map(Committed::into_inner);
    assert_eq!(result, Err(TransactionError::Failed(Some(SqlState::new("22012")))));
    assert!(entries(&area.admin().await).await.is_empty());
}

struct AbandonsStatement;

impl Operation for AbandonsStatement {
    type Output = ();

    async fn run(
        &self,
        transaction: &Transaction<'_>,
        _: UnixSeconds,
    ) -> Result<(), OperationError> {
        transaction.execute("INSERT INTO entry (id) VALUES (1)", &[]).await?;
        let sleep = transaction.execute("SELECT pg_sleep(2)", &[]);
        let _ = timeout(Duration::from_millis(200), sleep).await;
        Ok(())
    }
}

#[tokio::test]
async fn does_not_commit_after_an_abandoned_statement() {
    let area = Area::with_entries().await;
    let result = area.database().execute(&AbandonsStatement).await.map(Committed::into_inner);
    assert_eq!(result, Err(TransactionError::Unavailable));
    assert!(entries(&area.admin().await).await.is_empty());
}

#[tokio::test]
async fn tokio_postgres_reports_success_for_a_commit_after_a_failed_statement() {
    let area = Area::with_entries().await;
    let mut client = area.admin().await;
    #[expect(clippy::disallowed_methods)]
    let begin = client.transaction();
    let transaction = begin.await.unwrap();
    transaction.batch_execute("INSERT INTO entry (id) VALUES (1)").await.unwrap();
    assert!(transaction.batch_execute("SELECT 1 / 0").await.is_err());
    assert!(transaction.commit().await.is_ok());
    assert!(entries(&client).await.is_empty());
}

struct LosesConnection {
    other: Client,
    repetition: Repetition,
    runs: AtomicUsize,
}

impl Operation for LosesConnection {
    type Output = ();

    fn repetition(&self) -> Repetition {
        self.repetition
    }

    async fn run(
        &self,
        transaction: &Transaction<'_>,
        _: UnixSeconds,
    ) -> Result<(), OperationError> {
        let run = self.runs.fetch_add(1, Ordering::SeqCst);
        transaction.execute("INSERT INTO entry (id) VALUES (1)", &[]).await?;
        if run == 0 {
            let row = single(transaction, "SELECT pg_backend_pid()").await?;
            let process: i32 = column(&row, 0)?;
            let ended: bool = self
                .other
                .query_one("SELECT pg_terminate_backend($1, 10000)", &[&process])
                .await
                .expect("the backend is terminated")
                .get(0);
            assert!(ended);
        }
        transaction.execute("SELECT 1", &[]).await?;
        Ok(())
    }
}

async fn lose_connection(
    repetition: Repetition,
) -> (Result<(), TransactionError>, usize, Vec<i32>) {
    let area = Area::with_entries().await;
    let operation =
        LosesConnection { other: area.admin().await, repetition, runs: AtomicUsize::new(0) };
    let result = area.database().execute(&operation).await.map(Committed::into_inner);
    (result, operation.runs.load(Ordering::SeqCst), entries(&operation.other).await)
}

#[tokio::test]
async fn is_unavailable_when_the_connection_is_cut_before_the_commit() {
    let (result, runs, written) = lose_connection(Repetition::AfterConflict).await;
    assert_eq!(result, Err(TransactionError::Unavailable));
    assert_eq!(runs, 1);
    assert!(written.is_empty());
}

#[tokio::test]
async fn repeats_a_repeatable_operation_after_a_cut_connection() {
    let (result, runs, written) = lose_connection(Repetition::AfterReconnect).await;
    assert_eq!(result, Ok(()));
    assert_eq!(runs, 2);
    assert_eq!(written, [1]);
}

fn contains(bytes: &[u8], part: &[u8]) -> bool {
    bytes.windows(part.len()).any(|window| window == part)
}

async fn relay(mut client: TcpStream, mut server: TcpStream, armed: Arc<AtomicBool>) {
    let mut sent = [0; 8192];
    let mut answered = [0; 8192];
    loop {
        tokio::select! {
            read = client.read(&mut sent) => {
                let Ok(length @ 1..) = read else { return };
                if server.write_all(&sent[..length]).await.is_err() {
                    return;
                }
                if contains(&sent[..length], b"Q\0\0\0\x0bCOMMIT\0")
                    && armed.swap(false, Ordering::SeqCst)
                {
                    break;
                }
            }
            read = server.read(&mut answered) => {
                let Ok(length @ 1..) = read else { return };
                if client.write_all(&answered[..length]).await.is_err() {
                    return;
                }
            }
        }
    }
    // Closing before the server answers could lose the COMMIT that the test relies on.
    let mut answer = Vec::new();
    while !contains(&answer, b"C\0\0\0\x0bCOMMIT\0") {
        let Ok(length @ 1..) = server.read(&mut answered).await else { return };
        answer.extend_from_slice(&answered[..length]);
    }
}

async fn relay_losing_one_commit_answer(server_port: u16) -> u16 {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let armed = Arc::new(AtomicBool::new(true));
    tokio::spawn(async move {
        loop {
            let Ok((client, _)) = listener.accept().await else { return };
            let server = TcpStream::connect(("127.0.0.1", server_port)).await.unwrap();
            tokio::spawn(relay(client, server, Arc::clone(&armed)));
        }
    });
    port
}

struct Insert {
    repetition: Repetition,
    runs: AtomicUsize,
}

impl Operation for Insert {
    type Output = ();

    fn repetition(&self) -> Repetition {
        self.repetition
    }

    async fn run(
        &self,
        transaction: &Transaction<'_>,
        _: UnixSeconds,
    ) -> Result<(), OperationError> {
        self.runs.fetch_add(1, Ordering::SeqCst);
        transaction.execute("INSERT INTO written (value) VALUES (1)", &[]).await?;
        Ok(())
    }
}

async fn lose_commit_answer(
    repetition: Repetition,
) -> (Result<(), TransactionError>, usize, Vec<i32>) {
    let area = Area::migrated().await;
    let admin = area.admin().await;
    admin.batch_execute("CREATE TABLE written (value integer NOT NULL)").await.unwrap();
    let port = relay_losing_one_commit_answer(area.port).await;
    let database = area.database_at(loopback(), port);
    let operation = Insert { repetition, runs: AtomicUsize::new(0) };
    let result = database.execute(&operation).await.map(Committed::into_inner);
    let written = numbers(&admin, "SELECT value FROM written").await;
    (result, operation.runs.load(Ordering::SeqCst), written)
}

#[tokio::test]
async fn does_not_report_success_when_the_commit_is_not_answered() {
    let (result, runs, written) = lose_commit_answer(Repetition::AfterConflict).await;
    assert_eq!(result, Err(TransactionError::OutcomeUnknown));
    assert_eq!(runs, 1);
    assert_eq!(written, [1]);
}

#[tokio::test]
async fn repeats_a_repeatable_operation_when_the_commit_is_not_answered() {
    let (result, runs, written) = lose_commit_answer(Repetition::AfterReconnect).await;
    assert_eq!(result, Ok(()));
    assert_eq!(runs, 2);
    assert_eq!(written, [1, 1]);
}

struct InsertEntry {
    retried: [ConstraintName; 1],
    next: AtomicI32,
}

impl InsertEntry {
    fn retrying(constraint: &str) -> Self {
        Self { retried: [ConstraintName::new(constraint)], next: AtomicI32::new(1) }
    }
}

impl Operation for InsertEntry {
    type Output = i32;

    fn retried_constraints(&self) -> &[ConstraintName] {
        &self.retried
    }

    async fn run(
        &self,
        transaction: &Transaction<'_>,
        _: UnixSeconds,
    ) -> Result<i32, OperationError> {
        let id = self.next.fetch_add(1, Ordering::SeqCst);
        transaction.execute("INSERT INTO entry (id) VALUES ($1)", &[&id]).await?;
        Ok(id)
    }
}

#[tokio::test]
async fn retries_a_unique_violation_of_a_declared_constraint_only() {
    let area = Area::with_entries().await;
    let admin = area.admin().await;
    admin.batch_execute("INSERT INTO entry (id) VALUES (1)").await.unwrap();
    let database = area.database();

    let declared = InsertEntry::retrying("entry_key");
    assert_eq!(database.execute(&declared).await.map(Committed::into_inner), Ok(2));

    let undeclared = InsertEntry::retrying("another_key");
    assert_eq!(
        database.execute(&undeclared).await.map(Committed::into_inner),
        Err(TransactionError::Failed(Some(SqlState::new("23505"))))
    );
    assert_eq!(undeclared.next.load(Ordering::SeqCst), 2);
    assert_eq!(entries(&admin).await, [1, 2]);
}

struct UsesTls;

impl Operation for UsesTls {
    type Output = bool;

    async fn run(
        &self,
        transaction: &Transaction<'_>,
        _: UnixSeconds,
    ) -> Result<bool, OperationError> {
        let query = "SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()";
        column(&single(transaction, query).await?, 0)
    }
}

#[tokio::test]
async fn uses_tls_and_verifies_the_certificate() {
    let area = Area::empty().await;
    let trusted = area.database_at(remote("localhost", certificates(CA)), area.port);
    assert_eq!(trusted.migrate().await, Ok(()));
    assert_eq!(trusted.execute(&UsesTls).await.map(Committed::into_inner), Ok(true));
    let plain = area.database();
    assert_eq!(plain.execute(&UsesTls).await.map(Committed::into_inner), Ok(false));

    let other_ca = area.database_at(remote("localhost", certificates(OTHER_CA)), area.port);
    assert_eq!(other_ca.check_schema().await, Err(TransactionError::Unavailable));

    // This address reaches the same server, and the certificate does not carry it.
    let unnamed = "::ffff:127.0.0.1";
    TcpStream::connect((unnamed, area.port)).await.expect("the address reaches the server");
    let other_name = area.database_at(remote(unnamed, certificates(CA)), area.port);
    assert_eq!(other_name.check_schema().await, Err(TransactionError::Unavailable));
}

#[tokio::test]
async fn does_not_continue_in_plaintext() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let server = tokio::spawn(async move {
        let (mut stream, _) = listener.accept().await.unwrap();
        let mut request = [0; 8];
        stream.read_exact(&mut request).await.unwrap();
        stream.write_all(b"N").await.unwrap();
        let mut rest = Vec::new();
        let _ = stream.read_to_end(&mut rest).await;
        (request, rest)
    });
    let endpoint = remote("localhost", certificates(CA));
    let database =
        Database::new(&settings(endpoint, port, "unused"), TimeLimits::default()).unwrap();

    assert_eq!(database.check_schema().await, Err(TransactionError::Unavailable));
    let (request, rest) = timeout(DEADLINE, server).await.unwrap().unwrap();
    // These eight bytes are the SSLRequest of the protocol and not a startup message.
    assert_eq!(request, [0, 0, 0, 8, 4, 210, 22, 47]);
    assert!(rest.is_empty(), "{rest:?}");
}

#[tokio::test]
async fn ends_a_connection_to_a_silent_server_within_the_limit() {
    // Without an answer the client waits for TLS to be accepted, and after `S` for the handshake.
    for answer in [b"".as_slice(), b"S"] {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let port = listener.local_addr().unwrap().port();
        let server = tokio::spawn(async move {
            let (mut stream, _) = listener.accept().await.unwrap();
            let mut request = [0; 8];
            stream.read_exact(&mut request).await.unwrap();
            stream.write_all(answer).await.unwrap();
            let mut rest = Vec::new();
            let _ = stream.read_to_end(&mut rest).await;
        });
        let limits = TimeLimits { connect: Duration::from_secs(2), ..TimeLimits::default() };
        let endpoint = remote("localhost", certificates(CA));
        let database = Database::new(&settings(endpoint, port, "unused"), limits).unwrap();

        let started = Instant::now();
        let result = timeout(DEADLINE, database.check_schema()).await.expect("the limit ends it");
        assert_eq!(result, Err(TransactionError::Unavailable), "{answer:?}");
        assert!(started.elapsed() >= limits.connect, "{answer:?}");
        timeout(DEADLINE, server).await.unwrap().unwrap();
    }
}
