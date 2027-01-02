mod common;

use std::collections::BTreeMap;
use std::time::Duration;

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use common::{Area, loopback, relay_losing_one_commit_answer};
use saniwa_lyren_exchange::{
    Bearer, BrowserId, ClientAuthentication, ClientId, Closing, Departure,
    Duration as RuleDuration, LoginState, LogoutAnswer, LogoutCommand, LogoutDecision, LogoutId,
    LogoutProgress, LogoutRecord, LogoutSlot, LogoutState, NonceSlot, NonceValue, Reply,
    SessionProof, SessionRecord, SessionSlot, State, Time, UserId, logout_rule,
};
use saniwa_server::domain::attempt::{TransactionError, UnixSeconds};
use saniwa_server::domain::exchange::{
    ExchangeFailure, ExchangeInput, ExchangeOutcome, Revocation, RevocationResult, TokenLifetime,
};
use saniwa_server::domain::record::{
    CodeDigest, RedirectUri, S256Challenge, SessionDigest, TokenDigest,
};
use saniwa_server::storage::bearer::JudgeAccessToken;
use saniwa_server::storage::exchange::{ExchangeCode, RevokeReplayed, exchange_code};
use saniwa_server::storage::session::write_closing;
use saniwa_server::storage::{Committed, Database, Operation, OperationError, Transaction};
use tokio::time::{sleep, timeout};
use tokio_postgres::Client;

const CALLBACK: &str = "https://client.example/callback";
const VERIFIER_DIGEST: [u8; 32] = [7; 32];
const ROUNDS: u8 = 25;

const CONFIDENTIAL_WITHOUT_PKCE: &str = "UPDATE saniwa_authorization_code \
    SET oauth_version = 'oauth_2_0', client_kind = 'confidential', code_challenge = NULL";

const WAITING: &str = "SELECT count(*) FROM pg_locks AS held \
    JOIN pg_class AS class ON class.oid = held.relation \
    JOIN pg_namespace AS namespace ON namespace.oid = class.relnamespace \
    WHERE NOT held.granted AND namespace.nspname = $1 AND class.relname = $2";

const CUT_WAITING: &str = "SELECT pg_terminate_backend(held.pid, 10000) FROM pg_locks AS held \
    JOIN pg_class AS class ON class.oid = held.relation \
    JOIN pg_namespace AS namespace ON namespace.oid = class.relnamespace \
    WHERE NOT held.granted AND namespace.nspname = $1 AND class.relname = $2";

// Every byte of a digest is the same, and the ranges of the three kinds do not overlap.
fn code_digest(number: u8) -> CodeDigest {
    CodeDigest::new([number; 32])
}

fn token_digest(number: u8) -> TokenDigest {
    TokenDigest::new([100 + number; 32])
}

fn session_digest(number: u8) -> SessionDigest {
    SessionDigest::new([200 + number; 32])
}

fn client(id: &str) -> ClientId {
    ClientId::new(id.to_owned()).unwrap()
}

fn user(id: &str) -> UserId {
    UserId::new(id.to_owned()).unwrap()
}

fn redirect(uri: &str) -> RedirectUri {
    RedirectUri::new(uri.to_owned()).unwrap()
}

fn lifetime(lifetime: u64, longest: u64) -> TokenLifetime {
    TokenLifetime { lifetime: RuleDuration::new(lifetime), longest: RuleDuration::new(longest) }
}

fn input(code: u8, token: u8) -> ExchangeInput {
    ExchangeInput {
        code: code_digest(code),
        token: token_digest(token),
        client: client("client-1"),
        authentication: ClientAuthentication::NoCredentials,
        redirect_uri: Some(redirect(CALLBACK)),
        challenge: Some(S256Challenge::of_sha256(VERIFIER_DIGEST)),
        id_token: lifetime(300, 300),
        access_token: lifetime(600, 3600),
    }
}

async fn exchange_reporting(
    database: &Database,
    input: ExchangeInput,
) -> Result<ExchangeOutcome, ExchangeFailure> {
    exchange_code(database, &ExchangeCode::new(input)).await.map(Committed::into_inner)
}

async fn exchange(
    database: &Database,
    input: ExchangeInput,
) -> Result<ExchangeOutcome, TransactionError> {
    exchange_reporting(database, input).await.map_err(|failure| failure.error)
}

async fn judge(database: &Database, token: u8) -> Result<Bearer, TransactionError> {
    let operation = JudgeAccessToken(token_digest(token));
    database.execute(&operation).await.map(Committed::into_inner)
}

const REFUSED_TOKEN: Result<Bearer, TransactionError> = Ok(Bearer::BearerRefused);
const REFUSED_GRANT: Result<ExchangeOutcome, TransactionError> =
    Ok(ExchangeOutcome::Refused(Reply::InvalidGrant));

fn accepted_token() -> Result<Bearer, TransactionError> {
    Ok(Bearer::BearerUser(user("user-1")))
}

