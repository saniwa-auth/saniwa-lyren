use saniwa_lyren_exchange::Grant;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct CorruptValue;

/// The conversion between a grant and its stored form, without any database call.
pub trait GrantCodec {
    type Stored;

    fn encode(grant: &Grant) -> Self::Stored;

    fn decode(stored: &Self::Stored) -> Result<Grant, CorruptValue>;
}
