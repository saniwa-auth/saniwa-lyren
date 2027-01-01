use crate::contract::Plugin;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Evidence {
    Proved,
    CheckedWithinBounds,
    Tested,
    Assumed,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Property {
    SingleWinner,
    HonorsExpiry,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Claims {
    pub single_winner: Evidence,
    pub honors_expiry: Evidence,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Consent {
    VerifiedOnly,
    AcceptUnverified,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Rejection {
    pub unverified: Vec<(Property, Evidence)>,
}

#[derive(Debug)]
pub struct Admitted<P> {
    plugin: P,
}

impl<P: Plugin> Admitted<P> {
    pub fn plugin(&self) -> &P {
        &self.plugin
    }
}

pub fn admit<P: Plugin>(plugin: P, consent: Consent) -> Result<Admitted<P>, Rejection> {
    let claims = plugin.claims();
    let unverified: Vec<_> = [
        (Property::SingleWinner, claims.single_winner),
        (Property::HonorsExpiry, claims.honors_expiry),
    ]
    .into_iter()
    .filter(|(_, evidence)| match evidence {
        Evidence::Proved | Evidence::CheckedWithinBounds => false,
        Evidence::Tested | Evidence::Assumed => true,
    })
    .collect();

    if unverified.is_empty() || consent == Consent::AcceptUnverified {
        Ok(Admitted { plugin })
    } else {
        Err(Rejection { unverified })
    }
}