struct Fixture {
    database: Database,
    admin: Client,
    area: Area,
}

impl Fixture {
    async fn new(numbers: &[u8]) -> Self {
        let area = Area::migrated().await;
        let fixture = Self { database: area.database(), admin: area.admin().await, area };
        for number in numbers {
            fixture.seed(*number).await;
        }
        fixture
    }

    // The session and the binding differ in the time of the sign-in, as rows may.
    async fn seed(&self, number: u8) {
        let code = [number; 32];
        let session = [200 + number; 32];
        let (code, session) = (&code[..], &session[..]);
        let challenge = URL_SAFE_NO_PAD.encode(VERIFIER_DIGEST);
        self.admin
            .execute(
                "INSERT INTO saniwa_session \
                 (session_digest, user_id, signed_in_at, idle_until, expires_at, ended) \
                 VALUES ($1, 'user-1', 950, 4000000000, 4000000000, false)",
                &[&session],
            )
            .await
            .unwrap();
        self.admin
            .execute(
                "INSERT INTO saniwa_authorization_code (code_digest, client_id, oauth_version, \
                 client_kind, expires_at, redirect_uri, code_challenge, nonce) \
                 VALUES ($1, 'client-1', 'oauth_2_1', 'public', 4000000000, $2, $3, 'nonce-1')",
                &[&code, &CALLBACK, &challenge],
            )
            .await
            .unwrap();
        self.admin
            .execute(
                "INSERT INTO saniwa_code_binding \
                 (code_digest, client_id, user_id, session_digest, signed_in_at) \
                 VALUES ($1, 'client-1', 'user-1', $2, 900)",
                &[&code, &session],
            )
            .await
            .unwrap();
    }

    async fn change(&self, statements: &str) {
        self.admin.batch_execute(statements).await.unwrap();
    }

    async fn snapshot(&self) -> Vec<String> {
        let mut rows = Vec::new();
        for table in [
            "saniwa_session",
            "saniwa_authorization_code",
            "saniwa_code_binding",
            "saniwa_access_token",
        ] {
            let query = format!("SELECT stored::text FROM {table} AS stored ORDER BY 1");
            let found = self.admin.query(query.as_str(), &[]).await.unwrap();
            rows.extend(found.iter().map(|row| format!("{table} {}", row.get::<_, String>(0))));
        }
        rows
    }

    // The first byte of each token of the code, and whether it is revoked.
    async fn issued_for(&self, code: u8) -> Vec<(i32, bool)> {
        let code = [code; 32];
        let code = &code[..];
        let query = "SELECT get_byte(token_digest, 0), revoked FROM saniwa_access_token \
                     WHERE code_digest = $1 ORDER BY 1";
        let rows = self.admin.query(query, &[&code]).await.unwrap();
        rows.iter().map(|row| (row.get(0), row.get(1))).collect()
    }

    async fn used(&self, code: u8) -> Option<i32> {
        let code = [code; 32];
        let code = &code[..];
        let query = "SELECT get_byte(used_token_digest, 0) FROM saniwa_authorization_code \
                     WHERE code_digest = $1";
        self.admin.query_one(query, &[&code]).await.unwrap().get(0)
    }

    async fn time(&self) -> u64 {
        let query = "SELECT floor(extract(epoch FROM clock_timestamp()))::bigint";
        let seconds: i64 = self.admin.query_one(query, &[]).await.unwrap().get(0);
        u64::try_from(seconds).unwrap()
    }
}

#[tokio::test]
async fn exchanges_a_code_for_a_token_and_the_claims_of_an_id_token() {
    let fixture = Fixture::new(&[1]).await;
    let before = fixture.time().await;
    let outcome = exchange(&fixture.database, input(1, 1)).await;
    let after = fixture.time().await;
    let claims = match outcome {
        Ok(ExchangeOutcome::Issued(claims)) => claims,
        other => panic!("the code is exchanged: {other:?}"),
    };
    assert_eq!(claims.subject, user("user-1"));
    assert_eq!(claims.audience, client("client-1"));
    let nonce = NonceValue::new("nonce-1".to_owned()).unwrap();
    assert_eq!(claims.nonce, NonceSlot::NonceOf(nonce));
    let issued_at = claims.issued_at.get();
    assert!((before..=after).contains(&issued_at), "{before} {issued_at} {after}");
    assert_eq!(claims.expires_at.get(), issued_at + 300);
    assert_eq!(claims.authenticated_at, Time::new(900));
    assert_eq!(claims.session, session_digest(1).id());

    assert_eq!(fixture.used(1).await, Some(101));
    assert_eq!(fixture.issued_for(1).await, [(101, false)]);
    let query = "SELECT client_id, session_digest, expires_at FROM saniwa_access_token";
    let row = fixture.admin.query_one(query, &[]).await.unwrap();
    assert_eq!(row.get::<_, String>(0), "client-1");
    assert_eq!(row.get::<_, Vec<u8>>(1), session_digest(1).as_bytes());
    assert_eq!(u64::try_from(row.get::<_, i64>(2)).unwrap(), issued_at + 600);
    assert_eq!(judge(&fixture.database, 1).await, accepted_token());
}

