use saniwa_lyren_exchange::{
    AccessGrant, ClientAuthentication, ClientId, Duration, Event, GrantOutcome, IdentityClaims,
    IdentityRequest, Outcome, Presentation, RedirectMatch, Reply, Time, TokenResponse,
    VerifierMatch, access_view, grant_access, initial_access, respond,
};

use crate::domain::attempt::{TransactionError, UnixSeconds};
use crate::domain::record::{
    CodeDigest, CodeRows, RedirectUri, Recorded, S256Challenge, SessionDigest, TokenDigest,
    TokenRow, UnreadableRows, time_of,
};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TokenLifetime {
    pub lifetime: Duration,
    pub longest: Duration,
}

pub struct ExchangeInput {
    pub code: CodeDigest,
    pub token: TokenDigest,
    pub client: ClientId,
    pub authentication: ClientAuthentication,
    pub redirect_uri: Option<RedirectUri>,
    pub challenge: Option<S256Challenge>,
    pub id_token: TokenLifetime,
    pub access_token: TokenLifetime,
}

pub fn redirect_match(presented: Option<&RedirectUri>, recorded: &RedirectUri) -> RedirectMatch {
    match presented {
        None => RedirectMatch::NoRedirectUri,
        Some(presented) if presented == recorded => RedirectMatch::SameRedirectUri,
        Some(_) => RedirectMatch::DifferentRedirectUri,
    }
}

pub fn verifier_match(
    presented: Option<&S256Challenge>,
    recorded: Option<&S256Challenge>,
) -> VerifierMatch {
    match presented {
        None => VerifierMatch::NoVerifier,
        Some(presented) if recorded == Some(presented) => VerifierMatch::VerifierMatches,
        // The rules read both answers alike for a code without a challenge.
        Some(_) => VerifierMatch::VerifierDiffers,
    }
}

pub struct NewToken {
    pub token: TokenDigest,
    pub code: CodeDigest,
    pub client: ClientId,
    pub session: SessionDigest,
    pub expires_at: UnixSeconds,
}

pub struct Issue {
    pub claims: IdentityClaims,
    pub token: NewToken,
}

