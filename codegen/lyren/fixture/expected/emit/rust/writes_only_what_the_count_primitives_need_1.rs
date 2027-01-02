// Generated from spec/ by codegen/lyren/main_rust.lyr. Do not edit.

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub struct Count(u64);

impl Count {
    #[must_use]
    pub fn new(value: u64) -> Self {
        Self(value)
    }

    #[must_use]
    pub fn get(&self) -> u64 {
        self.0
    }
}

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub struct Round(u64);

impl Round {
    #[must_use]
    pub fn new(value: u64) -> Self {
        Self(value)
    }

    #[must_use]
    pub fn get(&self) -> u64 {
        self.0
    }
}

pub trait Identifier: Eq {}

impl Identifier for Round {}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum NumberMatch {
    NumbersMatch,
    NumbersDiffer,
}

#[must_use]
pub fn match_number<Id: Identifier>(identifier1: &Id, identifier2: &Id) -> NumberMatch {
    if identifier1 == identifier2 {
        NumberMatch::NumbersMatch
    } else {
        NumberMatch::NumbersDiffer
    }
}

#[must_use]
pub fn one_fewer(previous: &Count) -> Count {
    Count(previous.0.saturating_sub(1))
}

#[must_use]
pub fn same(current_round1: &Round, current_round2: &Round) -> NumberMatch {
    match_number(current_round1, current_round2)
}