#[tokio::test]
async fn allows_an_exchange_without_what_the_rules_do_not_require() {
    let fixture = Fixture::new(&[1]).await;
    let without_redirect = ExchangeInput { redirect_uri: None, ..input(1, 1) };
    let outcome = exchange(&fixture.database, without_redirect).await;
    assert!(matches!(outcome, Ok(ExchangeOutcome::Issued(_))), "{outcome:?}");

    let fixture = Fixture::new(&[1]).await;
    fixture.change(CONFIDENTIAL_WITHOUT_PKCE).await;
    let without_verifier = ExchangeInput {
        authentication: ClientAuthentication::Authenticated,
        challenge: None,
        ..input(1, 1)
    };
    let outcome = exchange(&fixture.database, without_verifier).await;
    assert!(matches!(outcome, Ok(ExchangeOutcome::Issued(_))), "{outcome:?}");
}

#[tokio::test]
async fn does_not_judge_the_deadlines_of_the_session() {
    let fixture = Fixture::new(&[1]).await;
    fixture.change("UPDATE saniwa_session SET idle_until = 1, expires_at = 1").await;
    let outcome = exchange(&fixture.database, input(1, 1)).await;
    assert!(matches!(outcome, Ok(ExchangeOutcome::Issued(_))), "{outcome:?}");
    assert_eq!(judge(&fixture.database, 1).await, accepted_token());
}

#[tokio::test]
async fn refuses_an_exchange_and_writes_nothing() {
    type Change = fn(&mut ExchangeInput);
    let cases: [(&str, Change, Reply); 13] = [
        ("UPDATE saniwa_authorization_code SET expires_at = 1", |_| {}, Reply::InvalidGrant),
        (
            "",
            |input| {
                input.client = client("client-2");
                input.authentication = ClientAuthentication::Authenticated;
            },
            Reply::InvalidGrant,
        ),
        (
            "",
            |input| input.redirect_uri = Some(redirect("https://client.example/other")),
            Reply::InvalidGrant,
        ),
        (
            "UPDATE saniwa_authorization_code SET oauth_version = 'oauth_2_0'",
            |input| input.redirect_uri = None,
            Reply::InvalidRequest,
        ),
        (
            "",
            |input| input.challenge = Some(S256Challenge::of_sha256([8; 32])),
            Reply::InvalidGrant,
        ),
        ("", |input| input.challenge = None, Reply::InvalidGrant),
        (
            CONFIDENTIAL_WITHOUT_PKCE,
            |input| input.authentication = ClientAuthentication::Authenticated,
            Reply::InvalidRequest,
        ),
        ("UPDATE saniwa_session SET ended = true", |_| {}, Reply::InvalidGrant),
        ("DELETE FROM saniwa_session", |_| {}, Reply::InvalidGrant),
        ("UPDATE saniwa_session SET user_id = 'user-2'", |_| {}, Reply::InvalidGrant),
        (
            "",
            |input| input.authentication = ClientAuthentication::Unauthenticated,
            Reply::InvalidClient,
        ),
        (
            "UPDATE saniwa_authorization_code SET client_kind = 'confidential'",
            |_| {},
            Reply::InvalidClient,
        ),
        ("", |input| input.code = code_digest(9), Reply::InvalidGrant),
    ];
    for (number, (statements, change, reply)) in cases.into_iter().enumerate() {
        let fixture = Fixture::new(&[1]).await;
        fixture.change(statements).await;
        let before = fixture.snapshot().await;
        let mut presented = input(1, 1);
        change(&mut presented);
        let outcome = exchange(&fixture.database, presented).await;
        assert_eq!(outcome, Ok(ExchangeOutcome::Refused(reply)), "case {number}");
        assert_eq!(fixture.snapshot().await, before, "case {number}");
        assert_eq!(fixture.used(1).await, None, "case {number}");
    }
}

#[tokio::test]
async fn does_not_issue_a_token_number_twice() {
    let fixture = Fixture::new(&[1, 2]).await;
    let outcome = exchange(&fixture.database, input(2, 1)).await;
    assert!(matches!(outcome, Ok(ExchangeOutcome::Issued(_))), "{outcome:?}");
    let before = fixture.snapshot().await;
    let outcome = exchange(&fixture.database, input(1, 1)).await;
    assert_eq!(outcome, Ok(ExchangeOutcome::Refused(Reply::HostReusedNumber)));
    assert_eq!(fixture.snapshot().await, before);
}