pub enum ExchangeDecision {
    Issue(Box<Issue>),
    Revoke { token: TokenDigest, reply: Reply },
    Refuse(Reply),
    Misconfigured,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ExchangeOutcome {
    Issued(IdentityClaims),
    Refused(Reply),
    Misconfigured,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Revocation {
    Revoked,
    NotReplayed,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FollowUp {
    RevokeReplayed,
    Nothing,
}

// The failed exchange may have been a replay, whose refusal needs a committed revocation.
pub fn follow_up(error: &TransactionError) -> FollowUp {
    match error {
        TransactionError::Unavailable
        | TransactionError::OutcomeUnknown
        | TransactionError::AttemptsExhausted => FollowUp::RevokeReplayed,
        TransactionError::Failed(_)
        | TransactionError::UnreadableRow
        | TransactionError::Schema(_) => FollowUp::Nothing,
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum RevocationResult {
    NotAttempted,
    Completed(Revocation),
    Failed(TransactionError),
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ExchangeFailure {
    pub error: TransactionError,
    pub revocation: RevocationResult,
}

impl ExchangeFailure {
    pub fn without_revocation(error: TransactionError) -> Self {
        Self { error, revocation: RevocationResult::NotAttempted }
    }

    pub fn after_revocation(
        error: TransactionError,
        revoked: Result<Revocation, TransactionError>,
    ) -> Self {
        let revocation = match revoked {
            Ok(revocation) => RevocationResult::Completed(revocation),
            Err(error) => RevocationResult::Failed(error),
        };
        Self { error, revocation }
    }
}

pub fn decide_exchange(
    input: &ExchangeInput,
    rows: Option<&CodeRows>,
    taken: Option<&TokenRow>,
    now: UnixSeconds,
) -> Result<ExchangeDecision, UnreadableRows> {
    let now = time_of(now)?;
    let recorded = Recorded::new(now, &input.code, rows, taken)?;
    let linked = rows.map(|rows| rows.linked(&input.code)).transpose()?;
    let token = input.token.id();
    let request = IdentityRequest {
        presentation: Presentation {
            code: input.code.id(),
            client: input.client.clone(),
            token: token.clone(),
            authentication: input.authentication,
            redirect: rows.map_or(RedirectMatch::NoRedirectUri, |rows| {
                redirect_match(input.redirect_uri.as_ref(), &rows.code.redirect_uri)
            }),
            verifier: rows.map_or(VerifierMatch::NoVerifier, |rows| {
                verifier_match(input.challenge.as_ref(), rows.code.challenge.as_ref())
            }),
        },
        // An overflow is passed as an empty lifetime, so that the rules still report a replay.
        expires_at: after(now, input.id_token.lifetime).unwrap_or(now),
        longest: input.id_token.longest,
    };
    let Ok(response) = respond(&recorded.identity, &recorded.login, &request) else {
        return Ok(ExchangeDecision::Misconfigured);
    };
    match response {
        TokenResponse::ResponseWithheld => Ok(ExchangeDecision::Misconfigured),
        TokenResponse::ResponseRefused(verdict) => match verdict.outcome {
            Outcome::Happened(Event::ReplayDetected(replay)) => {
                let first = linked
                    .and_then(|linked| linked.issued)
                    .filter(|row| row.token.id() == replay.token)
                    .ok_or(UnreadableRows)?;
                Ok(ExchangeDecision::Revoke { token: first.token, reply: verdict.reply })
            }
            _ => Ok(ExchangeDecision::Refuse(verdict.reply)),
        },
        TokenResponse::ResponseIssued(response) => {
            let binding = linked.ok_or(UnreadableRows)?.binding;
            let Some(expires_at) = after(now, input.access_token.lifetime) else {
                return Ok(ExchangeDecision::Misconfigured);
            };
            let session = binding.session.id();
            let access = access_view(&initial_access(), &recorded.login, &session);
            let grant =
                AccessGrant { token, session, expires_at, longest: input.access_token.longest };
            let Ok(GrantOutcome::AccessGranted(terms)) =
                grant_access(&recorded.identity.current, &access, &grant)
            else {
                return Ok(ExchangeDecision::Misconfigured);
            };
            let Ok(stored) = i64::try_from(terms.expires_at.get()) else {
                return Ok(ExchangeDecision::Misconfigured);
            };
            let token = NewToken {
                token: input.token,
                code: input.code,
                client: response.claims.audience.clone(),
                session: binding.session,
                expires_at: UnixSeconds::new(stored),
            };
            Ok(ExchangeDecision::Issue(Box::new(Issue { claims: response.claims, token })))
        }
    }
}

fn after(start: Time, duration: Duration) -> Option<Time> {
    start.get().checked_add(duration.get()).map(Time::new)
}

#[cfg(test)]
mod tests {
    use saniwa_lyren_exchange::{
        ClientAuthentication, ClientId, ClientKind, Duration, NonceSlot, OauthVersion,
        RedirectMatch, Reply, Time, TokenStatus, UserId, VerifierMatch,
    };

    use super::{
        ExchangeDecision, ExchangeFailure, ExchangeInput, FollowUp, Revocation, RevocationResult,
        TokenLifetime, decide_exchange, follow_up, redirect_match, verifier_match,
    };
    use crate::domain::attempt::{TransactionError, UnixSeconds};
    use crate::domain::record::{
        BindingRow, CodeDigest, CodeRow, CodeRows, RedirectUri, S256Challenge, SessionDigest,
        SessionEnd, SessionRow, TokenDigest, TokenRow, UnreadableRows,
    };
    use crate::domain::schema::SchemaError;

    fn client() -> ClientId {
        ClientId::new("client".to_owned()).unwrap()
    }

    fn user() -> UserId {
        UserId::new("user".to_owned()).unwrap()
    }

    fn uri(text: &str) -> RedirectUri {
        RedirectUri::new(text.to_owned()).unwrap()
    }

    fn lifetime(lifetime: u64, longest: u64) -> TokenLifetime {
        TokenLifetime { lifetime: Duration::new(lifetime), longest: Duration::new(longest) }
    }

    fn input() -> ExchangeInput {
        ExchangeInput {
            code: CodeDigest::new([1; 32]),
            token: TokenDigest::new([2; 32]),
            client: client(),
            authentication: ClientAuthentication::NoCredentials,
            redirect_uri: Some(uri("https://client.example/callback")),
            challenge: Some(S256Challenge::of_sha256([7; 32])),
            id_token: lifetime(60, 60),
            access_token: lifetime(60, 60),
        }
    }

    fn token(number: u8) -> TokenRow {
        TokenRow {
            token: TokenDigest::new([number; 32]),
            code: CodeDigest::new([1; 32]),
            client: client(),
            session: SessionDigest::new([3; 32]),
            expires_at: Time::new(200),
            status: TokenStatus::Active,
        }
    }

    fn rows(used: Option<u8>) -> CodeRows {
        CodeRows {
            code: CodeRow {
                client: client(),
                version: OauthVersion::Oauth21,
                kind: ClientKind::Public,
                expires_at: Time::new(200),
                redirect_uri: uri("https://client.example/callback"),
                challenge: Some(S256Challenge::of_sha256([7; 32])),
                nonce: NonceSlot::NoNonce,
                used: used.map(|number| TokenDigest::new([number; 32])),
            },
            binding: Some(BindingRow {
                client: client(),
                user: user(),
                session: SessionDigest::new([3; 32]),
                signed_in_at: Time::new(50),
            }),
            session: Some(SessionRow {
                user: user(),
                signed_in_at: Time::new(50),
                idle_until: Time::new(200),
                expires_at: Time::new(200),
                end: SessionEnd::Open,
            }),
            issued: used.map(token).into_iter().collect(),
        }
    }

    fn decide(
        input: &ExchangeInput,
        rows: &CodeRows,
        taken: Option<&TokenRow>,
    ) -> Result<ExchangeDecision, UnreadableRows> {
        decide_exchange(input, Some(rows), taken, UnixSeconds::new(100))
    }

    #[test]
    fn compares_the_redirect_uri_as_a_string() {
        let recorded = uri("https://client.example/callback");
        for (presented, expected) in [
            (None, RedirectMatch::NoRedirectUri),
            (Some("https://client.example/callback"), RedirectMatch::SameRedirectUri),
            (Some("https://client.example/callback/"), RedirectMatch::DifferentRedirectUri),
            (Some("https://CLIENT.example/callback"), RedirectMatch::DifferentRedirectUri),
        ] {
            assert_eq!(redirect_match(presented.map(uri).as_ref(), &recorded), expected);
        }
    }

    #[test]
    fn compares_the_challenge_of_the_verifier() {
        let recorded = S256Challenge::of_sha256([7; 32]);
        let other = S256Challenge::of_sha256([8; 32]);
        for (presented, stored, expected) in [
            (None, Some(&recorded), VerifierMatch::NoVerifier),
            (None, None, VerifierMatch::NoVerifier),
            (Some(&recorded), Some(&recorded), VerifierMatch::VerifierMatches),
            (Some(&other), Some(&recorded), VerifierMatch::VerifierDiffers),
            (Some(&other), None, VerifierMatch::VerifierDiffers),
        ] {
            assert_eq!(verifier_match(presented, stored), expected);
        }
    }

    #[test]
    fn issues_a_token_for_the_session_of_the_binding() {
        let Ok(ExchangeDecision::Issue(issue)) = decide(&input(), &rows(None), None) else {
            panic!("the exchange is allowed");
        };
        assert_eq!(issue.token.session, SessionDigest::new([3; 32]));
        assert_eq!(issue.token.expires_at, UnixSeconds::new(160));
        assert_eq!(issue.claims.authenticated_at, Time::new(50));
    }

    #[test]
    fn revokes_the_first_token_whatever_the_lifetimes_are() {
        for lifetimes in [lifetime(60, 60), lifetime(0, 0), lifetime(u64::MAX, u64::MAX)] {
            let input = ExchangeInput { id_token: lifetimes, access_token: lifetimes, ..input() };
            let decision = decide(&input, &rows(Some(9)), None);
            let Ok(ExchangeDecision::Revoke { token, reply }) = decision else {
                panic!("the replay is detected");
            };
            assert_eq!(token, TokenDigest::new([9; 32]));
            assert_eq!(reply, Reply::InvalidGrant);
        }
    }

    #[test]
    fn issues_nothing_for_a_lifetime_that_the_rules_do_not_allow() {
        let too_long_for_the_column = u64::try_from(i64::MAX).unwrap();
        for (id_token, access_token) in [
            (lifetime(61, 60), lifetime(60, 60)),
            (lifetime(u64::MAX, u64::MAX), lifetime(60, 60)),
            (lifetime(60, u64::MAX), lifetime(60, 60)),
            (lifetime(60, 60), lifetime(61, 60)),
            (lifetime(60, 60), lifetime(0, 60)),
            (lifetime(60, 60), lifetime(u64::MAX, u64::MAX)),
            (lifetime(60, 60), lifetime(too_long_for_the_column, too_long_for_the_column)),
        ] {
            let input = ExchangeInput { id_token, access_token, ..input() };
            let decision = decide(&input, &rows(None), None);
            assert!(matches!(decision, Ok(ExchangeDecision::Misconfigured)));
        }
    }

    #[test]
    fn does_not_issue_a_token_number_that_is_taken() {
        let taken = TokenRow { code: CodeDigest::new([4; 32]), ..token(2) };
        let decision = decide(&input(), &rows(None), Some(&taken));
        assert!(matches!(decision, Ok(ExchangeDecision::Refuse(Reply::HostReusedNumber))));
    }

    #[test]
    fn does_not_judge_rows_that_contradict_each_other() {
        let other = ClientId::new("other".to_owned()).unwrap();
        let changes: [fn(&mut CodeRows, &ClientId); 10] = [
            |rows, _| rows.binding = None,
            |rows, other| rows.binding.as_mut().unwrap().client = other.clone(),
            |rows, _| rows.issued.clear(),
            |rows, _| rows.issued[0].token = TokenDigest::new([8; 32]),
            |rows, _| rows.issued[0].code = CodeDigest::new([8; 32]),
            |rows, other| rows.issued[0].client = other.clone(),
            |rows, _| rows.issued[0].session = SessionDigest::new([8; 32]),
            |rows, _| rows.code.used = None,
            |rows, _| rows.issued.push(token(8)),
            |rows, _| rows.code.challenge = None,
        ];
        for (number, change) in changes.iter().enumerate() {
            let mut rows = rows(Some(9));
            change(&mut rows, &other);
            let decision = decide(&input(), &rows, None);
            assert!(matches!(decision, Err(UnreadableRows)), "{number}");
        }
    }

    #[test]
    fn follows_up_on_a_failure_that_may_hide_a_replay() {
        for (error, expected) in [
            (TransactionError::Unavailable, FollowUp::RevokeReplayed),
            (TransactionError::OutcomeUnknown, FollowUp::RevokeReplayed),
            (TransactionError::AttemptsExhausted, FollowUp::RevokeReplayed),
            (TransactionError::Failed(None), FollowUp::Nothing),
            (TransactionError::UnreadableRow, FollowUp::Nothing),
            (TransactionError::Schema(SchemaError::NoRow), FollowUp::Nothing),
        ] {
            assert_eq!(follow_up(&error), expected, "{error:?}");
        }
    }

    #[test]
    fn keeps_the_error_of_the_exchange_next_to_the_revocation() {
        for (revoked, expected) in [
            (Ok(Revocation::Revoked), RevocationResult::Completed(Revocation::Revoked)),
            (
                Err(TransactionError::Unavailable),
                RevocationResult::Failed(TransactionError::Unavailable),
            ),
        ] {
            let failure =
                ExchangeFailure::after_revocation(TransactionError::OutcomeUnknown, revoked);
            assert_eq!(failure.error, TransactionError::OutcomeUnknown);
            assert_eq!(failure.revocation, expected);
        }
    }
}
