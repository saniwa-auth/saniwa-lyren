#![forbid(unsafe_code)]
#![doc = include_str!("../README.md")]

// The names come from spec/, and only the agreement checks call some of the functions.
#[allow(dead_code, clippy::enum_variant_names)]
mod exchange;
mod rules_digest;

pub use exchange::{
    AuthorizationCode, ClientAuthentication, ClientId, ClientKind, CodeChallenge, CodeState,
    Command, EmptyIdentifier, Event, ExchangeRecord, Grant, Issuance, IssuedToken, NoncePresence,
    OauthVersion, Outcome, Presentation, RedirectMatch, ReplayRecord, Reply, Spent, State, Time,
    TimeOverflow, TokenId, TokenSlot, TokenStatus, Verdict, VerifierMatch, apply, initial, rule,
    state_codes_at, state_tokens_at,
};
pub use rules_digest::RULES_DIGEST;
