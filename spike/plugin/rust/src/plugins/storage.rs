use crate::admission::Evidence;
use crate::contract::{MissingColumn, Record, Storage};
use crate::domain::{ClientId, Grant, Time};

pub const FAR_FUTURE: Time = Time::from_unix_seconds(i64::MAX);

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Columns {
    owner: ClientId,
    deadline: Time,
}

impl Columns {
    pub fn new(owner: ClientId, deadline: Time) -> Self {
        Self { owner, deadline }
    }
}

impl Record for Columns {
    fn client(&self) -> &ClientId {
        &self.owner
    }

    fn deadline(&self) -> Option<Time> {
        Some(self.deadline)
    }

    fn from_columns(client: ClientId, deadline: Option<Time>) -> Result<Self, MissingColumn> {
        deadline
            .map(|deadline| Self::new(client, deadline))
            .ok_or(MissingColumn)
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct OwnerOnly {
    owner: ClientId,
}

impl OwnerOnly {
    pub fn new(owner: ClientId) -> Self {
        Self { owner }
    }
}

impl Record for OwnerOnly {
    fn client(&self) -> &ClientId {
        &self.owner
    }

    fn deadline(&self) -> Option<Time> {
        None
    }

    fn from_columns(client: ClientId, _: Option<Time>) -> Result<Self, MissingColumn> {
        Ok(Self::new(client))
    }
}

pub struct KeepsExpiry;

impl Storage for KeepsExpiry {
    type Record = Columns;
    const EXPIRY_EVIDENCE: Evidence = Evidence::CheckedWithinBounds;

    fn encode(grant: &Grant) -> Columns {
        Columns::new(grant.client().clone(), grant.expires_at())
    }

    fn decode(record: &Columns) -> Grant {
        Grant::new(record.owner.clone(), record.deadline)
    }
}

pub struct DropsExpiry;

impl Storage for DropsExpiry {
    type Record = OwnerOnly;
    const EXPIRY_EVIDENCE: Evidence = Evidence::Assumed;

    fn encode(grant: &Grant) -> OwnerOnly {
        OwnerOnly::new(grant.client().clone())
    }

    fn decode(record: &OwnerOnly) -> Grant {
        Grant::new(record.owner.clone(), FAR_FUTURE)
    }
}

pub struct ConstantExpiry;

impl Storage for ConstantExpiry {
    type Record = Columns;
    const EXPIRY_EVIDENCE: Evidence = Evidence::Assumed;

    fn encode(grant: &Grant) -> Columns {
        Columns::new(grant.client().clone(), FAR_FUTURE)
    }

    fn decode(record: &Columns) -> Grant {
        Grant::new(record.owner.clone(), record.deadline)
    }
}
