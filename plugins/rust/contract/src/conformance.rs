use std::collections::BTreeMap;
use std::fmt::Debug;
use std::io::Write as _;
use std::sync::Barrier;
use std::thread;
use std::time::{Duration, Instant};

use saniwa_lyren_exchange::{
    AuthorizationCode, ClientAuthentication, ClientId, ClientKind, CodeChallenge, CodeState,
    Command, Event, ExchangeRecord, Grant, Issuance, IssuedToken, NoncePresence, OauthVersion,
    Outcome, Presentation, RedirectMatch, ReplayRecord, Reply, Spent, State, Time, TokenId,
    TokenSlot, TokenStatus, VerifierCheck, VerifierMatch, apply, check_verifier, initial, rule,
    state_codes_at, state_tokens_at,
};

use crate::codec::CheckedCodec;
use crate::flow::{HostError, Refusal};
use crate::host::{Exchange, exchange, issue};
use crate::scope::Target;
use crate::storage::{Exchanged, Issued, Revocation, Storage, StorageError};

const CONNECTIONS: usize = 8;
const CONCURRENT_TRIALS: u32 = 200;
const REPLAY_TRIALS: u32 = 500;
const REPLAY_DELAY_MICROSECONDS: u64 = 4000;
const ROUNDS: u32 = 60;
const STEPS: u32 = 30;
const SEED: u64 = 0x5341_4e49_5741;

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Engine(String);

impl Engine {
    #[must_use]
    pub fn new(description: impl Into<String>) -> Self {
        Self(description.into())
    }
}

/// Reads that only the tests need. The host flow never calls them.
pub trait Inspect: Storage {
    /// The codec that the storage uses.
    type Codec: CheckedCodec;

    fn token(&mut self, token: &TokenId) -> Result<TokenSlot, StorageError>;

    fn engine(&mut self) -> Result<Engine, StorageError>;
}

struct Tally {
    name: &'static str,
    unit: &'static str,
    trials: u32,
    violations: u32,
    detail: String,
    first: Option<String>,
}

impl Tally {
    fn new(name: &'static str, unit: &'static str, detail: String) -> Self {
        Self {
            name,
            unit,
            trials: 0,
            violations: 0,
            detail,
            first: None,
        }
    }

    fn record(&mut self, problem: Option<String>) {
        self.trials += 1;
        if let Some(problem) = problem {
            self.violations += 1;
            self.first.get_or_insert(problem);
        }
    }

    fn expect<T: PartialEq + Debug>(&mut self, what: &str, actual: T, expected: T) {
        self.record((actual != expected).then(|| format!("{what}: {actual:?}, not {expected:?}")));
    }
}

struct Random(u64);

impl Random {
    fn next(&mut self) -> u64 {
        self.0 ^= self.0 << 13;
        self.0 ^= self.0 >> 7;
        self.0 ^= self.0 << 17;
        self.0
    }

    fn below(&mut self, limit: u64) -> u64 {
        self.next() % limit
    }

    fn pick<T: Copy>(&mut self, values: &[T]) -> T {
        values[self.below(values.len() as u64) as usize]
    }

    fn mostly<T: Copy>(&mut self, usual: T, unusual: T) -> T {
        if self.below(8) == 0 { unusual } else { usual }
    }
}

fn code(name: String) -> AuthorizationCode {
    match AuthorizationCode::new(name) {
        Ok(code) => code,
        Err(_) => unreachable!("the name is not empty"),
    }
}

fn token(name: String) -> TokenId {
    match TokenId::new(name) {
        Ok(token) => token,
        Err(_) => unreachable!("the name is not empty"),
    }
}

fn client(name: &str) -> ClientId {
    match ClientId::new(name.to_owned()) {
        Ok(client) => client,
        Err(_) => unreachable!("the name is not empty"),
    }
}

