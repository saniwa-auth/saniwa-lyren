use saniwa_lyren_exchange::{Issuance, Presentation, Time};

use crate::flow::HostError;
use crate::host::{Exchange, Issue, exchange, issue};
use crate::storage::Storage;

/// A separate type from `Provider`, so that production code cannot accept it by mistake.
pub struct UnverifiedProvider<S> {
    storage: S,
}

#[must_use]
pub fn connect_unverified<S: Storage>(storage: S) -> UnverifiedProvider<S> {
    UnverifiedProvider { storage }
}

impl<S: Storage> UnverifiedProvider<S> {
    pub fn issue(&mut self, now: Time, issuance: &Issuance) -> Result<Issue, HostError> {
        issue(&mut self.storage, now, issuance)
    }

    pub fn exchange(
        &mut self,
        now: Time,
        presentation: &Presentation,
    ) -> Result<Exchange, HostError> {
        exchange(&mut self.storage, now, presentation)
    }
}
