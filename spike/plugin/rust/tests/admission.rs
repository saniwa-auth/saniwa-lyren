use saniwa_plugin_spike::admission::{Consent, Evidence, Property, Rejection, admit};
use saniwa_plugin_spike::contract::{Record, Storage};
use saniwa_plugin_spike::domain::Grant;
use saniwa_plugin_spike::plugins::conditional_update::ConditionalUpdate;
use saniwa_plugin_spike::plugins::reset_then_claim::ResetThenClaim;
use saniwa_plugin_spike::plugins::storage::{DropsExpiry, FAR_FUTURE, KeepsExpiry, OwnerOnly};

struct Boastful;

impl Storage for Boastful {
    type Record = OwnerOnly;
    const EXPIRY_EVIDENCE: Evidence = Evidence::Proved;

    fn encode(grant: &Grant) -> OwnerOnly {
        OwnerOnly::new(grant.client().clone())
    }

    fn decode(record: &OwnerOnly) -> Grant {
        Grant::new(record.client().clone(), FAR_FUTURE)
    }
}

#[test]
fn checked_plugin_connects_without_consent() {
    assert!(
        admit(
            ConditionalUpdate::<KeepsExpiry>::new(),
            Consent::VerifiedOnly
        )
        .is_ok()
    );
}

#[test]
fn unverified_expiry_is_rejected_with_the_reason() {
    let rejection = admit(
        ConditionalUpdate::<DropsExpiry>::new(),
        Consent::VerifiedOnly,
    )
    .map(|_| ())
    .unwrap_err();
    assert_eq!(
        rejection,
        Rejection {
            unverified: vec![(Property::HonorsExpiry, Evidence::Assumed)]
        }
    );
}

#[test]
fn unverified_plugin_connects_only_with_consent() {
    assert!(admit(ResetThenClaim::<KeepsExpiry>::new(), Consent::VerifiedOnly).is_err());
    assert!(
        admit(
            ResetThenClaim::<KeepsExpiry>::new(),
            Consent::AcceptUnverified
        )
        .is_ok()
    );
}

#[test]
fn a_false_declaration_is_accepted() {
    assert!(admit(ConditionalUpdate::<Boastful>::new(), Consent::VerifiedOnly).is_ok());
}