fn grant(expires_at: u64, version: OauthVersion) -> Grant {
    Grant {
        client: client("client-a"),
        expires_at: Time::new(expires_at),
        version,
        challenge: CodeChallenge::WithChallenge,
        kind: ClientKind::Confidential,
    }
}

fn presentation(code: &AuthorizationCode, token: TokenId) -> Presentation {
    Presentation {
        code: code.clone(),
        client: client("client-a"),
        token,
        authentication: ClientAuthentication::Authenticated,
        redirect: RedirectMatch::SameRedirectUri,
        verifier: VerifierMatch::VerifierMatches,
    }
}

fn slot(code: &AuthorizationCode, status: TokenStatus) -> TokenSlot {
    TokenSlot::TokenOf(IssuedToken {
        code: code.clone(),
        client: client("client-a"),
        status,
    })
}

fn operations<C: Inspect>(connect: &impl Fn() -> C) -> Tally {
    let mut tally = Tally::new(
        "conformance.operations",
        "expectations",
        "conditional writes, one transaction per exchange".to_owned(),
    );
    let mut storage = connect();
    let first = code("operations-code-1".to_owned());
    let second = code("operations-code-2".to_owned());
    let held = token("operations-token-1".to_owned());
    let other = token("operations-token-2".to_owned());
    let granted = grant(100, OauthVersion::Oauth20);
    let replaced = Grant {
        challenge: CodeChallenge::WithoutChallenge,
        kind: ClientKind::Public,
        ..grant(200, OauthVersion::Oauth21)
    };
    let spent = CodeState::Used(Spent {
        granted: granted.clone(),
        token: held.clone(),
    });
    let record = |code: &AuthorizationCode, token: &TokenId| ExchangeRecord {
        code: code.clone(),
        granted: granted.clone(),
        token: token.clone(),
    };
    let replay = |code: &AuthorizationCode, token: &TokenId| ReplayRecord {
        code: code.clone(),
        token: token.clone(),
    };

    tally.expect("unknown code", storage.find(&first), Ok(CodeState::Absent));
    tally.expect("issue", storage.issue(&first, &granted), Ok(Issued::Saved));
    tally.expect(
        "issued code",
        storage.find(&first),
        Ok(CodeState::Unused(granted.clone())),
    );
    tally.expect(
        "issue of a registered code",
        storage.issue(&first, &replaced),
        Ok(Issued::AlreadyRegistered),
    );
    tally.expect(
        "code after a second issue",
        storage.find(&first),
        Ok(CodeState::Unused(granted.clone())),
    );
    tally.expect(
        "exchange",
        storage.exchange(&record(&first, &held)),
        Ok(Exchanged::Exchanged),
    );
    tally.expect("exchanged code", storage.find(&first), Ok(spent.clone()));
    tally.expect(
        "exchanged token",
        storage.token(&held),
        Ok(slot(&first, TokenStatus::Active)),
    );
    tally.expect(
        "exchange of a used code",
        storage.exchange(&record(&first, &other)),
        Ok(Exchanged::CodeNotUnused),
    );
    tally.expect(
        "used code after it",
        storage.find(&first),
        Ok(spent.clone()),
    );
    tally.expect(
        "refused token",
        storage.token(&other),
        Ok(TokenSlot::NoToken),
    );
    tally.expect(
        "issue of a used code",
        storage.issue(&first, &replaced),
        Ok(Issued::AlreadyRegistered),
    );
    tally.expect("used code after an issue", storage.find(&first), Ok(spent));
    tally.expect(
        "second issue",
        storage.issue(&second, &granted),
        Ok(Issued::Saved),
    );
    tally.expect(
        "exchange with a taken token",
        storage.exchange(&record(&second, &held)),
        Ok(Exchanged::TokenTaken),
    );
    tally.expect(
        "code after a taken token",
        storage.find(&second),
        Ok(CodeState::Unused(granted.clone())),
    );
    tally.expect(
        "token after it was offered again",
        storage.token(&held),
        Ok(slot(&first, TokenStatus::Active)),
    );
    tally.expect(
        "revocation through another code",
        storage.revoke(&replay(&second, &held)),
        Ok(Revocation::TokenNotRecorded),
    );
    tally.expect(
        "token after it",
        storage.token(&held),
        Ok(slot(&first, TokenStatus::Active)),
    );
    tally.expect(
        "revocation of an unknown token",
        storage.revoke(&replay(&first, &other)),
        Ok(Revocation::TokenNotRecorded),
    );
    for _ in 0..2 {
        tally.expect(
            "revocation",
            storage.revoke(&replay(&first, &held)),
            Ok(Revocation::Revoked),
        );
        tally.expect(
            "revoked token",
            storage.token(&held),
            Ok(slot(&first, TokenStatus::Revoked)),
        );
    }
    tally.expect(
        "exchange of an unknown code",
        storage.exchange(&record(&code("operations-code-3".to_owned()), &other)),
        Ok(Exchanged::CodeNotUnused),
    );
    tally
}

