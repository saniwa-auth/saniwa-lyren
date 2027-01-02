use std::any::type_name;

use crate::conformance::Inspect;
use crate::record::{self, Digest};

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum VerificationError {
    NoRecord,
    UnreadableRecord,
    OtherPlugin,
    StaleRecord,
    OtherType,
    MissingItem(&'static str),
}

impl std::fmt::Display for VerificationError {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::NoRecord => formatter.write_str("there is no verification record"),
            Self::UnreadableRecord => formatter.write_str("the verification record is unreadable"),
            Self::OtherPlugin => {
                formatter.write_str("the verification record belongs to another plugin")
            }
            Self::StaleRecord => formatter.write_str(
                "the verification record is stale: the inputs changed since it was written",
            ),
            Self::OtherType => formatter.write_str(
                "the verification record was written for another storage or codec type",
            ),
            Self::MissingItem(item) => {
                write!(
                    formatter,
                    "the verification record does not contain a pass of {item}"
                )
            }
        }
    }
}

impl std::error::Error for VerificationError {}

/// A record applies only to builds in the workspace of the plugin. A build from another workspace
/// can resolve other dependency versions than the verified lock file, and the check does not see them.
pub struct Verified<S> {
    storage: S,
}

impl<S> Verified<S> {
    #[doc(hidden)]
    pub fn from_record(
        storage: S,
        plugin: &str,
        record: Option<&str>,
        digest: &str,
    ) -> Result<Self, VerificationError>
    where
        S: Inspect,
    {
        record::check(
            record,
            plugin,
            &Digest::new(digest),
            type_name::<S>(),
            type_name::<S::Codec>(),
        )
        .map(|()| Self { storage })
    }

    pub(crate) fn into_storage(self) -> S {
        self.storage
    }
}
