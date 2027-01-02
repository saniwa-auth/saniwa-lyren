use std::collections::BTreeMap;

use saniwa_lyren_exchange::{
    AuthorizationCode, CodeState, Command, Event, ExchangeRecord, Grant, Issuance, IssuedToken,
    Outcome, Presentation, ReplayRecord, Reply, State, Time, TokenSlot, TokenStatus, Verdict, rule,
};

use crate::flow::{
    HostError, Judgement, LIMITS, Lost, Port, Refusal, Settled, TokenMark, Wrote, drive,
};
use crate::storage::{Exchanged, Issued, Revocation, Storage, StorageError};
use crate::verified::Verified;

#[must_use]
#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Issue {
    Registered,
    Refused(Refusal),
}

impl Issue {
    #[must_use]
    pub fn reply(&self) -> Reply {
        match self {
            Self::Registered => Reply::Accepted,
            Self::Refused(refusal) => refusal.reply(),
        }
    }
}

#[must_use]
#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Exchange {
    Granted(ExchangeRecord),
    Refused(Refusal),
}

impl Exchange {
    #[must_use]
    pub fn reply(&self) -> Reply {
        match self {
            Self::Granted(_) => Reply::Accepted,
            Self::Refused(refusal) => refusal.reply(),
        }
    }
}

pub struct Provider<S> {
    storage: S,
}

impl<S: Storage> Provider<S> {
    #[must_use]
    pub fn new(verified: Verified<S>) -> Self {
        Self {
            storage: verified.into_storage(),
        }
    }

    pub fn issue(&mut self, now: Time, issuance: &Issuance) -> Result<Issue, HostError> {
        issue(&mut self.storage, now, issuance)
    }

    pub fn exchange(
        &mut self,
        now: Time,
        presentation: &Presentation,
    ) -> Result<Exchange, HostError> {
        exchange(&mut self.storage, now, presentation)
    }
}

fn state_for(
    now: Time,
    code: &AuthorizationCode,
    code_state: CodeState,
    taken: Option<&Presentation>,
) -> State {
    // The rule reads only whether the slot of a taken token number is occupied.
    let tokens = taken.map(|presentation| {
        (
            presentation.token.clone(),
            TokenSlot::TokenOf(IssuedToken {
                code: presentation.code.clone(),
                client: presentation.client.clone(),
                status: TokenStatus::Active,
            }),
        )
    });
    State {
        clock: now,
        codes: BTreeMap::from([(code.clone(), code_state)]),
        tokens: tokens.into_iter().collect(),
    }
}

pub(crate) fn exchange_judgement(verdict: Verdict) -> Judgement<ExchangeRecord, ReplayRecord> {
    let refusal = Refusal::of(verdict.reply);
    match (verdict.outcome, refusal) {
        (Outcome::Happened(Event::CodeExchanged(record)), None) => Judgement::Write(record),
        (Outcome::Happened(Event::ReplayDetected(record)), Some(refusal)) => {
            Judgement::Revoke(record, refusal)
        }
        (Outcome::NoEvent, Some(refusal)) => Judgement::Refuse(refusal),
        _ => Judgement::Unexpected,
    }
}

fn issue_judgement(verdict: Verdict) -> Judgement<(AuthorizationCode, Grant), ReplayRecord> {
    let refusal = Refusal::of(verdict.reply);
    match (verdict.outcome, refusal) {
        (Outcome::Happened(Event::CodeIssued(issuance)), None) => {
            let Issuance {
                code,
                client,
                expires_at,
                version,
                challenge,
                kind,
                nonce: _,
            } = issuance;
            Judgement::Write((
                code,
                Grant {
                    client,
                    expires_at,
                    version,
                    challenge,
                    kind,
                },
            ))
        }
        (Outcome::NoEvent, Some(refusal)) => Judgement::Refuse(refusal),
        _ => Judgement::Unexpected,
    }
}

struct Issuing<'a, S> {
    storage: &'a mut S,
    now: Time,
    issuance: &'a Issuance,
}

impl<S: Storage> Port for Issuing<'_, S> {
    type Write = (AuthorizationCode, Grant);
    type Revoke = ReplayRecord;

    fn judge(
        &mut self,
        _: TokenMark,
    ) -> Result<Judgement<Self::Write, Self::Revoke>, StorageError> {
        let code_state = self.storage.find(&self.issuance.code)?;
        let state = state_for(self.now, &self.issuance.code, code_state, None);
        Ok(issue_judgement(rule(
            &state,
            &Command::IssueCode(self.issuance.clone()),
        )))
    }

    fn write(&mut self, (code, grant): &Self::Write) -> Result<Wrote, StorageError> {
        Ok(match self.storage.issue(code, grant)? {
            Issued::Saved => Wrote::Applied,
            Issued::AlreadyRegistered => Wrote::Lost(Lost::Record),
        })
    }

    fn revoke(&mut self, record: &Self::Revoke) -> Result<Revocation, StorageError> {
        self.storage.revoke(record)
    }
}

struct Exchanging<'a, S> {
    storage: &'a mut S,
    now: Time,
    presentation: &'a Presentation,
}

impl<S: Storage> Port for Exchanging<'_, S> {
    type Write = ExchangeRecord;
    type Revoke = ReplayRecord;

    fn judge(
        &mut self,
        token: TokenMark,
    ) -> Result<Judgement<Self::Write, Self::Revoke>, StorageError> {
        let code_state = self.storage.find(&self.presentation.code)?;
        let taken = match token {
            TokenMark::Unseen => None,
            TokenMark::Taken => Some(self.presentation),
        };
        let state = state_for(self.now, &self.presentation.code, code_state, taken);
        Ok(exchange_judgement(rule(
            &state,
            &Command::ExchangeCode(self.presentation.clone()),
        )))
    }

    fn write(&mut self, record: &Self::Write) -> Result<Wrote, StorageError> {
        Ok(match self.storage.exchange(record)? {
            Exchanged::Exchanged => Wrote::Applied,
            Exchanged::CodeNotUnused => Wrote::Lost(Lost::Record),
            Exchanged::TokenTaken => Wrote::Lost(Lost::Token),
        })
    }

    fn revoke(&mut self, record: &Self::Revoke) -> Result<Revocation, StorageError> {
        self.storage.revoke(record)
    }
}

pub(crate) fn issue<S: Storage>(
    storage: &mut S,
    now: Time,
    issuance: &Issuance,
) -> Result<Issue, HostError> {
    let mut port = Issuing {
        storage,
        now,
        issuance,
    };
    Ok(match drive(&mut port, LIMITS)? {
        Settled::Granted(_) => Issue::Registered,
        Settled::Refused(refusal) => Issue::Refused(refusal),
    })
}

pub(crate) fn exchange<S: Storage>(
    storage: &mut S,
    now: Time,
    presentation: &Presentation,
) -> Result<Exchange, HostError> {
    let mut port = Exchanging {
        storage,
        now,
        presentation,
    };
    Ok(match drive(&mut port, LIMITS)? {
        Settled::Granted(record) => Exchange::Granted(record),
        Settled::Refused(refusal) => Exchange::Refused(refusal),
    })
}