#[tokio::test]
async fn does_not_consume_the_code_for_a_lifetime_that_the_rules_do_not_allow() {
    let fixture = Fixture::new(&[1]).await;
    let before = fixture.snapshot().await;
    let good = (lifetime(300, 300), lifetime(600, 3600));
    for (id_token, access_token) in [
        (lifetime(301, 300), good.1),
        (lifetime(0, 300), good.1),
        (lifetime(u64::MAX, u64::MAX), good.1),
        (good.0, lifetime(3601, 3600)),
        (good.0, lifetime(0, 3600)),
        (good.0, lifetime(u64::MAX, u64::MAX)),
    ] {
        let presented = ExchangeInput { id_token, access_token, ..input(1, 1) };
        let outcome = exchange(&fixture.database, presented).await;
        let case = format!("{id_token:?} {access_token:?}");
        assert_eq!(outcome, Ok(ExchangeOutcome::Misconfigured), "{case}");
        assert_eq!(fixture.snapshot().await, before, "{case}");
    }
    let outcome = exchange(&fixture.database, input(1, 1)).await;
    assert!(matches!(outcome, Ok(ExchangeOutcome::Issued(_))), "{outcome:?}");
}

#[tokio::test]
async fn revokes_the_first_token_on_a_replay() {
    let usual = lifetime(300, 300);
    for (statements, id_token) in [
        ("", usual),
        ("UPDATE saniwa_authorization_code SET expires_at = 1", usual),
        ("", lifetime(u64::MAX, u64::MAX)),
    ] {
        let fixture = Fixture::new(&[1]).await;
        let outcome = exchange(&fixture.database, input(1, 1)).await;
        assert!(matches!(outcome, Ok(ExchangeOutcome::Issued(_))), "{outcome:?}");
        assert_eq!(judge(&fixture.database, 1).await, accepted_token());
        fixture.change(statements).await;

        for token in [2, 3] {
            let presented = ExchangeInput { id_token, ..input(1, token) };
            assert_eq!(exchange(&fixture.database, presented).await, REFUSED_GRANT);
            assert_eq!(fixture.issued_for(1).await, [(101, true)], "{statements}");
            assert_eq!(fixture.used(1).await, Some(101));
        }
        assert_eq!(judge(&fixture.database, 1).await, REFUSED_TOKEN);
    }
}

async fn revoke_replayed(
    database: &Database,
    input: &ExchangeInput,
) -> Result<Revocation, TransactionError> {
    database.execute(&RevokeReplayed(input)).await.map(Committed::into_inner)
}

#[tokio::test]
async fn writes_only_a_revocation_when_asked_to_revoke() {
    let fixture = Fixture::new(&[1]).await;
    let unused = fixture.snapshot().await;
    let same = input(1, 1);
    assert_eq!(revoke_replayed(&fixture.database, &same).await, Ok(Revocation::NotReplayed));
    assert_eq!(fixture.snapshot().await, unused);

    let outcome = exchange(&fixture.database, input(1, 1)).await;
    assert!(matches!(outcome, Ok(ExchangeOutcome::Issued(_))), "{outcome:?}");
    let used = fixture.snapshot().await;
    let guessed = ExchangeInput { challenge: None, ..input(1, 2) };
    assert_eq!(revoke_replayed(&fixture.database, &guessed).await, Ok(Revocation::NotReplayed));
    assert_eq!(fixture.snapshot().await, used);

    assert_eq!(revoke_replayed(&fixture.database, &same).await, Ok(Revocation::Revoked));
    assert_eq!(fixture.issued_for(1).await, [(101, true)]);
    assert_eq!(judge(&fixture.database, 1).await, REFUSED_TOKEN);
}

#[tokio::test]
async fn refuses_a_token_that_can_no_longer_be_used() {
    for statements in [
        "UPDATE saniwa_access_token SET expires_at = 1",
        "UPDATE saniwa_access_token SET revoked = true",
        "UPDATE saniwa_session SET ended = true",
        "UPDATE saniwa_session SET user_id = 'user-2'",
        "DELETE FROM saniwa_session",
    ] {
        let fixture = Fixture::new(&[1]).await;
        let outcome = exchange(&fixture.database, input(1, 1)).await;
        assert!(matches!(outcome, Ok(ExchangeOutcome::Issued(_))), "{outcome:?}");
        assert_eq!(judge(&fixture.database, 1).await, accepted_token());
        assert_eq!(judge(&fixture.database, 2).await, REFUSED_TOKEN);
        fixture.change(statements).await;
        let before = fixture.snapshot().await;
        assert_eq!(judge(&fixture.database, 1).await, REFUSED_TOKEN, "{statements}");
        assert_eq!(fixture.snapshot().await, before, "{statements}");
    }
}

