use saniwa_lyren_exchange::*;
use std::collections::BTreeMap;

const SECRET: &str = "do-not-print";

fn code() -> AuthorizationCode {
    AuthorizationCode::new(format!("{SECRET}-code")).unwrap()
}

fn client() -> ClientId {
    ClientId::new(format!("{SECRET}-client")).unwrap()
}

fn token() -> TokenId {
    TokenId::new(format!("{SECRET}-token")).unwrap()
}

fn exchanged() -> Event {
    Event::CodeExchanged(ExchangeRecord {
        code: code(),
        granted: Grant {
            client: client(),
            expires_at: Time::new(1),
            version: OauthVersion::Oauth21,
            challenge: CodeChallenge::WithChallenge,
            kind: ClientKind::Confidential,
        },
        token: token(),
    })
}

fn issuance() -> Issuance {
    Issuance {
        code: code(),
        client: client(),
        expires_at: Time::new(1),
        version: OauthVersion::Oauth21,
        challenge: CodeChallenge::WithChallenge,
        kind: ClientKind::Confidential,
        nonce: NoncePresence::WithoutNonce,
    }
}

#[test]
fn empty_identifiers_are_rejected() {
    assert_eq!(AuthorizationCode::new(String::new()), Err(EmptyIdentifier));
    assert_eq!(ClientId::new(String::new()), Err(EmptyIdentifier));
    assert_eq!(TokenId::new(String::new()), Err(EmptyIdentifier));
    assert_eq!(code().as_str(), format!("{SECRET}-code"));
}

#[test]
fn time_overflow_is_a_failure() {
    let last = State { clock: Time::new(u64::MAX), ..initial() };
    assert_eq!(apply(&last, &Event::TimePassed), Err(TimeOverflow));
    let next_to_last = State { clock: Time::new(u64::MAX - 1), ..initial() };
    let advanced = apply(&next_to_last, &Event::TimePassed).unwrap();
    assert_eq!(advanced.clock, Time::new(u64::MAX));
}

#[test]
fn count_and_round_overflow_is_a_failure() {
    let full = AttemptTally { made: Count::new(u64::MAX), until: Time::new(1), round: Round::new(0) };
    assert_eq!(counted_once(&full), Err(TimeOverflow));
    let next_to_full = AttemptTally { made: Count::new(u64::MAX - 1), ..full };
    assert_eq!(counted_once(&next_to_full).unwrap().made, Count::new(u64::MAX));

    let last = AttemptTally {
        made: Count::new(0),
        until: Time::new(1),
        round: Round::new(u64::MAX),
    };
    assert_eq!(
        cleared_tally(&Time::new(0), &TallySlot::TallyHeld(last)),
        Err(TimeOverflow)
    );
}

#[test]
fn debug_output_and_errors_hide_identifiers() {
    assert_eq!(format!("{:?}", code()), "AuthorizationCode(..)");
    assert_eq!(format!("{:?}", client()), "ClientId(..)");
    assert_eq!(format!("{:?}", token()), "TokenId(..)");
    assert_eq!(format!("{EmptyIdentifier:?}"), "EmptyIdentifier");
    assert_eq!(format!("{TimeOverflow:?}"), "TimeOverflow");

    let state = apply(&initial(), &exchanged()).unwrap();
    let command = Command::IssueCode(issuance());
    let verdict = rule(&initial(), &command);
    let printed = format!("{state:#?} {command:?} {verdict:?} {:?}", exchanged());
    assert!(printed.contains("ClientId(..)"));
    assert!(!printed.contains(SECRET));
}

#[test]
fn apply_leaves_the_given_state_unchanged() {
    let empty = initial();
    let issued = apply(&empty, &Event::CodeIssued(issuance())).unwrap();
    assert_eq!(empty, initial());
    assert_ne!(issued, empty);

    let before = issued.clone();
    let spent = apply(&issued, &exchanged()).unwrap();
    assert_eq!(issued, before);
    assert_ne!(spent, before);

    let replay = Event::ReplayDetected(ReplayRecord { code: code(), token: token() });
    let kept = spent.clone();
    let revoked = apply(&spent, &replay).unwrap();
    assert_eq!(spent, kept);
    assert_ne!(revoked, kept);
}

#[test]
fn put_leaves_the_given_table_unchanged() {
    let table: BTreeMap<TokenId, TokenSlot> = BTreeMap::new();
    let updated = put(&table, &token(), &TokenSlot::NoToken);
    assert!(table.is_empty());
    assert_eq!(updated.len(), 1);
}
