use saniwa_lyren_exchange::{AuthorizationCode, CodeState, ExchangeRecord, Grant, ReplayRecord};

/// A description of a failure. It must not contain stored values.
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Cause(String);

impl Cause {
    #[must_use]
    pub fn new(description: impl Into<String>) -> Self {
        Self(description.into())
    }
}

impl std::fmt::Display for Cause {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(&self.0)
    }
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum StorageError {
    /// The database aborted the operation without any effect; running it again is safe.
    Serialization,
    Failed(Cause),
    /// The connection was lost, so the result of a write is unknown. The next operation connects again.
    /// If that connection cannot be opened, the operation did not run and returns `Failed`.
    /// The host repeats `find` and `revoke`, but never a write.
    ConnectionLost,
}

#[must_use]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Issued {
    Saved,
    AlreadyRegistered,
}

#[must_use]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Exchanged {
    Exchanged,
    CodeNotUnused,
    TokenTaken,
}

#[must_use]
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Revocation {
    Revoked,
    TokenNotRecorded,
}

/// The storage of authorization codes and tokens. No operation overwrites a row unconditionally.
pub trait Storage {
    /// Saves the code and its grant only if the code is not registered.
    fn issue(&mut self, code: &AuthorizationCode, grant: &Grant) -> Result<Issued, StorageError>;

    fn find(&mut self, code: &AuthorizationCode) -> Result<CodeState, StorageError>;

    /// Uses an unused code and records the token in one transaction, or changes nothing.
    fn exchange(&mut self, record: &ExchangeRecord) -> Result<Exchanged, StorageError>;

    /// Revokes the token that the exchange of this code recorded.
    /// Revoking a revoked token again also returns `Revoked`.
    fn revoke(&mut self, record: &ReplayRecord) -> Result<Revocation, StorageError>;
}