// Reads are let through, and every write to the table waits until the commit.
async fn lock_writes(area: &Area, table: &str) -> Client {
    let client = area.admin().await;
    client
        .batch_execute(&format!(
            "SET idle_in_transaction_session_timeout = 10000; \
             BEGIN; LOCK TABLE {table} IN SHARE MODE"
        ))
        .await
        .unwrap();
    client
}

async fn until_waiting(lock: &Client, area: &Area, table: &str, count: i64) {
    let waiting = async {
        loop {
            let row = lock.query_one(WAITING, &[&area.schema, &table]).await.unwrap();
            if row.get::<_, i64>(0) >= count {
                return;
            }
            sleep(Duration::from_millis(10)).await;
        }
    };
    timeout(Duration::from_secs(4), waiting).await.expect("the transactions reach their writes");
}

async fn cut_waiting(lock: &Client, area: &Area, table: &str) {
    let rows = lock.query(CUT_WAITING, &[&area.schema, &table]).await.unwrap();
    assert_eq!(rows.len(), 1);
    assert!(rows[0].get::<_, bool>(0));
}

async fn exchange_cut_before_its_write(
    fixture: &Fixture,
    table: &str,
    input: ExchangeInput,
) -> Result<ExchangeOutcome, ExchangeFailure> {
    let lock = lock_writes(&fixture.area, table).await;
    let (exchanged, ()) = tokio::join!(exchange_reporting(&fixture.database, input), async {
        until_waiting(&lock, &fixture.area, table, 1).await;
        cut_waiting(&lock, &fixture.area, table).await;
        lock.batch_execute("COMMIT").await.unwrap();
    });
    exchanged
}

async fn assert_one_exchange_won(
    fixture: &Fixture,
    code: u8,
    tokens: [u8; 2],
    outcomes: [Result<ExchangeOutcome, TransactionError>; 2],
) {
    let [first, second] = &outcomes;
    let (winner, other) = match (first, second) {
        (Ok(ExchangeOutcome::Issued(_)), _) => (tokens[0], second),
        (_, Ok(ExchangeOutcome::Issued(_))) => (tokens[1], first),
        _ => panic!("no exchange succeeded: {outcomes:?}"),
    };
    assert_eq!(*other, REFUSED_GRANT);
    assert_eq!(fixture.issued_for(code).await, [(i32::from(100 + winner), true)]);
    assert_eq!(judge(&fixture.database, winner).await, REFUSED_TOKEN);
}

#[tokio::test]
async fn lets_one_of_two_overlapping_exchanges_succeed() {
    let fixture = Fixture::new(&[1]).await;
    let (first, second) = (fixture.area.database(), fixture.area.database());
    let table = "saniwa_authorization_code";
    let lock = lock_writes(&fixture.area, table).await;
    let (first, second, ()) = tokio::join!(
        exchange(&first, input(1, 1)),
        exchange(&second, input(1, 2)),
        async {
            until_waiting(&lock, &fixture.area, table, 2).await;
            lock.batch_execute("COMMIT").await.unwrap();
        }
    );
    assert_one_exchange_won(&fixture, 1, [1, 2], [first, second]).await;
}

#[tokio::test]
async fn lets_one_of_two_simultaneous_exchanges_succeed() {
    let fixture = Fixture::new(&[]).await;
    let (first, second) = (fixture.area.database(), fixture.area.database());
    for code in 1..=ROUNDS {
        fixture.seed(code).await;
        let tokens = [2 * code, 2 * code + 1];
        let outcomes = tokio::join!(
            exchange(&first, input(code, tokens[0])),
            exchange(&second, input(code, tokens[1])),
        );
        assert_one_exchange_won(&fixture, code, tokens, [outcomes.0, outcomes.1]).await;
    }
}

struct SignOut(SessionDigest);

impl Operation for SignOut {
    type Output = Closing;

    async fn run(
        &self,
        transaction: &Transaction<'_>,
        now: UnixSeconds,
    ) -> Result<Closing, OperationError> {
        let key = self.0.as_bytes();
        let query = "SELECT user_id, signed_in_at, idle_until, expires_at FROM saniwa_session \
                     WHERE session_digest = $1 AND NOT ended";
        let row = transaction
            .query_opt(query, &[&key])
            .await?
            .ok_or(OperationError::UnreadableRow)?;
        let time = |index: usize| Time::new(u64::try_from(row.get::<_, i64>(index)).unwrap());
        let session = self.0.id();
        let record = SessionRecord {
            user: user(row.get(0)),
            signed_in_at: time(1),
            idle_until: time(2),
            expires_at: time(3),
            consents: BTreeMap::new(),
        };
        let clock = Time::new(u64::try_from(now.get()).unwrap());
        let logout = LogoutId::new("logout".to_owned()).unwrap();
        let browser = BrowserId::new("browser".to_owned()).unwrap();
        let waiting = LogoutRecord {
            browser: browser.clone(),
            target: session.clone(),
            leaving: Departure::Stays,
            expires_at: Time::new(clock.get() + 60),
            progress: LogoutProgress::AwaitingAnswer,
        };
        let state = State { clock, codes: BTreeMap::new(), tokens: BTreeMap::new() };
        let logout_state = LogoutState {
            login: LoginState {
                sessions: BTreeMap::from([(
                    session.clone(),
                    SessionSlot::SessionRunning(record),
                )]),
                logins: BTreeMap::new(),
                bindings: BTreeMap::new(),
            },
            logouts: BTreeMap::from([(logout.clone(), LogoutSlot::LogoutOf(waiting))]),
        };
        let answer = LogoutCommand::AnswerLogout(LogoutAnswer {
            logout,
            browser,
            shown: session.clone(),
            decision: LogoutDecision::LogoutConfirmed,
            session,
            proof: SessionProof::SessionProven,
        });
        let verdict =
            logout_rule(&state, &logout_state, &RuleDuration::new(60), &answer).unwrap();
        write_closing(transaction, &verdict.closing).await?;
        Ok(verdict.closing)
    }
}

