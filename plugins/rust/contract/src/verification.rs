use saniwa_lyren_exchange::{
    AuthorizationCode, ClientId, ClientKind, CodeChallenge, Event, ExchangeRecord, Grant, Issuance,
    NoncePresence, OauthVersion, Outcome, ReplayRecord, Reply, Time, TokenId, Verdict,
};

use crate::codec::GrantCodec;
use crate::flow::{
    Budget, Finding, HostError, Judgement, LIMITS, Lost, Port, Refusal, Revoking, Settled, Step,
    TokenMark, Writing, Wrote, drive,
};
use crate::host::exchange_judgement;
use crate::storage::{Cause, Revocation, StorageError};

const TEXT_BYTES: usize = 4;

fn any_text() -> String {
    let bytes: [u8; TEXT_BYTES] = kani::any();
    let length: usize = kani::any();
    kani::assume(length >= 1 && length <= TEXT_BYTES);
    let text = std::str::from_utf8(&bytes[..length]);
    kani::assume(text.is_ok());
    text.unwrap().to_owned()
}

pub fn codec_round_trips<C: GrantCodec>() {
    let grant = Grant {
        client: ClientId::new(any_text()).unwrap(),
        expires_at: Time::new(kani::any()),
        version: if kani::any() {
            OauthVersion::Oauth20
        } else {
            OauthVersion::Oauth21
        },
        challenge: if kani::any() {
            CodeChallenge::WithChallenge
        } else {
            CodeChallenge::WithoutChallenge
        },
        kind: if kani::any() {
            ClientKind::Confidential
        } else {
            ClientKind::Public
        },
    };
    let decoded = C::decode(&C::encode(&grant));
    assert!(decoded == Ok(grant), "decode(encode(grant)) == grant");
}

fn any_refusal() -> Refusal {
    match kani::any::<u8>() {
        0 => Refusal::InvalidClient,
        1 => Refusal::InvalidGrant,
        2 => Refusal::HostReusedNumber,
        _ => Refusal::InvalidRequest,
    }
}

fn any_judgement() -> Judgement<bool, bool> {
    match kani::any::<u8>() {
        0 => Judgement::Write(kani::any()),
        1 => Judgement::Revoke(kani::any(), any_refusal()),
        2 => Judgement::Refuse(any_refusal()),
        _ => Judgement::Unexpected,
    }
}

fn any_error() -> StorageError {
    match kani::any::<u8>() {
        0 => StorageError::Serialization,
        1 => StorageError::ConnectionLost,
        _ => StorageError::Failed(Cause::new(String::new())),
    }
}

struct Arbitrary {
    applied: Option<bool>,
    replayed: Option<bool>,
    revoked: Option<bool>,
}

impl Port for Arbitrary {
    type Write = bool;
    type Revoke = bool;

    fn judge(&mut self, _: TokenMark) -> Result<Judgement<bool, bool>, StorageError> {
        if kani::any() {
            return Err(any_error());
        }
        let judgement = any_judgement();
        if let Judgement::Revoke(record, _) = judgement {
            self.replayed = Some(record);
        }
        Ok(judgement)
    }

    fn write(&mut self, record: &bool) -> Result<Wrote, StorageError> {
        match kani::any::<u8>() {
            0 => {
                self.applied = Some(*record);
                Ok(Wrote::Applied)
            }
            1 => Ok(Wrote::Lost(Lost::Record)),
            2 => Ok(Wrote::Lost(Lost::Token)),
            _ => Err(any_error()),
        }
    }

    fn revoke(&mut self, record: &bool) -> Result<Revocation, StorageError> {
        match kani::any::<u8>() {
            0 => {
                self.revoked = Some(*record);
                Ok(Revocation::Revoked)
            }
            1 => Ok(Revocation::TokenNotRecorded),
            _ => Err(any_error()),
        }
    }
}

fn driven() -> (Arbitrary, Result<Settled<bool>, HostError>) {
    let mut port = Arbitrary {
        applied: None,
        replayed: None,
        revoked: None,
    };
    let result = drive(&mut port, LIMITS);
    (port, result)
}

#[kani::proof]
#[kani::unwind(20)]
fn host_success_needs_exchange() {
    let (port, result) = driven();
    if let Ok(Settled::Granted(record)) = &result {
        assert!(
            port.applied == Some(*record),
            "success only after the storage applied that exchange"
        );
    }
    kani::cover!(matches!(result, Ok(Settled::Granted(_))));
    kani::cover!(matches!(result, Err(HostError::Contention)));
}

