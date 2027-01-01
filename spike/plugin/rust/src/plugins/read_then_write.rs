use std::marker::PhantomData;

use crate::contract::loose::{LooseAnswer, LoosePlugin, LooseResponse};
use crate::contract::{Operation, RecordOf, Row, Storage};
use crate::domain::{Refusal, Request};

#[derive(Debug)]
pub enum State<R> {
    Reading(Request),
    Writing(Row<R>),
    Granted,
    Refused(Refusal),
}

pub struct ReadThenWrite<S>(PhantomData<S>);

impl<S> ReadThenWrite<S> {
    pub const fn new() -> Self {
        Self(PhantomData)
    }
}

impl<S> Default for ReadThenWrite<S> {
    fn default() -> Self {
        Self::new()
    }
}

impl<S: Storage> LoosePlugin for ReadThenWrite<S> {
    type Storage = S;
    type State = State<RecordOf<S>>;

    fn begin(&self, request: Request) -> Self::State {
        State::Reading(request)
    }

    fn next(&self, state: &Self::State) -> Operation<RecordOf<S>> {
        match state {
            State::Reading(_) => Operation::Read,
            State::Writing(row) => Operation::Write(row.clone()),
            State::Granted | State::Refused(_) => Operation::Rest,
        }
    }

    fn resume(&self, state: Self::State, response: LooseResponse<RecordOf<S>>) -> Self::State {
        match (state, response) {
            (State::Granted, _) => State::Granted,
            (State::Refused(refusal), _) => State::Refused(refusal),
            (State::Reading(request), LooseResponse::Saw(Row::Unused(record))) => {
                S::decode(&record)
                    .authorize(request.client(), request.now())
                    .and_then(|()| Row::Unused(record).mark_used(request.token().clone()))
                    .map_or_else(State::Refused, State::Writing)
            }
            (State::Reading(_), LooseResponse::Saw(Row::Used { .. })) => {
                State::Refused(Refusal::AlreadyUsed)
            }
            (State::Writing(_), LooseResponse::Wrote) => State::Granted,
            _ => State::Refused(Refusal::UnexpectedResponse),
        }
    }

    fn answer(state: &Self::State) -> LooseAnswer {
        match state {
            State::Reading(_) | State::Writing(_) => LooseAnswer::Pending,
            State::Granted => LooseAnswer::Granted,
            State::Refused(refusal) => LooseAnswer::Refused(*refusal),
        }
    }
}
