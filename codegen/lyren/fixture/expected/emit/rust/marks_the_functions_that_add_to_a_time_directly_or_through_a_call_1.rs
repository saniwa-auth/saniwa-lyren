// Generated from spec/ by codegen/lyren/main_rust.lyr. Do not edit.

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub struct Time(u64);

impl Time {
    #[must_use]
    pub fn new(value: u64) -> Self {
        Self(value)
    }

    #[must_use]
    pub fn get(&self) -> u64 {
        self.0
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct TimeOverflow;

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Holder {
    pub at: Time,
    pub since: Time,
}

fn next_time(previous: &Time) -> Result<Time, TimeOverflow> {
    previous.0.checked_add(1).map(Time).ok_or(TimeOverflow)
}

pub fn tick(holder: &Holder) -> Result<Holder, TimeOverflow> {
    Ok(Holder { at: next_time(&holder.at)?, since: Time(0) })
}

pub fn relay(holder: &Holder) -> Result<Holder, TimeOverflow> {
    tick(holder)
}

pub fn twice(holder: &Holder) -> Result<Holder, TimeOverflow> {
    tick(&relay(holder)?)
}

#[must_use]
pub fn kept(holder: &Holder) -> Holder {
    Holder { at: holder.at, since: Time(0) }
}