#[kani::proof]
#[kani::unwind(20)]
fn host_replay_needs_revocation() {
    let (port, result) = driven();
    if let Some(record) = port.replayed {
        assert!(
            !matches!(result, Ok(Settled::Granted(_))),
            "a replay never succeeds"
        );
        if result.is_ok() {
            assert!(
                port.revoked == Some(record),
                "an answer to a replay needs its revocation"
            );
        }
    }
    kani::cover!(port.replayed.is_some() && result.is_ok());
    kani::cover!(port.replayed.is_some() && result.is_err());
}

fn any_budget() -> Budget {
    Budget {
        rounds: kani::any(),
        retries: kani::any(),
    }
}

fn granted<W, R>(step: &Step<W, R>) -> bool {
    matches!(step, Step::Done(Ok(Settled::Granted(_))))
}

fn answered<W, R>(step: &Step<W, R>) -> bool {
    matches!(step, Step::Done(Ok(_)))
}

fn one_step_of_each_state() {
    let finding = Finding {
        budget: any_budget(),
        token: TokenMark::Unseen,
    };
    let judgement = any_judgement();
    let replay = match judgement {
        Judgement::Revoke(record, refusal) => Some((record, refusal)),
        _ => None,
    };
    let next = finding.judged(judgement);
    assert!(!granted(&next), "a judgement alone never succeeds");
    if let Some((record, refusal)) = replay {
        assert!(matches!(&next, Step::Revoke(revoking)
            if revoking.record == record && revoking.refusal == refusal));
    }
    let next = Finding::start(any_budget()).failed::<bool, bool>(any_error());
    assert!(!answered(&next));

    let record: bool = kani::any();
    let writing = || Writing {
        budget: any_budget(),
        record,
    };
    assert!(matches!(
        writing().applied::<bool>(),
        Step::Done(Ok(Settled::Granted(written))) if written == record
    ));
    let lost = if kani::any() {
        Lost::Record
    } else {
        Lost::Token
    };
    assert!(!answered(&writing().lost::<bool>(lost)));
    assert!(!answered(&writing().failed::<bool>(any_error())));
    assert!(
        matches!(
            writing().failed::<bool>(StorageError::ConnectionLost),
            Step::Done(Err(_))
        ),
        "a write with an unknown result is never repeated"
    );

    let refusal = any_refusal();
    let revoking = || Revoking {
        budget: any_budget(),
        record,
        refusal,
    };
    assert!(matches!(
        revoking().revoked::<bool>(),
        Step::Done(Ok(Settled::Refused(told))) if told == refusal
    ));
    assert!(!answered(&revoking().not_recorded::<bool>()));
    let next = revoking().failed::<bool>(any_error());
    assert!(!answered(&next));
    assert!(
        matches!(&next, Step::Done(Err(_)))
            || matches!(&next, Step::Revoke(again) if again.record == record)
    );
}

fn every_verdict() {
    let code = || AuthorizationCode::new("c".to_owned()).unwrap();
    let client = || ClientId::new("a".to_owned()).unwrap();
    let token = || TokenId::new("t".to_owned()).unwrap();
    let reply = match kani::any::<u8>() {
        0 => Reply::Accepted,
        1 => Reply::InvalidClient,
        2 => Reply::InvalidGrant,
        3 => Reply::HostReusedNumber,
        _ => Reply::InvalidRequest,
    };
    let grant = Grant {
        client: client(),
        expires_at: Time::new(1),
        version: OauthVersion::Oauth20,
        challenge: CodeChallenge::WithChallenge,
        kind: ClientKind::Confidential,
    };
    let kind: u8 = kani::any();
    let outcome = match kind {
        0 => Outcome::NoEvent,
        1 => Outcome::Happened(Event::CodeExchanged(ExchangeRecord {
            code: code(),
            granted: grant,
            token: token(),
        })),
        2 => Outcome::Happened(Event::ReplayDetected(ReplayRecord {
            code: code(),
            token: token(),
        })),
        3 => Outcome::Happened(Event::CodeIssued(Issuance {
            code: code(),
            client: client(),
            expires_at: Time::new(1),
            version: OauthVersion::Oauth20,
            challenge: CodeChallenge::WithChallenge,
            kind: ClientKind::Confidential,
            nonce: NoncePresence::WithoutNonce,
        })),
        _ => Outcome::Happened(Event::TimePassed),
    };
    let accepted = reply == Reply::Accepted;
    let judgement = exchange_judgement(Verdict { reply, outcome });
    assert!(matches!(judgement, Judgement::Write(_)) == (kind == 1 && accepted));
    assert!(matches!(judgement, Judgement::Revoke(..)) == (kind == 2 && !accepted));
    assert!(matches!(judgement, Judgement::Refuse(_)) == (kind == 0 && !accepted));
}

#[kani::proof]
#[kani::unwind(6)]
fn host_transitions() {
    one_step_of_each_state();
    every_verdict();
}
