use crate::admission::{Claims, Evidence};
use crate::domain::{ClientId, Grant, Refusal, Request, Time, TokenId};

pub use crate::driver::ClaimReceipt;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Row<R> {
    Unused(R),
    Used { record: R, by: TokenId },
}

impl<R> Row<R> {
    pub fn mark_used(self, by: TokenId) -> Result<Self, Refusal> {
        match self {
            Self::Unused(record) => Ok(Self::Used { record, by }),
            Self::Used { .. } => Err(Refusal::AlreadyUsed),
        }
    }
}

#[derive(Debug)]
pub enum Operation<R> {
    Read,
    Write(Row<R>),
    Claim,
    Rest,
}

#[derive(Debug)]
pub enum Response<R> {
    Saw(Row<R>),
    Wrote,
    Claimed(ClaimReceipt),
    Missed,
    Quiet,
}

#[derive(Debug)]
pub struct Granted {
    _receipt: ClaimReceipt,
}

impl Granted {
    pub fn redeem(receipt: ClaimReceipt) -> Self {
        Self { _receipt: receipt }
    }
}

#[derive(Debug)]
pub enum Answer<'a> {
    Pending,
    Granted(&'a Granted),
    Refused(Refusal),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct MissingColumn;

pub trait Record: Sized + Clone {
    fn client(&self) -> &ClientId;
    fn deadline(&self) -> Option<Time>;
    fn from_columns(client: ClientId, deadline: Option<Time>) -> Result<Self, MissingColumn>;
}

pub trait Storage {
    type Record: Record;
    const EXPIRY_EVIDENCE: Evidence;

    fn encode(grant: &Grant) -> Self::Record;
    fn decode(record: &Self::Record) -> Grant;
}

pub type RecordOf<S> = <S as Storage>::Record;

pub trait Plugin {
    type Storage: Storage;
    type State;

    fn claims(&self) -> Claims;
    fn begin(&self, request: Request) -> Self::State;
    fn next(&self, state: &Self::State) -> Operation<RecordOf<Self::Storage>>;
    fn resume(
        &self,
        state: Self::State,
        response: Response<RecordOf<Self::Storage>>,
    ) -> Self::State;
    fn answer(state: &Self::State) -> Answer<'_>;
}

// The loose contract exists only to show what is lost without receipts.
pub mod loose {
    use super::{Operation, RecordOf, Row, Storage};
    use crate::domain::{Refusal, Request};

    #[derive(Debug)]
    pub enum LooseResponse<R> {
        Saw(Row<R>),
        Wrote,
        Claimed,
        Missed,
        Quiet,
    }

    #[derive(Debug, Clone, Copy, PartialEq, Eq)]
    pub enum LooseAnswer {
        Pending,
        Granted,
        Refused(Refusal),
    }

    pub trait LoosePlugin {
        type Storage: Storage;
        type State;

        fn begin(&self, request: Request) -> Self::State;
        fn next(&self, state: &Self::State) -> Operation<RecordOf<Self::Storage>>;
        fn resume(
            &self,
            state: Self::State,
            response: LooseResponse<RecordOf<Self::Storage>>,
        ) -> Self::State;
        fn answer(state: &Self::State) -> LooseAnswer;
    }
}
