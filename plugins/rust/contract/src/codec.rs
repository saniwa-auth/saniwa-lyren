use saniwa_lyren_exchange::Grant;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct CorruptValue;

/// The conversion between a grant and its stored form, without any database call.
pub trait GrantCodec {
    type Stored;

    fn encode(grant: &Grant) -> Self::Stored;

    fn decode(stored: &Self::Stored) -> Result<Grant, CorruptValue>;
}

/// A codec with a Kani harness. Only `verify_codec!` implements this trait.
pub trait CheckedCodec: GrantCodec {
    #[doc(hidden)]
    const HARNESS: &'static str;
}
