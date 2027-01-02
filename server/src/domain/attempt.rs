use std::time::Duration;

use crate::domain::schema::SchemaError;

const MAX_ATTEMPTS: u32 = 5;
const FIRST_DELAY_BOUND: Duration = Duration::from_millis(10);
const LARGEST_DELAY_BOUND: Duration = Duration::from_millis(200);

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct UnixSeconds(i64);

impl UnixSeconds {
    pub fn new(seconds: i64) -> Self {
        Self(seconds)
    }

    pub fn get(self) -> i64 {
        self.0
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SqlState(String);

impl SqlState {
    pub fn new(code: &str) -> Self {
        Self(code.to_owned())
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }

    fn is_conflict(&self) -> bool {
        matches!(self.0.as_str(), "40001" | "40P01")
    }

    fn is_unique_violation(&self) -> bool {
        self.0 == "23505"
    }

    fn is_integrity_violation(&self) -> bool {
        self.0.starts_with("23")
    }

    fn is_missing_table(&self) -> bool {
        self.0 == "42P01"
    }

    // Connection exceptions, operator intervention and transaction timeouts stop work from outside.
    fn is_interruption(&self) -> bool {
        self.0.starts_with("08")
            || self.0.starts_with("57")
            || matches!(self.0.as_str(), "25P03" | "25P04")
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ConstraintName(String);

impl ConstraintName {
    pub fn new(name: &str) -> Self {
        Self(name.to_owned())
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Stage {
    Connect,
    BeforeCommit,
    Commit,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Cause {
    Server { state: SqlState, constraint: Option<ConstraintName> },
    ConnectionLost,
    TimedOut,
    Rejected,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Failure {
    Database { stage: Stage, cause: Cause },
    Schema(SchemaError),
    UnreadableRow,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ConnectionFate {
    Reusable,
    Discarded,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Repetition {
    AfterConflict,
    AfterReconnect,
}

#[derive(Clone, Copy, Debug)]
pub struct Declared<'a> {
    pub repetition: Repetition,
    pub retried_constraints: &'a [ConstraintName],
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum TransactionError {
    Unavailable,
    OutcomeUnknown,
    AttemptsExhausted,
    Failed(Option<SqlState>),
    UnreadableRow,
    Schema(SchemaError),
}

enum Ending {
    Conflict,
    Unavailable,
    Unknown,
    Final(TransactionError),
}

impl Failure {
    pub fn while_reading_schema(cause: Cause) -> Self {
        match cause {
            Cause::Server { state, .. } if state.is_missing_table() => {
                Self::Schema(SchemaError::NoTable)
            }
            cause => Self::Database { stage: Stage::BeforeCommit, cause },
        }
    }

    pub fn connection(&self) -> ConnectionFate {
        match self {
            Self::Database { cause: Cause::ConnectionLost | Cause::TimedOut, .. } => {
                ConnectionFate::Discarded
            }
            Self::Database { cause: Cause::Server { state, .. }, .. }
                if state.is_interruption() =>
            {
                ConnectionFate::Discarded
            }
            _ => ConnectionFate::Reusable,
        }
    }

    fn ending(self, retried: &[ConstraintName]) -> Ending {
        let (stage, cause) = match self {
            Self::Schema(error) => return Ending::Final(TransactionError::Schema(error)),
            Self::UnreadableRow => return Ending::Final(TransactionError::UnreadableRow),
            Self::Database { stage: Stage::Connect, .. } => return Ending::Unavailable,
            Self::Database { stage, cause } => (stage, cause),
        };
        match cause {
            Cause::Server { state, .. } if state.is_conflict() => Ending::Conflict,
            Cause::Server { state, constraint: Some(constraint) }
                if state.is_unique_violation() && retried.contains(&constraint) =>
            {
                Ending::Conflict
            }
            Cause::Server { state, .. } if stage == Stage::Commit => {
                if state.is_integrity_violation() {
                    Ending::Final(TransactionError::Failed(Some(state)))
                } else {
                    Ending::Unknown
                }
            }
            _ if stage == Stage::Commit => Ending::Unknown,
            Cause::Server { state, .. } if state.is_interruption() => Ending::Unavailable,
            Cause::Server { state, .. } => Ending::Final(TransactionError::Failed(Some(state))),
            Cause::ConnectionLost | Cause::TimedOut => Ending::Unavailable,
            Cause::Rejected => Ending::Final(TransactionError::Failed(None)),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum EarlierCommit {
    DidNotHappen,
    MayHaveHappened,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Attempts {
    ended: u32,
    commit: EarlierCommit,
}

#[derive(Debug, PartialEq, Eq)]
pub enum Decision {
    Retry { next: Attempts, delay: DelayBound },
    Stop(TransactionError),
}

impl Attempts {
    pub fn first() -> Self {
        Self { ended: 0, commit: EarlierCommit::DidNotHappen }
    }

    pub fn after(self, failure: Failure, declared: Declared<'_>) -> Decision {
        let ending = failure.ending(declared.retried_constraints);
        let commit = match ending {
            Ending::Unknown => EarlierCommit::MayHaveHappened,
            _ => self.commit,
        };
        let repeatable = match ending {
            Ending::Conflict => true,
            Ending::Unavailable | Ending::Unknown => {
                declared.repetition == Repetition::AfterReconnect
            }
            Ending::Final(_) => false,
        };
        let ended = self.ended + 1;
        if repeatable && ended < MAX_ATTEMPTS {
            let next = Self { ended, commit };
            return Decision::Retry { next, delay: DelayBound::after(self) };
        }
        Decision::Stop(match ending {
            _ if commit == EarlierCommit::MayHaveHappened => TransactionError::OutcomeUnknown,
            Ending::Final(error) => error,
            Ending::Unavailable if !repeatable => TransactionError::Unavailable,
            Ending::Unavailable | Ending::Conflict => TransactionError::AttemptsExhausted,
            Ending::Unknown => TransactionError::OutcomeUnknown,
        })
    }
}

#[derive(Clone, Copy, Debug)]
pub struct RandomBits(u64);

impl RandomBits {
    pub fn new(bits: u64) -> Self {
        Self(bits)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct DelayBound(Duration);

impl DelayBound {
    fn after(attempts: Attempts) -> Self {
        let doubled = FIRST_DELAY_BOUND.saturating_mul(1 << attempts.ended.min(16));
        Self(doubled.min(LARGEST_DELAY_BOUND))
    }

    pub fn longest(self) -> Duration {
        self.0
    }

    pub fn within(self, bits: RandomBits) -> Duration {
        let choices = u64::try_from(self.0.as_nanos()).unwrap_or(u64::MAX).saturating_add(1);
        Duration::from_nanos(bits.0 % choices)
    }
}

#[cfg(test)]
mod tests {
    use std::time::Duration;

    use super::{
        Attempts, Cause, ConnectionFate, ConstraintName, Decision, Declared, DelayBound,
        EarlierCommit, Failure, RandomBits, Repetition, SqlState, Stage, TransactionError,
    };
    use crate::domain::schema::SchemaError;

    const STAGES: [Stage; 2] = [Stage::BeforeCommit, Stage::Commit];

    fn server(state: &str, constraint: Option<&str>) -> Cause {
        let constraint = constraint.map(ConstraintName::new);
        Cause::Server { state: SqlState::new(state), constraint }
    }

    fn at(stage: Stage, cause: Cause) -> Failure {
        Failure::Database { stage, cause }
    }

    fn failed(state: &str) -> TransactionError {
        TransactionError::Failed(Some(SqlState::new(state)))
    }

    fn first(failure: Failure, repetition: Repetition) -> Option<TransactionError> {
        let retried = [ConstraintName::new("entry_key")];
        let declared = Declared { repetition, retried_constraints: &retried };
        match Attempts::first().after(failure, declared) {
            Decision::Retry { .. } => None,
            Decision::Stop(error) => Some(error),
        }
    }

    fn run(failures: &[Failure], repetition: Repetition) -> (usize, Option<TransactionError>) {
        let declared = Declared { repetition, retried_constraints: &[] };
        let mut attempts = Attempts::first();
        for (index, failure) in failures.iter().enumerate() {
            match attempts.after(failure.clone(), declared) {
                Decision::Retry { next, .. } => attempts = next,
                Decision::Stop(error) => return (index + 1, Some(error)),
            }
        }
        (failures.len(), None)
    }

    #[test]
    fn retries_a_conflict_at_either_stage() {
        for stage in STAGES {
            for state in ["40001", "40P01"] {
                let failure = at(stage, server(state, None));
                assert_eq!(first(failure, Repetition::AfterConflict), None, "{stage:?} {state}");
            }
        }
    }

    #[test]
    fn retries_a_unique_violation_of_a_declared_constraint_only() {
        for stage in STAGES {
            let declared = at(stage, server("23505", Some("entry_key")));
            assert_eq!(first(declared, Repetition::AfterConflict), None);
            for constraint in [Some("other_key"), None] {
                let failure = at(stage, server("23505", constraint));
                assert_eq!(first(failure, Repetition::AfterReconnect), Some(failed("23505")));
            }
        }
        let other_state = at(Stage::BeforeCommit, server("23503", Some("entry_key")));
        assert_eq!(first(other_state, Repetition::AfterConflict), Some(failed("23503")));
    }

    #[test]
    fn does_not_know_the_outcome_of_a_commit_that_was_not_answered() {
        for cause in [
            Cause::ConnectionLost,
            Cause::TimedOut,
            Cause::Rejected,
            server("57P01", None),
            server("53100", None),
            server("XX000", None),
        ] {
            let failure = at(Stage::Commit, cause);
            assert_eq!(
                first(failure.clone(), Repetition::AfterConflict),
                Some(TransactionError::OutcomeUnknown),
                "{failure:?}"
            );
            assert_eq!(first(failure, Repetition::AfterReconnect), None);
        }
        let refused = at(Stage::Commit, server("23503", None));
        assert_eq!(first(refused, Repetition::AfterReconnect), Some(failed("23503")));
    }

    #[test]
    fn is_unavailable_when_cut_off_before_the_commit() {
        for failure in [
            at(Stage::Connect, Cause::ConnectionLost),
            at(Stage::Connect, Cause::TimedOut),
            at(Stage::Connect, server("28P01", None)),
            at(Stage::BeforeCommit, Cause::ConnectionLost),
            at(Stage::BeforeCommit, Cause::TimedOut),
            at(Stage::BeforeCommit, server("57P01", None)),
            at(Stage::BeforeCommit, server("57014", None)),
            at(Stage::BeforeCommit, server("08006", None)),
            at(Stage::BeforeCommit, server("25P03", None)),
        ] {
            assert_eq!(
                first(failure.clone(), Repetition::AfterConflict),
                Some(TransactionError::Unavailable),
                "{failure:?}"
            );
            assert_eq!(first(failure, Repetition::AfterReconnect), None);
        }
    }

    #[test]
    fn stops_at_once_on_what_a_retry_cannot_change() {
        let schema = SchemaError::NoRow;
        for (failure, expected) in [
            (at(Stage::BeforeCommit, server("22012", None)), failed("22012")),
            (at(Stage::BeforeCommit, Cause::Rejected), TransactionError::Failed(None)),
            (Failure::UnreadableRow, TransactionError::UnreadableRow),
            (Failure::Schema(schema), TransactionError::Schema(schema)),
        ] {
            assert_eq!(first(failure, Repetition::AfterReconnect), Some(expected));
        }
    }

    #[test]
    fn reads_a_missing_table_as_a_schema_error() {
        assert_eq!(
            Failure::while_reading_schema(server("42P01", None)),
            Failure::Schema(SchemaError::NoTable)
        );
        assert_eq!(
            Failure::while_reading_schema(Cause::TimedOut),
            at(Stage::BeforeCommit, Cause::TimedOut)
        );
    }

    #[test]
    fn makes_five_attempts_at_most() {
        let conflicts = vec![at(Stage::Commit, server("40001", None)); 9];
        assert_eq!(
            run(&conflicts, Repetition::AfterConflict),
            (5, Some(TransactionError::AttemptsExhausted))
        );
        let lost = vec![at(Stage::BeforeCommit, Cause::ConnectionLost); 9];
        assert_eq!(
            run(&lost, Repetition::AfterReconnect),
            (5, Some(TransactionError::AttemptsExhausted))
        );
    }

    #[test]
    fn stays_unknown_after_an_unknown_outcome() {
        let unknown = at(Stage::Commit, Cause::ConnectionLost);
        let later = [
            vec![at(Stage::Commit, server("40001", None)); 4],
            vec![at(Stage::Connect, Cause::TimedOut); 4],
            vec![at(Stage::BeforeCommit, server("22012", None))],
            vec![Failure::UnreadableRow],
        ];
        for rest in later {
            let mut failures = vec![unknown.clone()];
            failures.extend(rest);
            let (_, error) = run(&failures, Repetition::AfterReconnect);
            assert_eq!(error, Some(TransactionError::OutcomeUnknown), "{failures:?}");
        }
    }

    #[test]
    fn doubles_the_bound_of_the_delay_up_to_the_largest() {
        let bound = |ended| {
            let attempts = Attempts { ended, commit: EarlierCommit::DidNotHappen };
            DelayBound::after(attempts).longest().as_millis()
        };
        assert_eq!([0, 1, 2, 3, 4, 5, 40].map(bound), [10, 20, 40, 80, 160, 200, 200]);
    }

    #[test]
    fn picks_a_delay_within_the_bound() {
        let bound = DelayBound::after(Attempts::first());
        assert_eq!(bound.within(RandomBits::new(0)), Duration::ZERO);
        assert_eq!(bound.within(RandomBits::new(10_000_000)), bound.longest());
        for bits in [1, 12_345_678_901, u64::MAX] {
            assert!(bound.within(RandomBits::new(bits)) <= bound.longest(), "{bits}");
        }
    }

    #[test]
    fn discards_a_connection_that_was_cut_off_or_timed_out() {
        for (cause, expected) in [
            (Cause::ConnectionLost, ConnectionFate::Discarded),
            (Cause::TimedOut, ConnectionFate::Discarded),
            (server("57014", None), ConnectionFate::Discarded),
            (server("40001", None), ConnectionFate::Reusable),
            (Cause::Rejected, ConnectionFate::Reusable),
        ] {
            assert_eq!(at(Stage::BeforeCommit, cause).connection(), expected);
        }
        assert_eq!(Failure::UnreadableRow.connection(), ConnectionFate::Reusable);
    }
}
