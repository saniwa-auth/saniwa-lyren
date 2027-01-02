// Generated from spec/ by codegen/lyren/main_rust.lyr. Do not edit.

use std::collections::BTreeMap;

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct AuthorizationCode(String);

impl AuthorizationCode {
    pub fn new(value: String) -> Result<Self, EmptyIdentifier> {
        if value.is_empty() {
            Err(EmptyIdentifier)
        } else {
            Ok(Self(value))
        }
    }

    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl std::fmt::Debug for AuthorizationCode {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("AuthorizationCode(..)")
    }
}

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct ClientId(String);

impl ClientId {
    pub fn new(value: String) -> Result<Self, EmptyIdentifier> {
        if value.is_empty() {
            Err(EmptyIdentifier)
        } else {
            Ok(Self(value))
        }
    }

    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl std::fmt::Debug for ClientId {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("ClientId(..)")
    }
}

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct TokenId(String);

impl TokenId {
    pub fn new(value: String) -> Result<Self, EmptyIdentifier> {
        if value.is_empty() {
            Err(EmptyIdentifier)
        } else {
            Ok(Self(value))
        }
    }

    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl std::fmt::Debug for TokenId {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("TokenId(..)")
    }
}

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct UserId(String);

impl UserId {
    pub fn new(value: String) -> Result<Self, EmptyIdentifier> {
        if value.is_empty() {
            Err(EmptyIdentifier)
        } else {
            Ok(Self(value))
        }
    }

    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl std::fmt::Debug for UserId {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("UserId(..)")
    }
}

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

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct EmptyIdentifier;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct TimeOverflow;

pub trait Identifier: Eq {}

