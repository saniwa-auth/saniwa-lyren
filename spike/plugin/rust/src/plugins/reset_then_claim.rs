use std::marker::PhantomData;

use crate::admission::{Claims, Evidence};
use crate::contract::{Answer, Granted, Operation, Plugin, RecordOf, Response, Row, Storage};
use crate::domain::{Refusal, Request};

#[derive(Debug)]
pub enum State<R> {
    Reading(Request),
    Resetting(R),
    Claiming,
    Granted(Granted),
    Refused(Refusal),
}

// A deliberately wrong plugin that satisfies the receipt types and still breaks single use.
pub struct ResetThenClaim<S>(PhantomData<S>);

impl<S> ResetThenClaim<S> {
    pub const fn new() -> Self {
        Self(PhantomData)
    }
}

impl<S> Default for ResetThenClaim<S> {
    fn default() -> Self {
        Self::new()
    }
}

impl<S: Storage> Plugin for ResetThenClaim<S> {
    type Storage = S;
    type State = State<RecordOf<S>>;

    fn claims(&self) -> Claims {
        Claims {
            single_winner: Evidence::Assumed,
            honors_expiry: S::EXPIRY_EVIDENCE,
        }
    }

    fn begin(&self, request: Request) -> Self::State {
        State::Reading(request)
    }

    fn next(&self, state: &Self::State) -> Operation<RecordOf<S>> {
        match state {
            State::Reading(_) => Operation::Read,
            State::Resetting(record) => Operation::Write(Row::Unused(record.clone())),
            State::Claiming => Operation::Claim,
            State::Granted(_) | State::Refused(_) => Operation::Rest,
        }
    }

    fn resume(&self, state: Self::State, response: Response<RecordOf<S>>) -> Self::State {
        match (state, response) {
            (State::Granted(granted), _) => State::Granted(granted),
            (State::Refused(refusal), _) => State::Refused(refusal),
            (
                State::Reading(request),
                Response::Saw(Row::Unused(record) | Row::Used { record, .. }),
            ) => S::decode(&record)
                .authorize(request.client(), request.now())
                .map_or_else(State::Refused, |()| State::Resetting(record)),
            (State::Resetting(_), Response::Wrote) => State::Claiming,
            (State::Claiming, Response::Claimed(receipt)) => {
                State::Granted(Granted::redeem(receipt))
            }
            _ => State::Refused(Refusal::UnexpectedResponse),
        }
    }

    fn answer(state: &Self::State) -> Answer<'_> {
        match state {
            State::Reading(_) | State::Resetting(_) | State::Claiming => Answer::Pending,
            State::Granted(granted) => Answer::Granted(granted),
            State::Refused(refusal) => Answer::Refused(*refusal),
        }
    }
}
