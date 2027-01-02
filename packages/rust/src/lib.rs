#![forbid(unsafe_code)]
#![doc = include_str!("../README.md")]

// The names come from spec/, and only the agreement checks call some of the functions.
#[allow(dead_code, clippy::enum_variant_names)]
mod exchange;
mod rules_digest;

pub use exchange::{
    AccessGrant, AccessReply, AccessState, AuthorizationCode, ClientAuthentication, ClientId,
    ClientKind, CodeChallenge, CodeState, Command, Duration, EmptyIdentifier, Event,
    ExchangeRecord, Grant, GrantOutcome, Issuance, IssuedToken, NoncePresence, OauthVersion,
    Outcome, Presentation, RedirectMatch, ReplayRecord, Reply, SessionId, SessionStatus, Spent,
    State, TermsSlot, Time, TimeOverflow, TokenId, TokenSlot, TokenStatus, TokenTerms, Verdict,
    VerifierMatch, access_state_sessions_at, access_state_terms_at, apply, apply_grant,
    grant_access, initial, initial_access, judge_access, rule, state_codes_at, state_tokens_at,
};
pub use rules_digest::RULES_DIGEST;