async fn sign_out(database: &Database, session: u8) -> Result<Closing, TransactionError> {
    database.execute(&SignOut(session_digest(session))).await.map(Committed::into_inner)
}

async fn assert_no_token_outlives_the_sign_out(
    fixture: &Fixture,
    number: u8,
    exchanged: Result<ExchangeOutcome, TransactionError>,
    signed_out: Result<Closing, TransactionError>,
) {
    assert_eq!(signed_out, Ok(Closing::ClosesSession(session_digest(number).id())));
    match exchanged {
        Ok(ExchangeOutcome::Issued(_)) => {
            assert_eq!(judge(&fixture.database, number).await, REFUSED_TOKEN);
        }
        refused => {
            assert_eq!(refused, REFUSED_GRANT);
            assert!(fixture.issued_for(number).await.is_empty());
        }
    }
}

#[tokio::test]
async fn signs_out_while_an_exchange_is_about_to_write() {
    let fixture = Fixture::new(&[1]).await;
    let table = "saniwa_authorization_code";
    let lock = lock_writes(&fixture.area, table).await;
    let (exchanged, signed_out) = tokio::join!(exchange(&fixture.database, input(1, 1)), async {
        until_waiting(&lock, &fixture.area, table, 1).await;
        let signed_out = sign_out(&fixture.database, 1).await;
        lock.batch_execute("COMMIT").await.unwrap();
        signed_out
    });
    assert_no_token_outlives_the_sign_out(&fixture, 1, exchanged, signed_out).await;
}

#[tokio::test]
async fn exchanges_while_a_sign_out_is_about_to_write() {
    let fixture = Fixture::new(&[1]).await;
    let table = "saniwa_session";
    let lock = lock_writes(&fixture.area, table).await;
    let (signed_out, exchanged) = tokio::join!(sign_out(&fixture.database, 1), async {
        until_waiting(&lock, &fixture.area, table, 1).await;
        let exchanged = exchange(&fixture.database, input(1, 1)).await;
        lock.batch_execute("COMMIT").await.unwrap();
        exchanged
    });
    assert_no_token_outlives_the_sign_out(&fixture, 1, exchanged, signed_out).await;
}

#[tokio::test]
async fn leaves_no_usable_token_after_a_simultaneous_sign_out() {
    let fixture = Fixture::new(&[]).await;
    let (first, second) = (fixture.area.database(), fixture.area.database());
    for number in 1..=ROUNDS {
        fixture.seed(number).await;
        let (exchanged, signed_out) =
            tokio::join!(exchange(&first, input(number, number)), sign_out(&second, number));
        assert_no_token_outlives_the_sign_out(&fixture, number, exchanged, signed_out).await;
    }
}

struct Close(Closing);

impl Operation for Close {
    type Output = ();

    async fn run(
        &self,
        transaction: &Transaction<'_>,
        _: UnixSeconds,
    ) -> Result<(), OperationError> {
        write_closing(transaction, &self.0).await
    }
}

async fn close(database: &Database, closing: Closing) -> Result<(), TransactionError> {
    database.execute(&Close(closing)).await.map(Committed::into_inner)
}

#[tokio::test]
async fn ends_only_a_session_that_is_stored() {
    let fixture = Fixture::new(&[1]).await;
    let before = fixture.snapshot().await;
    assert_eq!(close(&fixture.database, Closing::ClosesNothing).await, Ok(()));
    let unknown = Closing::ClosesSession(session_digest(2).id());
    let outcome = close(&fixture.database, unknown).await;
    assert_eq!(outcome, Err(TransactionError::UnreadableRow));
    assert_eq!(fixture.snapshot().await, before);
    for _ in 0..2 {
        let stored = Closing::ClosesSession(session_digest(1).id());
        assert_eq!(close(&fixture.database, stored).await, Ok(()));
    }
    let query = "SELECT ended FROM saniwa_session";
    assert!(fixture.admin.query_one(query, &[]).await.unwrap().get::<_, bool>(0));
}

