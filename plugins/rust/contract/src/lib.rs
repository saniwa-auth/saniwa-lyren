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
mod storage;
#[cfg(kani)]
mod verification;
mod verified;

pub use codec::{CorruptValue, GrantCodec};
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

#[macro_export]
macro_rules! verify_codec {
    ($codec:ident) => {
        #[cfg(kani)]
        mod saniwa_lyren_kani {
            // The record identifies the checked codec by this module name in the harness path.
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
