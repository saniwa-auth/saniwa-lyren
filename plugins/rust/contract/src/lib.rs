#![forbid(unsafe_code)]

#[cfg(all(feature = "development", not(debug_assertions)))]
compile_error!("the `development` feature of saniwa-lyren-plugin requires debug assertions");

mod codec;
pub mod conformance;
#[cfg(feature = "development")]
pub mod development;
mod flow;
mod host;
#[cfg(test)]
mod host_tests;
pub mod record;
pub mod scope;
mod storage;
#[cfg(kani)]
mod verification;
mod verified;

pub use codec::{CheckedCodec, CorruptValue, GrantCodec};
pub use flow::{HostError, Refusal, Stage};
pub use host::{Exchange, Issue, Provider};
pub use saniwa_lyren_exchange as rules;
pub use storage::{Cause, Exchanged, Issued, Revocation, Storage, StorageError};
pub use verified::{VerificationError, Verified};

#[cfg(kani)]
#[doc(hidden)]
pub use verification::codec_round_trips;

/// The crate's build script must call `record::build_script`.
/// The record applies only to builds in the workspace of the crate.
#[macro_export]
macro_rules! attested {
    ($storage:ty) => {
        pub fn verified(
            storage: $storage,
        ) -> ::core::result::Result<$crate::Verified<$storage>, $crate::VerificationError> {
            let (record, digest) = include!(concat!(env!("OUT_DIR"), "/saniwa_lyren_record.rs"));
            $crate::Verified::from_record(storage, env!("CARGO_PKG_NAME"), record, digest)
        }
    };
}

/// Checks a codec with Kani. A storage can use only a codec that this macro names:
///
/// ```
/// # use saniwa_lyren_plugin::CheckedCodec;
/// # macro_rules! codec { () => {
/// #     use saniwa_lyren_plugin::{CorruptValue, GrantCodec, rules::Grant};
/// #     pub struct Codec;
/// #     impl GrantCodec for Codec {
/// #         type Stored = Grant;
/// #         fn encode(grant: &Grant) -> Grant { grant.clone() }
/// #         fn decode(stored: &Grant) -> Result<Grant, CorruptValue> { Ok(stored.clone()) }
/// #     }
/// # } }
/// mod v1 {
///     codec!();
///     saniwa_lyren_plugin::verify_codec!(Codec);
/// }
/// mod v2 {
///     codec!();
/// }
/// fn storage_with<C: CheckedCodec>() {}
/// storage_with::<v1::Codec>();
/// ```
///
/// A codec with the same name in another module is not checked:
///
/// ```compile_fail,E0277
/// # use saniwa_lyren_plugin::CheckedCodec;
/// # macro_rules! codec { () => {
/// #     use saniwa_lyren_plugin::{CorruptValue, GrantCodec, rules::Grant};
/// #     pub struct Codec;
/// #     impl GrantCodec for Codec {
/// #         type Stored = Grant;
/// #         fn encode(grant: &Grant) -> Grant { grant.clone() }
/// #         fn decode(stored: &Grant) -> Result<Grant, CorruptValue> { Ok(stored.clone()) }
/// #     }
/// # } }
/// mod v1 {
///     codec!();
///     saniwa_lyren_plugin::verify_codec!(Codec);
/// }
/// mod v2 {
///     codec!();
/// }
/// fn storage_with<C: CheckedCodec>() {}
/// storage_with::<v2::Codec>();
/// ```
#[macro_export]
macro_rules! verify_codec {
    ($codec:ident) => {
        impl $crate::CheckedCodec for $codec {
            const HARNESS: &'static str = concat!(
                module_path!(),
                "::saniwa_lyren_kani::",
                stringify!($codec),
                "::codec_round_trip"
            );
        }

        #[cfg(kani)]
        mod saniwa_lyren_kani {
            // `HARNESS` names this module.
            #[allow(non_snake_case)]
            mod $codec {
                use super::super::*;

                #[kani::proof]
                #[kani::unwind(6)]
                fn codec_round_trip() {
                    $crate::codec_round_trips::<$codec>();
                }
            }
        }
    };
}