#[tokio::test]
async fn does_not_report_success_when_the_commit_of_an_exchange_is_not_answered() {
    let fixture = Fixture::new(&[1]).await;
    let port = relay_losing_one_commit_answer(fixture.area.port).await;
    let database = fixture.area.database_at(loopback(), port);
    let outcome = exchange_reporting(&database, input(1, 1)).await;
    let failure = ExchangeFailure {
        error: TransactionError::OutcomeUnknown,
        revocation: RevocationResult::Completed(Revocation::Revoked),
    };
    assert_eq!(outcome, Err(failure));
    assert_eq!(fixture.used(1).await, Some(101));
    assert_eq!(fixture.issued_for(1).await, [(101, true)]);
    assert_eq!(judge(&fixture.database, 1).await, REFUSED_TOKEN);
}

#[tokio::test]
async fn revokes_the_first_token_although_the_replay_is_cut_off() {
    let fixture = Fixture::new(&[1]).await;
    let outcome = exchange(&fixture.database, input(1, 1)).await;
    assert!(matches!(outcome, Ok(ExchangeOutcome::Issued(_))), "{outcome:?}");
    assert_eq!(judge(&fixture.database, 1).await, accepted_token());

    let outcome = exchange_cut_before_its_write(&fixture, "saniwa_access_token", input(1, 2)).await;
    let failure = ExchangeFailure {
        error: TransactionError::Unavailable,
        revocation: RevocationResult::Completed(Revocation::Revoked),
    };
    assert_eq!(outcome, Err(failure));
    assert_eq!(fixture.issued_for(1).await, [(101, true)]);
    assert_eq!(fixture.used(1).await, Some(101));
    assert_eq!(judge(&fixture.database, 1).await, REFUSED_TOKEN);
}

#[tokio::test]
async fn leaves_the_code_unused_when_its_first_exchange_is_cut_off() {
    let fixture = Fixture::new(&[1]).await;
    let before = fixture.snapshot().await;

    let table = "saniwa_authorization_code";
    let outcome = exchange_cut_before_its_write(&fixture, table, input(1, 1)).await;
    let failure = ExchangeFailure {
        error: TransactionError::Unavailable,
        revocation: RevocationResult::Completed(Revocation::NotReplayed),
    };
    assert_eq!(outcome, Err(failure));
    assert_eq!(fixture.snapshot().await, before);

    let outcome = exchange(&fixture.database, input(1, 2)).await;
    assert!(matches!(outcome, Ok(ExchangeOutcome::Issued(_))), "{outcome:?}");
}

#[derive(Clone, Copy, PartialEq)]
enum Reads {
    Exchange,
    Judgement,
    Both,
}