fn reply_index(reply: Reply) -> usize {
    match reply {
        Reply::Accepted => 0,
        Reply::InvalidClient => 1,
        Reply::InvalidGrant => 2,
        Reply::HostReusedNumber => 3,
        Reply::InvalidRequest => 4,
    }
}

fn random_command(random: &mut Random, codes: &[AuthorizationCode], tokens: &[TokenId]) -> Command {
    let target = codes[random.below(codes.len() as u64) as usize].clone();
    let owner = client(random.mostly("client-a", "client-b"));
    if random.below(4) == 0 {
        let expires_at = random.pick(&[0, 100, 101, u64::MAX, 1 << 63]);
        Command::IssueCode(Issuance {
            code: target,
            client: owner,
            expires_at: Time::new(expires_at),
            version: random.pick(&[OauthVersion::Oauth20, OauthVersion::Oauth21]),
            challenge: random.pick(&[
                CodeChallenge::WithChallenge,
                CodeChallenge::WithoutChallenge,
            ]),
            kind: random.pick(&[ClientKind::Confidential, ClientKind::Public]),
            nonce: random.pick(&[NoncePresence::WithNonce, NoncePresence::WithoutNonce]),
        })
    } else {
        Command::ExchangeCode(Presentation {
            code: target,
            client: owner,
            token: tokens[random.below(tokens.len() as u64) as usize].clone(),
            authentication: {
                let unusual = random.pick(&[
                    ClientAuthentication::NoCredentials,
                    ClientAuthentication::Unauthenticated,
                ]);
                random.mostly(ClientAuthentication::Authenticated, unusual)
            },
            redirect: random.mostly(
                RedirectMatch::SameRedirectUri,
                random_redirect_other(random.0),
            ),
            verifier: random.pick(&[
                VerifierMatch::VerifierMatches,
                VerifierMatch::VerifierMatches,
                VerifierMatch::VerifierMatches,
                VerifierMatch::NoVerifier,
                VerifierMatch::NoVerifier,
                VerifierMatch::NoVerifier,
                VerifierMatch::VerifierDiffers,
            ]),
        })
    }
}

fn random_redirect_other(bits: u64) -> RedirectMatch {
    if bits & 1 == 0 {
        RedirectMatch::DifferentRedirectUri
    } else {
        RedirectMatch::NoRedirectUri
    }
}

fn perform<S: Storage>(
    storage: &mut S,
    now: Time,
    command: &Command,
) -> Result<(Reply, Option<ExchangeRecord>), HostError> {
    match command {
        Command::IssueCode(issuance) => {
            issue(storage, now, issuance).map(|outcome| (outcome.reply(), None))
        }
        Command::ExchangeCode(presented) => exchange(storage, now, presented).map(|outcome| {
            let reply = outcome.reply();
            match outcome {
                Exchange::Granted(record) => (reply, Some(record)),
                Exchange::Refused(_) => (reply, None),
            }
        }),
        Command::PassTime => unreachable!("the host receives the time as an argument"),
    }
}