impl Identifier for AuthorizationCode {}
impl Identifier for ClientId {}
impl Identifier for TokenId {}
impl Identifier for UserId {}
impl Identifier for Round {}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Color {
    Red,
    Green,
    Blue,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Held {
    Vacant,
    Occupied(Slot),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Wrapped {
    Wrap(Color),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum OwnerMatch {
    SameOwner,
    DifferentOwner,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Timeliness {
    InTime,
    Expired,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Slot {
    pub owner: ClientId,
    pub issued: TokenId,
    pub expires_at: Time,
    pub color: Color,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Store {
    pub clock: Time,
    pub slots: BTreeMap<AuthorizationCode, Held>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum NumberMatch {
    NumbersMatch,
    NumbersDiffer,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Holder {
    NobodyHolds,
    HeldBy(UserId),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Archive {
    pub kept: Store,
    pub latest: Holder,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum RoomCheck {
    RoomLeft,
    NoRoom,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Tally {
    pub made: Count,
    pub round: Round,
}

fn next_time(previous: &Time) -> Result<Time, TimeOverflow> {
    previous.0.checked_add(1).map(Time).ok_or(TimeOverflow)
}

fn next_count(previous: &Count) -> Result<Count, TimeOverflow> {
    previous.0.checked_add(1).map(Count).ok_or(TimeOverflow)
}

fn next_round(previous: &Round) -> Result<Round, TimeOverflow> {
    previous.0.checked_add(1).map(Round).ok_or(TimeOverflow)
}

#[must_use]
pub fn store_slots_at(table: &BTreeMap<AuthorizationCode, Held>, key: &AuthorizationCode) -> Held {
    table.get(key).cloned().unwrap_or(Held::Vacant)
}

#[must_use]
pub fn match_owner(client1: &ClientId, client2: &ClientId) -> OwnerMatch {
    if client1 == client2 {
        OwnerMatch::SameOwner
    } else {
        OwnerMatch::DifferentOwner
    }
}

#[must_use]
pub fn timeliness_at(current_time: &Time, limit: &Time) -> Timeliness {
    if current_time < limit {
        Timeliness::InTime
    } else {
        Timeliness::Expired
    }
}

#[must_use]
pub fn put<Key: Clone + Ord, Value: Clone>(
    table: &BTreeMap<Key, Value>,
    key: &Key,
    value: &Value,
) -> BTreeMap<Key, Value> {
    let mut updated = table.clone();
    updated.insert(key.clone(), value.clone());
    updated
}

#[must_use]
pub fn paint(color: &Color) -> Color {
    match color {
        Color::Red => Color::Green,
        Color::Green => Color::Blue,
        Color::Blue => Color::Red,
    }
}

#[must_use]
pub fn unwrapped(wrapped: &Wrapped) -> Color {
    match wrapped {
        Wrapped::Wrap(color) => *color,
    }
}

#[must_use]
pub fn take_slot(held: &Held, color: &Color) -> Color {
    match held {
        Held::Vacant => *color,
        Held::Occupied(slot) => slot.color,
    }
}

#[must_use]
pub fn lookup(store: &Store, code: &AuthorizationCode) -> Held {
    store_slots_at(&store.slots, code)
}

pub fn occupy(store: &Store, code: &AuthorizationCode, slot: &Slot) -> Result<Store, TimeOverflow> {
    Ok(Store {
        clock: next_time(&store.clock)?,
        slots: put(&store.slots, code, &Held::Occupied(slot.clone())),
    })
}

#[must_use]
pub fn release(store: &Store, code: &AuthorizationCode) -> Store {
    Store { clock: store.clock, slots: put(&store.slots, code, &Held::Vacant) }
}

#[must_use]
pub fn expire(store: &Store, code: &AuthorizationCode) -> Color {
    let held = lookup(store, code);
    match &held {
        Held::Vacant => Color::Blue,
        Held::Occupied(slot) => {
            let timeliness = timeliness_at(&store.clock, &slot.expires_at);
            match timeliness {
                Timeliness::InTime => slot.color,
                Timeliness::Expired => Color::Red,
            }
        }
    }
}

#[must_use]
pub fn repaint(color: &Color) -> Color {
    let color2 = match color {
        Color::Red => Color::Green,
        Color::Green => Color::Green,
        Color::Blue => *color,
    };
    paint(&color2)
}

#[must_use]
pub fn rematch(color1: &Color, color2: &Color) -> Color {
    let color = match color1 {
        Color::Red => *color2,
        Color::Green => Color::Red,
        Color::Blue => Color::Green,
    };
    match color {
        Color::Red => Color::Blue,
        Color::Green => *color2,
        Color::Blue => Color::Red,
    }
}

#[must_use]
pub fn same_client(slot: &Slot, client: &ClientId) -> OwnerMatch {
    match_owner(&slot.owner, client)
}

#[must_use]
pub fn is_held(held: &Held) -> Color {
    match held {
        Held::Vacant => Color::Red,
        Held::Occupied(_) => Color::Green,
    }
}

pub fn occupy_twice(
    store: &Store,
    code: &AuthorizationCode,
    slot: &Slot,
) -> Result<Store, TimeOverflow> {
    occupy(&occupy(store, code, slot)?, code, slot)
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
pub fn holds(holder: &Holder, user: &UserId) -> NumberMatch {
    match holder {
        Holder::NobodyHolds => NumberMatch::NumbersDiffer,
        Holder::HeldBy(user2) => match_number(user2, user),
    }
}

#[must_use]
pub fn hold_for(user: &UserId) -> Holder {
    Holder::HeldBy(user.clone())
}

#[must_use]
pub fn initial() -> Store {
    Store { clock: Time(0), slots: BTreeMap::new() }
}

#[must_use]
pub fn first_color() -> Color {
    Color::Red
}

#[must_use]
pub fn second_color() -> Color {
    match Color::Green {
        Color::Red => Color::Blue,
        Color::Green => Color::Red,
        Color::Blue => Color::Green,
    }
}

#[must_use]
pub fn empty_archive() -> Archive {
    Archive { kept: Store { clock: Time(0), slots: BTreeMap::new() }, latest: Holder::NobodyHolds }
}

#[must_use]
pub fn room_under(current_count: &Count, limit: &Count) -> RoomCheck {
    if current_count < limit {
        RoomCheck::RoomLeft
    } else {
        RoomCheck::NoRoom
    }
}

#[must_use]
pub fn one_fewer(previous: &Count) -> Count {
    Count(previous.0.saturating_sub(1))
}

pub fn counted_once(tally: &Tally) -> Result<Tally, TimeOverflow> {
    Ok(Tally { made: next_count(&tally.made)?, round: tally.round })
}

pub fn cleared(tally: &Tally) -> Result<Tally, TimeOverflow> {
    Ok(Tally { made: Count(0), round: next_round(&tally.round)? })
}

#[must_use]
pub fn taken_back(tally: &Tally) -> Tally {
    Tally { made: one_fewer(&tally.made), round: tally.round }
}

#[must_use]
pub fn any_made(tally: &Tally) -> RoomCheck {
    room_under(&Count(0), &tally.made)
}

#[must_use]
pub fn room_for(tally: &Tally, current_count: &Count) -> RoomCheck {
    room_under(&tally.made, current_count)
}

#[must_use]
pub fn same_round(tally: &Tally, current_round: &Round) -> NumberMatch {
    match_number(&tally.round, current_round)
}

#[must_use]
pub fn first_tally() -> Tally {
    Tally { made: Count(0), round: Round(0) }
}
