use saniwa_lyren_exchange::Reply;

use crate::storage::{Revocation, StorageError};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Refusal {
    InvalidClient,
    InvalidGrant,
    HostReusedNumber,
    InvalidRequest,
}

impl Refusal {
    #[must_use]
    pub fn reply(self) -> Reply {
        match self {
            Self::InvalidClient => Reply::InvalidClient,
            Self::InvalidGrant => Reply::InvalidGrant,
            Self::HostReusedNumber => Reply::HostReusedNumber,
            Self::InvalidRequest => Reply::InvalidRequest,
        }
    }

    pub(crate) fn of(reply: Reply) -> Option<Self> {
        match reply {
            Reply::Accepted => None,
            Reply::InvalidClient => Some(Self::InvalidClient),
            Reply::InvalidGrant => Some(Self::InvalidGrant),
            Reply::HostReusedNumber => Some(Self::HostReusedNumber),
            Reply::InvalidRequest => Some(Self::InvalidRequest),
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Stage {
    Find,
    Write,
    Revoke,
}

/// The request has no answer. A host must not treat this as success or as a normal refusal.
#[derive(Clone, PartialEq, Eq, Debug)]
pub enum HostError {
    Storage { stage: Stage, error: StorageError },
    Contention,
    RevocationNotRecorded,
    RuleOutsideContract,
}

#[derive(Clone, Copy, Debug)]
pub(crate) struct Budget {
    pub(crate) rounds: u8,
    pub(crate) retries: u8,
}

pub(crate) const LIMITS: Budget = Budget {
    rounds: 3,
    retries: 5,
};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) enum TokenMark {
    Unseen,
    Taken,
}

pub(crate) enum Judgement<W, R> {
    Write(W),
    Revoke(R, Refusal),
    Refuse(Refusal),
    Unexpected,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) enum Lost {
    Record,
    Token,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(crate) enum Wrote {
    Applied,
    Lost(Lost),
}

pub(crate) enum Settled<W> {
    Granted(W),
    Refused(Refusal),
}

pub(crate) struct Finding {
    pub(crate) budget: Budget,
    pub(crate) token: TokenMark,
}

pub(crate) struct Writing<W> {
    pub(crate) budget: Budget,
    pub(crate) record: W,
}

pub(crate) struct Revoking<R> {
    pub(crate) budget: Budget,
    pub(crate) record: R,
    pub(crate) refusal: Refusal,
}

pub(crate) enum Step<W, R> {
    Find(Finding),
    Write(Writing<W>),
    Revoke(Revoking<R>),
    Done(Result<Settled<W>, HostError>),
}

impl Budget {
    fn retry(self) -> Option<Self> {
        self.retries.checked_sub(1).map(|retries| Self {
            rounds: self.rounds,
            retries,
        })
    }

    fn after_failed_write(self, error: &StorageError) -> Option<Self> {
        match error {
            StorageError::Serialization => self.retry(),
            StorageError::Failed(_) | StorageError::ConnectionLost => None,
        }
    }

    /// A lookup has no effect and a revocation is idempotent, so a lost connection is retried.
    fn after_failed_lookup_or_revocation(self, error: &StorageError) -> Option<Self> {
        match error {
            StorageError::Serialization | StorageError::ConnectionLost => self.retry(),
            StorageError::Failed(_) => None,
        }
    }
}

impl Finding {
    pub(crate) fn start(budget: Budget) -> Self {
        Self {
            budget,
            token: TokenMark::Unseen,
        }
    }

    pub(crate) fn judged<W, R>(self, judgement: Judgement<W, R>) -> Step<W, R> {
        match judgement {
            Judgement::Write(record) => Step::Write(Writing {
                budget: self.budget,
                record,
            }),
            Judgement::Revoke(record, refusal) => Step::Revoke(Revoking {
                budget: self.budget,
                record,
                refusal,
            }),
            Judgement::Refuse(refusal) => Step::Done(Ok(Settled::Refused(refusal))),
            Judgement::Unexpected => Step::Done(Err(HostError::RuleOutsideContract)),
        }
    }

    pub(crate) fn failed<W, R>(self, error: StorageError) -> Step<W, R> {
        match self.budget.after_failed_lookup_or_revocation(&error) {
            Some(budget) => Step::Find(Self {
                budget,
                token: self.token,
            }),
            None => Step::Done(Err(HostError::Storage {
                stage: Stage::Find,
                error,
            })),
        }
    }
}

impl<W> Writing<W> {
    pub(crate) fn applied<R>(self) -> Step<W, R> {
        Step::Done(Ok(Settled::Granted(self.record)))
    }

    pub(crate) fn lost<R>(self, lost: Lost) -> Step<W, R> {
        match self.budget.rounds.checked_sub(1) {
            Some(rounds) => Step::Find(Finding {
                budget: Budget {
                    rounds,
                    retries: self.budget.retries,
                },
                token: match lost {
                    Lost::Record => TokenMark::Unseen,
                    Lost::Token => TokenMark::Taken,
                },
            }),
            None => Step::Done(Err(HostError::Contention)),
        }
    }

    pub(crate) fn failed<R>(self, error: StorageError) -> Step<W, R> {
        match self.budget.after_failed_write(&error) {
            Some(budget) => Step::Write(Self {
                budget,
                record: self.record,
            }),
            None => Step::Done(Err(HostError::Storage {
                stage: Stage::Write,
                error,
            })),
        }
    }
}

impl<R> Revoking<R> {
    pub(crate) fn revoked<W>(self) -> Step<W, R> {
        Step::Done(Ok(Settled::Refused(self.refusal)))
    }

    pub(crate) fn not_recorded<W>(self) -> Step<W, R> {
        Step::Done(Err(HostError::RevocationNotRecorded))
    }

    pub(crate) fn failed<W>(self, error: StorageError) -> Step<W, R> {
        match self.budget.after_failed_lookup_or_revocation(&error) {
            Some(budget) => Step::Revoke(Self {
                budget,
                record: self.record,
                refusal: self.refusal,
            }),
            None => Step::Done(Err(HostError::Storage {
                stage: Stage::Revoke,
                error,
            })),
        }
    }
}

pub(crate) trait Port {
    type Write;
    type Revoke;

    fn judge(
        &mut self,
        token: TokenMark,
    ) -> Result<Judgement<Self::Write, Self::Revoke>, StorageError>;

    fn write(&mut self, record: &Self::Write) -> Result<Wrote, StorageError>;

    fn revoke(&mut self, record: &Self::Revoke) -> Result<Revocation, StorageError>;
}

pub(crate) fn drive<P: Port>(port: &mut P, budget: Budget) -> Result<Settled<P::Write>, HostError> {
    let mut step = Step::Find(Finding::start(budget));
    loop {
        step = match step {
            Step::Find(finding) => match port.judge(finding.token) {
                Ok(judgement) => finding.judged(judgement),
                Err(error) => finding.failed(error),
            },
            Step::Write(writing) => match port.write(&writing.record) {
                Ok(Wrote::Applied) => writing.applied(),
                Ok(Wrote::Lost(lost)) => writing.lost(lost),
                Err(error) => writing.failed(error),
            },
            Step::Revoke(revoking) => match port.revoke(&revoking.record) {
                Ok(Revocation::Revoked) => revoking.revoked(),
                Ok(Revocation::TokenNotRecorded) => revoking.not_recorded(),
                Err(error) => revoking.failed(error),
            },
            Step::Done(result) => return result,
        };
    }
}