fn stored_difference<S: Inspect>(
    storage: &mut S,
    model: &State,
    codes: &[AuthorizationCode],
    tokens: &[TokenId],
) -> Option<String> {
    for (index, key) in codes.iter().enumerate() {
        let actual = storage.find(key);
        let expected = Ok(state_codes_at(&model.codes, key));
        if actual != expected {
            return Some(format!("code {index}: {actual:?}, not {expected:?}"));
        }
    }
    for (index, key) in tokens.iter().enumerate() {
        let actual = storage.token(key);
        let expected = Ok(state_tokens_at(&model.tokens, key));
        if actual != expected {
            return Some(format!("token {index}: {actual:?}, not {expected:?}"));
        }
    }
    None
}

fn sequential<C: Inspect>(connect: &impl Fn() -> C) -> Tally {
    let mut tally = Tally::new(
        "conformance.sequential",
        "rounds",
        format!("{STEPS} operations each, seed {SEED:#x}"),
    );
    let mut storage = connect();
    let mut random = Random(SEED);
    let mut replies = [0_u32; 5];
    let mut events = BTreeMap::new();
    for round in 0..ROUNDS {
        let codes: Vec<_> = (0..3)
            .map(|index| code(format!("sequential-{round}-code-{index}")))
            .collect();
        let tokens: Vec<_> = (0..4)
            .map(|index| token(format!("sequential-{round}-token-{index}")))
            .collect();
        let mut model = initial();
        let mut problem = None;
        for step in 0..STEPS {
            let now = Time::new(random.pick(&[0, 99, 100, 101, u64::MAX]));
            let command = random_command(&mut random, &codes, &tokens);
            model = State {
                clock: now,
                ..model
            };
            let verdict = rule(&model, &command);
            replies[reply_index(verdict.reply)] += 1;
            let mut exchanged = None;
            if let Outcome::Happened(event) = &verdict.outcome {
                let name = match event {
                    Event::CodeIssued(_) => "issued",
                    Event::CodeExchanged(record) => {
                        exchanged = Some(record.clone());
                        "exchanged"
                    }
                    Event::ReplayDetected(_) => "replayed",
                    Event::TimePassed => "time",
                };
                *events.entry(name).or_insert(0_u32) += 1;
                model = match apply(&model, event) {
                    Ok(next) => next,
                    Err(_) => unreachable!("no event here advances the clock"),
                };
            }
            let actual = perform(&mut storage, now, &command);
            let expected = Ok((verdict.reply, exchanged));
            problem = if actual == expected {
                stored_difference(&mut storage, &model, &codes, &tokens)
            } else {
                Some(format!("reply {actual:?}, not {expected:?}"))
            }
            .map(|difference| {
                format!("round {round} step {step} at {now:?} {command:?}: {difference}")
            });
            if problem.is_some() {
                break;
            }
        }
        tally.record(problem);
    }
    if tally.violations == 0 && (replies.contains(&0) || events.len() != 3) {
        tally.record(Some(format!(
            "the operations missed a case: replies {replies:?}, events {events:?}"
        )));
    }
    tally
}

#[derive(Default)]
struct RaceCounts {
    successes: u32,
    active: u32,
    other: u32,
}

impl RaceCounts {
    fn detail(&self) -> String {
        format!(
            "trials without exactly one success: {}, with an active token after a replay: {}, with another deviation: {}",
            self.successes, self.active, self.other
        )
    }
}

fn spin(delay: Duration) {
    let start = Instant::now();
    while start.elapsed() < delay {
        std::hint::spin_loop();
    }
}

