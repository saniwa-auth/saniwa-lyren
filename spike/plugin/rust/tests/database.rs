use std::collections::BTreeMap;
use std::sync::{Arc, Barrier};
use std::thread;
use std::time::Duration;

use postgres::{Client, Config, NoTls};
use saniwa_plugin_spike::admission::{Admitted, Claims, Consent, admit};
use saniwa_plugin_spike::contract::loose::{LooseAnswer, LoosePlugin, LooseResponse};
use saniwa_plugin_spike::contract::{Answer, Operation, Plugin, RecordOf, Response, Storage};
use saniwa_plugin_spike::domain::{
    AuthorizationCode, ClientId, Grant, Refusal, Request, Time, TokenId,
};
use saniwa_plugin_spike::driver::{Driver, DriverError};
use saniwa_plugin_spike::plugins::conditional_update::ConditionalUpdate;
use saniwa_plugin_spike::plugins::read_then_write::ReadThenWrite;
use saniwa_plugin_spike::plugins::reset_then_claim::ResetThenClaim;
use saniwa_plugin_spike::plugins::storage::{ConstantExpiry, DropsExpiry, KeepsExpiry};

const THREADS: usize = 8;
const TRIALS: usize = 500;
const NOW: Time = Time::from_unix_seconds(1_000);
const LATER: Time = Time::from_unix_seconds(2_000);
const EARLIER: Time = Time::from_unix_seconds(999);

struct Gated<P> {
    inner: P,
    after_read: Arc<Barrier>,
}

impl<P> Gated<P> {
    fn new(inner: P) -> Self {
        Self {
            inner,
            after_read: Arc::new(Barrier::new(THREADS)),
        }
    }
}

impl<P: Plugin> Plugin for Gated<P> {
    type Storage = P::Storage;
    type State = P::State;

    fn claims(&self) -> Claims {
        self.inner.claims()
    }

    fn begin(&self, request: Request) -> P::State {
        self.inner.begin(request)
    }

    fn next(&self, state: &P::State) -> Operation<RecordOf<P::Storage>> {
        self.inner.next(state)
    }

    fn resume(&self, state: P::State, response: Response<RecordOf<P::Storage>>) -> P::State {
        if matches!(response, Response::Saw(_)) {
            self.after_read.wait();
        }
        self.inner.resume(state, response)
    }

    fn answer(state: &P::State) -> Answer<'_> {
        P::answer(state)
    }
}

impl<P: LoosePlugin> LoosePlugin for Gated<P> {
    type Storage = P::Storage;
    type State = P::State;

    fn begin(&self, request: Request) -> P::State {
        self.inner.begin(request)
    }

    fn next(&self, state: &P::State) -> Operation<RecordOf<P::Storage>> {
        self.inner.next(state)
    }

    fn resume(&self, state: P::State, response: LooseResponse<RecordOf<P::Storage>>) -> P::State {
        if matches!(response, LooseResponse::Saw(_)) {
            self.after_read.wait();
        }
        self.inner.resume(state, response)
    }

    fn answer(state: &P::State) -> LooseAnswer {
        P::answer(state)
    }
}

fn config(schema: &str) -> Config {
    let port = std::env::var("SANIWA_PG_PORT").expect("set SANIWA_PG_PORT");
    let mut config = Config::new();
    config
        .host("127.0.0.1")
        .port(port.parse().expect("SANIWA_PG_PORT is a port number"))
        .user("postgres")
        .dbname("postgres")
        .connect_timeout(Duration::from_secs(5))
        .options(&format!(
            "-c search_path={schema} -c statement_timeout=10000"
        ));
    config
}

fn fresh_schema(schema: &str) -> Client {
    let mut admin = config(schema).connect(NoTls).unwrap();
    admin
        .batch_execute(&format!(
            "DROP SCHEMA IF EXISTS {schema} CASCADE; CREATE SCHEMA {schema}"
        ))
        .unwrap();
    Driver::connect(&config(schema))
        .unwrap()
        .create_table()
        .unwrap();
    admin
}