// Code 1 was exchanged for token 1, and code 2 for token 2.
const CONTRADICTIONS: &[(Reads, &str)] = &[
    (Reads::Exchange, "DELETE FROM saniwa_access_token"),
    (
        Reads::Both,
        "UPDATE saniwa_authorization_code SET used_token_digest = decode(repeat('09', 32), 'hex') \
         WHERE code_digest = decode(repeat('01', 32), 'hex')",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_authorization_code \
         DROP CONSTRAINT saniwa_authorization_code_used_token_digest_key; \
         UPDATE saniwa_authorization_code SET used_token_digest = decode(repeat('66', 32), 'hex') \
         WHERE code_digest = decode(repeat('01', 32), 'hex')",
    ),
    (Reads::Both, "UPDATE saniwa_authorization_code SET used_token_digest = NULL"),
    (Reads::Both, "DELETE FROM saniwa_code_binding"),
    (
        Reads::Both,
        "ALTER TABLE saniwa_code_binding DROP CONSTRAINT saniwa_code_binding_code_fkey; \
         UPDATE saniwa_code_binding SET client_id = 'client-2'",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_access_token DROP CONSTRAINT saniwa_access_token_code_fkey; \
         UPDATE saniwa_access_token SET client_id = 'client-2'",
    ),
    (
        Reads::Both,
        "UPDATE saniwa_access_token SET session_digest = decode(repeat('09', 32), 'hex')",
    ),
    (
        Reads::Judgement,
        "ALTER TABLE saniwa_code_binding DROP CONSTRAINT saniwa_code_binding_code_fkey; \
         ALTER TABLE saniwa_access_token DROP CONSTRAINT saniwa_access_token_code_fkey; \
         DELETE FROM saniwa_authorization_code",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_authorization_code \
         DROP CONSTRAINT saniwa_authorization_code_expires_at_not_negative; \
         UPDATE saniwa_authorization_code SET expires_at = -1",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_code_binding \
         DROP CONSTRAINT saniwa_code_binding_signed_in_at_not_negative; \
         UPDATE saniwa_code_binding SET signed_in_at = -1",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_session DROP CONSTRAINT saniwa_session_times_not_negative; \
         UPDATE saniwa_session SET signed_in_at = -1",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_session DROP CONSTRAINT saniwa_session_times_not_negative; \
         UPDATE saniwa_session SET idle_until = -1",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_session DROP CONSTRAINT saniwa_session_times_not_negative; \
         UPDATE saniwa_session SET expires_at = -1",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_access_token \
         DROP CONSTRAINT saniwa_access_token_expires_at_not_negative; \
         UPDATE saniwa_access_token SET expires_at = -1",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_authorization_code \
         DROP CONSTRAINT saniwa_authorization_code_oauth_version_known; \
         UPDATE saniwa_authorization_code SET oauth_version = 'oauth_3_0'",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_authorization_code \
         DROP CONSTRAINT saniwa_authorization_code_client_kind_known; \
         UPDATE saniwa_authorization_code SET client_kind = 'other'",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_authorization_code \
         DROP CONSTRAINT saniwa_authorization_code_used_token_digest_length; \
         UPDATE saniwa_authorization_code SET used_token_digest = decode('01', 'hex') \
         WHERE code_digest = decode(repeat('01', 32), 'hex')",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_code_binding \
         DROP CONSTRAINT saniwa_code_binding_session_digest_length; \
         UPDATE saniwa_code_binding SET session_digest = decode('01', 'hex')",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_access_token \
         DROP CONSTRAINT saniwa_access_token_session_digest_length; \
         UPDATE saniwa_access_token SET session_digest = decode('01', 'hex')",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_authorization_code \
         DROP CONSTRAINT saniwa_authorization_code_nonce_filled; \
         UPDATE saniwa_authorization_code SET nonce = ''",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_code_binding DROP CONSTRAINT saniwa_code_binding_user_id_filled; \
         UPDATE saniwa_code_binding SET user_id = ''",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_session DROP CONSTRAINT saniwa_session_user_id_filled; \
         UPDATE saniwa_session SET user_id = ''",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_authorization_code \
         DROP CONSTRAINT saniwa_authorization_code_redirect_uri_filled; \
         UPDATE saniwa_authorization_code SET redirect_uri = ''",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_authorization_code \
         DROP CONSTRAINT saniwa_authorization_code_code_challenge_form; \
         UPDATE saniwa_authorization_code SET code_challenge = 'short'",
    ),
    (
        Reads::Both,
        "ALTER TABLE saniwa_authorization_code \
         DROP CONSTRAINT saniwa_authorization_code_challenge_or_nonce; \
         UPDATE saniwa_authorization_code SET code_challenge = NULL",
    ),
];

#[tokio::test]
async fn does_not_judge_a_used_code_from_rows_that_cannot_be_read() {
    for (reads, statements) in CONTRADICTIONS {
        let fixture = Fixture::new(&[1, 2]).await;
        for number in [1, 2] {
            let outcome = exchange(&fixture.database, input(number, number)).await;
            assert!(matches!(outcome, Ok(ExchangeOutcome::Issued(_))), "{outcome:?}");
        }
        fixture.change(statements).await;
        let before = fixture.snapshot().await;
        if *reads != Reads::Judgement {
            let outcome = exchange(&fixture.database, input(1, 3)).await;
            assert_eq!(outcome, Err(TransactionError::UnreadableRow), "{statements}");
        }
        if *reads != Reads::Exchange {
            let bearer = judge(&fixture.database, 1).await;
            assert_eq!(bearer, Err(TransactionError::UnreadableRow), "{statements}");
        }
        assert_eq!(fixture.snapshot().await, before, "{statements}");
    }
}

#[tokio::test]
async fn does_not_take_a_code_for_unused_from_rows_that_cannot_be_read() {
    for statements in [
        "DELETE FROM saniwa_code_binding",
        "INSERT INTO saniwa_access_token \
         (token_digest, code_digest, client_id, session_digest, expires_at, revoked) \
         VALUES (decode(repeat('66', 32), 'hex'), decode(repeat('01', 32), 'hex'), 'client-1', \
         decode(repeat('c9', 32), 'hex'), 4000000000, false)",
        "ALTER TABLE saniwa_code_binding DROP CONSTRAINT saniwa_code_binding_code_fkey; \
         UPDATE saniwa_code_binding SET client_id = 'client-2'",
        "ALTER TABLE saniwa_session DROP CONSTRAINT saniwa_session_times_not_negative; \
         UPDATE saniwa_session SET expires_at = -1",
    ] {
        let fixture = Fixture::new(&[1]).await;
        fixture.change(statements).await;
        let before = fixture.snapshot().await;
        let outcome = exchange(&fixture.database, input(1, 1)).await;
        assert_eq!(outcome, Err(TransactionError::UnreadableRow), "{statements}");
        assert_eq!(fixture.snapshot().await, before, "{statements}");
    }
}