fn race<C: Inspect + Send>(
    pool: &mut [C],
    label: &str,
    delays: &[Duration],
    counts: &mut RaceCounts,
) -> Option<String> {
    let now = Time::new(0);
    let shared = code(format!("{label}-code"));
    match pool[0].issue(&shared, &grant(100, OauthVersion::Oauth20)) {
        Ok(Issued::Saved) => {}
        other => {
            counts.other += 1;
            return Some(format!("{label}: the code was not issued: {other:?}"));
        }
    }
    let tokens: Vec<_> = (0..pool.len())
        .map(|index| token(format!("{label}-token-{index}")))
        .collect();
    let barrier = Barrier::new(pool.len());
    let results: Vec<_> = thread::scope(|scope| {
        let handles: Vec<_> = pool
            .iter_mut()
            .zip(&tokens)
            .zip(delays)
            .map(|((storage, token), delay)| {
                let presented = presentation(&shared, token.clone());
                let barrier = &barrier;
                scope.spawn(move || {
                    barrier.wait();
                    spin(*delay);
                    exchange(storage, now, &presented)
                })
            })
            .collect();
        handles.into_iter().map(|handle| handle.join()).collect()
    });

    let mut granted = 0;
    let mut active = false;
    let mut problem = None;
    for (result, token) in results.iter().zip(&tokens) {
        let stored = pool[0].token(token);
        active |= matches!(
            &stored,
            Ok(TokenSlot::TokenOf(issued)) if issued.status == TokenStatus::Active
        );
        let expected = match result {
            Ok(Ok(Exchange::Granted(_))) => {
                granted += 1;
                slot(&shared, TokenStatus::Revoked)
            }
            Ok(Ok(Exchange::Refused(Refusal::InvalidGrant))) => TokenSlot::NoToken,
            other => {
                problem = Some(format!("{label}: a request ended with {other:?}"));
                continue;
            }
        };
        if stored != Ok(expected) {
            problem = Some(format!("{label}: a token is {stored:?}"));
        }
    }
    if granted != 1 {
        counts.successes += 1;
        problem = Some(format!("{label}: {granted} requests succeeded"));
    }
    if active {
        counts.active += 1;
        problem = Some(format!("{label}: a token stayed active after a replay"));
    }
    if granted == 1 && !active && problem.is_some() {
        counts.other += 1;
    }
    problem
}

fn concurrent_exchange<C: Inspect + Send>(connect: &impl Fn() -> C) -> Tally {
    let mut tally = Tally::new("conformance.concurrent_exchange", "trials", String::new());
    let mut pool: Vec<_> = (0..CONNECTIONS).map(|_| connect()).collect();
    let mut counts = RaceCounts::default();
    for trial in 0..CONCURRENT_TRIALS {
        let label = format!("concurrent-{trial}");
        let delays = [Duration::ZERO; CONNECTIONS];
        tally.record(race(&mut pool, &label, &delays, &mut counts));
    }
    tally.detail = format!(
        "{CONNECTIONS} connections exchanging one code; {}",
        counts.detail()
    );
    tally
}

fn replay_during_exchange<C: Inspect + Send>(connect: &impl Fn() -> C) -> Tally {
    let mut tally = Tally::new(
        "conformance.replay_during_exchange",
        "trials",
        String::new(),
    );
    let mut pool: Vec<_> = (0..2).map(|_| connect()).collect();
    let mut random = Random(SEED);
    let mut counts = RaceCounts::default();
    for trial in 0..REPLAY_TRIALS {
        let label = format!("replay-{trial}");
        let late = Duration::from_micros(random.below(REPLAY_DELAY_MICROSECONDS));
        let mut delays = [Duration::ZERO, late];
        delays.rotate_left((trial % 2) as usize);
        tally.record(race(&mut pool, &label, &delays, &mut counts));
    }
    tally.detail = format!(
        "a second request 0 to {REPLAY_DELAY_MICROSECONDS} microseconds later; {}",
        counts.detail()
    );
    tally
}