fn connections(schema: &str) -> Vec<Driver> {
    (0..THREADS)
        .map(|_| Driver::connect(&config(schema)).unwrap())
        .collect()
}

fn client() -> ClientId {
    ClientId::parse("client-a").unwrap()
}

fn code(name: &str) -> AuthorizationCode {
    AuthorizationCode::parse(name).unwrap()
}

fn request(token: &str) -> Request {
    Request::new(client(), TokenId::parse(token).unwrap(), NOW)
}

fn issue<S: Storage>(driver: &mut Driver, code: &AuthorizationCode, expires_at: Time) {
    let record = S::encode(&Grant::new(client(), expires_at));
    driver.issue(code, &record).unwrap();
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Outcome {
    Granted,
    Refused(Refusal),
}

fn strict<P: Plugin>(
    driver: &mut Driver,
    plugin: &Admitted<P>,
    code: &AuthorizationCode,
    token: &str,
) -> Outcome {
    let state = driver.exchange(plugin, code, request(token)).unwrap();
    match P::answer(&state) {
        Answer::Granted(_) => Outcome::Granted,
        Answer::Refused(refusal) => Outcome::Refused(refusal),
        Answer::Pending => panic!("the plugin rested while pending"),
    }
}

fn loose<P: LoosePlugin>(
    driver: &mut Driver,
    plugin: &P,
    code: &AuthorizationCode,
    token: &str,
) -> Outcome {
    let state = driver.exchange_loose(plugin, code, request(token)).unwrap();
    match P::answer(&state) {
        LooseAnswer::Granted => Outcome::Granted,
        LooseAnswer::Refused(refusal) => Outcome::Refused(refusal),
        LooseAnswer::Pending => panic!("the plugin rested while pending"),
    }
}

fn race(
    schema: &str,
    exchange: impl Fn(&mut Driver, &AuthorizationCode, &str) -> Outcome + Sync,
) -> BTreeMap<usize, usize> {
    let _admin = fresh_schema(schema);
    let mut drivers = connections(schema);
    let mut winners_per_trial = BTreeMap::new();
    for trial in 0..TRIALS {
        let code = code(&format!("code-{trial}"));
        issue::<KeepsExpiry>(&mut drivers[0], &code, LATER);
        let winners = thread::scope(|scope| {
            let handles: Vec<_> = drivers
                .iter_mut()
                .enumerate()
                .map(|(index, driver)| {
                    let (code, exchange) = (&code, &exchange);
                    scope.spawn(move || exchange(driver, code, &format!("token-{trial}-{index}")))
                })
                .collect();
            handles
                .into_iter()
                .map(|handle| handle.join().unwrap())
                .filter(|outcome| *outcome == Outcome::Granted)
                .count()
        });
        *winners_per_trial.entry(winners).or_insert(0) += 1;
    }
    println!("{schema}: threads={THREADS} trials={TRIALS} winners->trials={winners_per_trial:?}");
    winners_per_trial
}

#[test]
#[ignore = "needs PostgreSQL"]
fn conditional_update_has_one_winner_when_all_read_first() {
    let plugin = admit(
        Gated::new(ConditionalUpdate::<KeepsExpiry>::new()),
        Consent::VerifiedOnly,
    )
    .unwrap();
    let winners = race("correct_gated", |driver, code, token| {
        strict(driver, &plugin, code, token)
    });
    assert_eq!(winners, BTreeMap::from([(1, TRIALS)]));
}

#[test]
#[ignore = "needs PostgreSQL"]
fn conditional_update_has_one_winner_without_a_gate() {
    let plugin = admit(
        ConditionalUpdate::<KeepsExpiry>::new(),
        Consent::VerifiedOnly,
    )
    .unwrap();
    let winners = race("correct_free", |driver, code, token| {
        strict(driver, &plugin, code, token)
    });
    assert_eq!(winners, BTreeMap::from([(1, TRIALS)]));
}

#[test]
#[ignore = "needs PostgreSQL"]
fn read_then_write_has_many_winners_when_all_read_first() {
    let plugin = Gated::new(ReadThenWrite::<KeepsExpiry>::new());
    let winners = race("naive_gated", |driver, code, token| {
        loose(driver, &plugin, code, token)
    });
    assert!(winners.keys().all(|count| *count >= 2));
}

// Reports how often the race shows up by chance, so it asserts only that someone wins.
#[test]
#[ignore = "needs PostgreSQL"]
fn read_then_write_without_a_gate_is_measured() {
    let plugin = ReadThenWrite::<KeepsExpiry>::new();
    let winners = race("naive_free", |driver, code, token| {
        loose(driver, &plugin, code, token)
    });
    assert!(!winners.contains_key(&0));
}

fn exchange_expired<S: Storage>(schema: &str) -> Outcome {
    let _admin = fresh_schema(schema);
    let mut driver = Driver::connect(&config(schema)).unwrap();
    issue::<S>(&mut driver, &code("expired"), EARLIER);
    let plugin = admit(ConditionalUpdate::<S>::new(), Consent::AcceptUnverified).unwrap();
    let outcome = strict(&mut driver, &plugin, &code("expired"), "token");
    println!("{schema}: expired code -> {outcome:?}");
    outcome
}

#[test]
#[ignore = "needs PostgreSQL"]
fn kept_expiry_refuses_an_expired_code() {
    assert_eq!(
        exchange_expired::<KeepsExpiry>("expiry_kept"),
        Outcome::Refused(Refusal::Expired)
    );
}

#[test]
#[ignore = "needs PostgreSQL"]
fn dropped_expiry_accepts_an_expired_code() {
    assert_eq!(
        exchange_expired::<DropsExpiry>("expiry_dropped"),
        Outcome::Granted
    );
}

#[test]
#[ignore = "needs PostgreSQL"]
fn constant_expiry_accepts_an_expired_code() {
    assert_eq!(
        exchange_expired::<ConstantExpiry>("expiry_constant"),
        Outcome::Granted
    );
}

#[test]
#[ignore = "needs PostgreSQL"]
fn a_not_null_column_stops_a_missing_value_but_not_a_constant() {
    let mut admin = fresh_schema("expiry_required");
    admin
        .batch_execute("ALTER TABLE authorization_codes ALTER COLUMN expires_at SET NOT NULL")
        .unwrap();
    let mut driver = Driver::connect(&config("expiry_required")).unwrap();
    let grant = Grant::new(client(), EARLIER);

    let missing = driver.issue(&code("dropped"), &DropsExpiry::encode(&grant));
    match missing {
        Err(DriverError::Database(error)) => println!(
            "expiry_required: dropped -> {}",
            error.as_db_error().unwrap().message()
        ),
        other => panic!("expected a constraint violation, got {other:?}"),
    }

    driver
        .issue(&code("constant"), &ConstantExpiry::encode(&grant))
        .unwrap();
    let plugin = admit(
        ConditionalUpdate::<ConstantExpiry>::new(),
        Consent::AcceptUnverified,
    )
    .unwrap();
    assert_eq!(
        strict(&mut driver, &plugin, &code("constant"), "token"),
        Outcome::Granted
    );
}

#[test]
#[ignore = "needs PostgreSQL"]
fn reset_then_claim_wins_twice_without_any_concurrency() {
    let _admin = fresh_schema("reset");
    let mut driver = Driver::connect(&config("reset")).unwrap();
    issue::<KeepsExpiry>(&mut driver, &code("once"), LATER);
    let plugin = admit(
        ResetThenClaim::<KeepsExpiry>::new(),
        Consent::AcceptUnverified,
    )
    .unwrap();
    assert_eq!(
        strict(&mut driver, &plugin, &code("once"), "first"),
        Outcome::Granted
    );
    assert_eq!(
        strict(&mut driver, &plugin, &code("once"), "second"),
        Outcome::Granted
    );
}
