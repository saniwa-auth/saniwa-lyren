use std::marker::PhantomData;

use crate::admission::{Claims, Evidence};
use crate::contract::{
    Answer, ClaimReceipt, Granted, Operation, Plugin, RecordOf, Response, Row, Storage,
};
use crate::domain::{Refusal, Request};

#[derive(Debug)]
pub enum State {
    Reading(Request),
    Claiming,
    Granted(Granted),
    Refused(Refusal),
}

impl State {
    pub fn saw<S: Storage>(self, row: Row<RecordOf<S>>) -> Result<Self, Refusal> {
        match (self, row) {
            (Self::Reading(request), Row::Unused(record)) => S::decode(&record)
                .authorize(request.client(), request.now())
                .map(|()| Self::Claiming),
            (Self::Reading(_), Row::Used { .. }) => Err(Refusal::AlreadyUsed),
            _ => Err(Refusal::UnexpectedResponse),
        }
    }

    pub fn claimed(self, receipt: ClaimReceipt) -> Result<Self, Refusal> {
        match self {
            Self::Claiming => Ok(Self::Granted(Granted::redeem(receipt))),
            _ => Err(Refusal::UnexpectedResponse),
        }
    }
}

pub struct ConditionalUpdate<S>(PhantomData<S>);

impl<S> ConditionalUpdate<S> {
    pub const fn new() -> Self {
        Self(PhantomData)
    }
}

impl<S> Default for ConditionalUpdate<S> {
    fn default() -> Self {
        Self::new()
    }
}

impl<S: Storage> Plugin for ConditionalUpdate<S> {
    type Storage = S;
    type State = State;

    fn claims(&self) -> Claims {
        Claims {
            single_winner: Evidence::CheckedWithinBounds,
            honors_expiry: S::EXPIRY_EVIDENCE,
        }
    }

    fn begin(&self, request: Request) -> State {
        State::Reading(request)
    }

    fn next(&self, state: &State) -> Operation<RecordOf<S>> {
        match state {
            State::Reading(_) => Operation::Read,
            State::Claiming => Operation::Claim,
            State::Granted(_) | State::Refused(_) => Operation::Rest,
        }
    }

    fn resume(&self, state: State, response: Response<RecordOf<S>>) -> State {
        match (state, response) {
            (State::Granted(granted), _) => State::Granted(granted),
            (State::Refused(refusal), _) => State::Refused(refusal),
            (state, Response::Saw(row)) => state.saw::<S>(row).unwrap_or_else(State::Refused),
            (state, Response::Claimed(receipt)) => {
                state.claimed(receipt).unwrap_or_else(State::Refused)
            }
            (State::Claiming, Response::Missed) => State::Refused(Refusal::AlreadyUsed),
            (State::Reading(_), Response::Missed) => State::Refused(Refusal::UnknownCode),
            (_, Response::Wrote | Response::Quiet) => State::Refused(Refusal::UnexpectedResponse),
        }
    }

    fn answer(state: &State) -> Answer<'_> {
        match state {
            State::Reading(_) | State::Claiming => Answer::Pending,
            State::Granted(granted) => Answer::Granted(granted),
            State::Refused(refusal) => Answer::Refused(*refusal),
        }
    }
}