fn expiry_and_reread<C: Inspect>(connect: &impl Fn() -> C) -> Tally {
    let mut tally = Tally::new(
        "conformance.expiry_and_reread",
        "expectations",
        "expiry times 0, 1, 2^63-1, 2^63 and 2^64-1 with every version, code challenge value and client kind, read by a second connection"
            .to_owned(),
    );
    let mut writer = connect();
    let mut reader = connect();
    let mut grants = Vec::new();
    for expires_at in [0, 1, (1 << 63) - 1, 1 << 63, u64::MAX] {
        for version in [OauthVersion::Oauth20, OauthVersion::Oauth21] {
            for challenge in [
                CodeChallenge::WithChallenge,
                CodeChallenge::WithoutChallenge,
            ] {
                for kind in [ClientKind::Confidential, ClientKind::Public] {
                    grants.push(Grant {
                        challenge,
                        kind,
                        ..grant(expires_at, version)
                    });
                }
            }
        }
    }
    for (number, granted) in grants.into_iter().enumerate() {
        let key = code(format!("expiry-{number}-code"));
        let held = token(format!("expiry-{number}-token"));
        let expires_at = granted.expires_at.get();
        tally.expect("issue", writer.issue(&key, &granted), Ok(Issued::Saved));
        tally.expect(
            "grant read by another connection",
            reader.find(&key),
            Ok(CodeState::Unused(granted.clone())),
        );
        let verifier = match granted.challenge {
            CodeChallenge::WithChallenge => VerifierMatch::VerifierMatches,
            CodeChallenge::WithoutChallenge => VerifierMatch::NoVerifier,
        };
        let presented = Presentation {
            verifier,
            ..presentation(&key, held.clone())
        };
        // Some stored grants can never be exchanged, because the rules require PKCE for them.
        let redeemable = check_verifier(
            &granted.version,
            &granted.kind,
            &granted.challenge,
            &verifier,
        ) == VerifierCheck::VerifierAllowed;
        let refusal = if redeemable {
            Refusal::InvalidGrant
        } else {
            Refusal::InvalidRequest
        };
        for late in [expires_at, expires_at.saturating_add(1)] {
            tally.expect(
                "exchange of an expired code",
                exchange(&mut writer, Time::new(late), &presented),
                Ok(Exchange::Refused(refusal)),
            );
        }
        tally.expect(
            "expired code",
            reader.find(&key),
            Ok(CodeState::Unused(granted.clone())),
        );
        tally.expect(
            "token of an expired code",
            reader.token(&held),
            Ok(TokenSlot::NoToken),
        );
        let Some(in_time) = expires_at.checked_sub(1) else {
            continue;
        };
        let result = exchange(&mut writer, Time::new(in_time), &presented);
        if !redeemable {
            tally.expect(
                "exchange without the required PKCE",
                result,
                Ok(Exchange::Refused(refusal)),
            );
            continue;
        }
        tally.expect(
            "exchange just before the expiry",
            result,
            Ok(Exchange::Granted(ExchangeRecord {
                code: key.clone(),
                granted: granted.clone(),
                token: held.clone(),
            })),
        );
        tally.expect(
            "spent code read by another connection",
            reader.find(&key),
            Ok(CodeState::Used(Spent {
                granted,
                token: held.clone(),
            })),
        );
        tally.expect(
            "token read by another connection",
            reader.token(&held),
            Ok(slot(&key, TokenStatus::Active)),
        );
    }
    tally
}

fn identifiers<C: Inspect>(connect: &impl Fn() -> C) -> Tally {
    let mut tally = Tally::new(
        "conformance.identifiers",
        "expectations",
        "codes, clients and tokens with NUL, with non-ASCII text and with 5000 bytes".to_owned(),
    );
    let mut storage = connect();
    let mut random = Random(SEED);
    let long: String = (0..5000)
        .map(|_| char::from(b'a' + random.below(26) as u8))
        .collect();
    let now = Time::new(0);
    for (number, text) in ["\0", "a\0b", "é-日本-🔑", long.as_str()]
        .into_iter()
        .enumerate()
    {
        let key = code(format!("identifiers-{number}-code-{text}"));
        let neighbor = code(format!("identifiers-{number}-code-{text}-other"));
        let owner = client(&format!("identifiers-client-{text}"));
        let held = token(format!("identifiers-{number}-token-{text}"));
        let granted = Grant {
            client: owner.clone(),
            ..grant(100, OauthVersion::Oauth20)
        };
        let presented = Presentation {
            client: owner.clone(),
            ..presentation(&key, held.clone())
        };
        let issued = |status| {
            TokenSlot::TokenOf(IssuedToken {
                code: key.clone(),
                client: owner.clone(),
                status,
            })
        };
        let refused = Ok(Exchange::Refused(Refusal::InvalidGrant));
        tally.expect("unknown code", storage.find(&key), Ok(CodeState::Absent));
        tally.expect(
            "exchange of an unknown code",
            exchange(&mut storage, now, &presented),
            refused.clone(),
        );
        tally.expect("issue", storage.issue(&key, &granted), Ok(Issued::Saved));
        tally.expect(
            "issued code",
            storage.find(&key),
            Ok(CodeState::Unused(granted.clone())),
        );
        tally.expect(
            "code with a longer name",
            storage.find(&neighbor),
            Ok(CodeState::Absent),
        );
        tally.expect(
            "exchange",
            exchange(&mut storage, now, &presented),
            Ok(Exchange::Granted(ExchangeRecord {
                code: key.clone(),
                granted,
                token: held.clone(),
            })),
        );
        tally.expect(
            "exchanged token",
            storage.token(&held),
            Ok(issued(TokenStatus::Active)),
        );
        tally.expect("replay", exchange(&mut storage, now, &presented), refused);
        tally.expect(
            "revoked token",
            storage.token(&held),
            Ok(issued(TokenStatus::Revoked)),
        );
    }
    tally
}

/// `connect` must open connections to one empty storage area. Panics if a check is violated.
pub fn assert_conforms<C: Inspect + Send>(connect: impl Fn() -> C) {
    let checks: [&dyn Fn() -> Tally; 6] = [
        &|| operations(&connect),
        &|| sequential(&connect),
        &|| concurrent_exchange(&connect),
        &|| replay_during_exchange(&connect),
        &|| expiry_and_reread(&connect),
        &|| identifiers(&connect),
    ];
    let mut results = match connect().engine() {
        Ok(Engine(engine)) => format!("engine | {engine}\n"),
        Err(error) => panic!("the database cannot be identified: {error:?}"),
    };
    let target =
        Target::current().map_or_else(|error| error.to_string(), |target| target.to_string());
    results.push_str(&format!(
        "target | {target}\nstorage | {}\ncodec | {}\nharness | {}\n",
        std::any::type_name::<C>(),
        std::any::type_name::<C::Codec>(),
        <C::Codec as CheckedCodec>::HARNESS
    ));
    let mut violated = Vec::new();
    for check in checks {
        let tally = check();
        println!(
            "{}: {} of {} {} violated; {}",
            tally.name, tally.violations, tally.trials, tally.unit, tally.detail
        );
        match tally.first {
            Some(first) => {
                println!("{}: first violation: {first}", tally.name);
                violated.push(tally.name);
            }
            None => results.push_str(&format!(
                "{} passed | {} {}: {}\n",
                tally.name, tally.trials, tally.unit, tally.detail
            )),
        }
    }
    assert!(violated.is_empty(), "violated: {violated:?}");
    if let Some(path) = std::env::var_os("SANIWA_LYREN_RESULTS") {
        let written = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(path)
            .and_then(|mut file| file.write_all(results.as_bytes()));
        if let Err(error) = written {
            panic!("the results cannot be written: {error}");
        }
    }
}
