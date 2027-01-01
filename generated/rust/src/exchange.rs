// Generated from spec/ by codegen/main.ts. Do not edit.

use std::collections::BTreeMap;

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct AuthorizationCode(String);

impl AuthorizationCode {
    pub fn new(value: String) -> Result<Self, EmptyIdentifier> {
        if value.is_empty() {
            Err(EmptyIdentifier)
        } else {
            Ok(Self(value))
        }
    }

    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl std::fmt::Debug for AuthorizationCode {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("AuthorizationCode(..)")
    }
}

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct ClientId(String);

impl ClientId {
    pub fn new(value: String) -> Result<Self, EmptyIdentifier> {
        if value.is_empty() {
            Err(EmptyIdentifier)
        } else {
            Ok(Self(value))
        }
    }

    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl std::fmt::Debug for ClientId {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("ClientId(..)")
    }
}

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct TokenId(String);

impl TokenId {
    pub fn new(value: String) -> Result<Self, EmptyIdentifier> {
        if value.is_empty() {
            Err(EmptyIdentifier)
        } else {
            Ok(Self(value))
        }
    }

    #[must_use]
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl std::fmt::Debug for TokenId {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("TokenId(..)")
    }
}

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub struct Time(u64);

impl Time {
    #[must_use]
    pub fn new(value: u64) -> Self {
        Self(value)
    }

    #[must_use]
    pub fn get(&self) -> u64 {
        self.0
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct EmptyIdentifier;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct TimeOverflow;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ClientKind {
    Confidential,
    Public,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ClientAuthentication {
    Authenticated,
    NoCredentials,
    Unauthenticated,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ClientMatch {
    SameClient,
    DifferentClient,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ClientCheck {
    ClientAccepted,
    ClientRejected,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum CodeStatus {
    CodeUnused,
    CodeRedeemed,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum OauthVersion {
    Oauth20,
    Oauth21,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum RedirectMatch {
    SameRedirectUri,
    DifferentRedirectUri,
    NoRedirectUri,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum RedirectCheck {
    RedirectAllowed,
    RedirectMismatch,
    RedirectMissing,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum CodeChallenge {
    WithChallenge,
    WithoutChallenge,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum VerifierMatch {
    VerifierMatches,
    VerifierDiffers,
    NoVerifier,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum VerifierCheck {
    VerifierAllowed,
    VerifierMismatch,
    VerifierUnpaired,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Timeliness {
    InTime,
    Expired,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Redemption {
    Redeem,
    ReportReplay,
    RejectClient,
    RejectGrant,
    RejectRequest,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum NoncePresence {
    WithNonce,
    WithoutNonce,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum IssueCheck {
    IssueAllowed,
    ChallengeMissing,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Grant {
    pub client: ClientId,
    pub expires_at: Time,
    pub version: OauthVersion,
    pub challenge: CodeChallenge,
    pub kind: ClientKind,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Spent {
    pub granted: Grant,
    pub token: TokenId,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum CodeState {
    Absent,
    Unused(Grant),
    Used(Spent),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum TokenStatus {
    Active,
    Revoked,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct IssuedToken {
    pub code: AuthorizationCode,
    pub client: ClientId,
    pub status: TokenStatus,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum TokenSlot {
    NoToken,
    TokenOf(IssuedToken),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct State {
    pub clock: Time,
    pub codes: BTreeMap<AuthorizationCode, CodeState>,
    pub tokens: BTreeMap<TokenId, TokenSlot>,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Issuance {
    pub code: AuthorizationCode,
    pub client: ClientId,
    pub expires_at: Time,
    pub version: OauthVersion,
    pub challenge: CodeChallenge,
    pub kind: ClientKind,
    pub nonce: NoncePresence,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Presentation {
    pub code: AuthorizationCode,
    pub client: ClientId,
    pub token: TokenId,
    pub authentication: ClientAuthentication,
    pub redirect: RedirectMatch,
    pub verifier: VerifierMatch,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Command {
    IssueCode(Issuance),
    ExchangeCode(Presentation),
    PassTime,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct ExchangeRecord {
    pub code: AuthorizationCode,
    pub granted: Grant,
    pub token: TokenId,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct ReplayRecord {
    pub code: AuthorizationCode,
    pub token: TokenId,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Event {
    CodeIssued(Issuance),
    CodeExchanged(ExchangeRecord),
    ReplayDetected(ReplayRecord),
    TimePassed,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Outcome {
    NoEvent,
    Happened(Event),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Reply {
    Accepted,
    InvalidClient,
    InvalidGrant,
    HostReusedNumber,
    InvalidRequest,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Verdict {
    pub reply: Reply,
    pub outcome: Outcome,
}

fn next_time(previous: &Time) -> Result<Time, TimeOverflow> {
    previous.0.checked_add(1).map(Time).ok_or(TimeOverflow)
}

#[must_use]
pub fn state_codes_at(
    table: &BTreeMap<AuthorizationCode, CodeState>,
    key: &AuthorizationCode,
) -> CodeState {
    table.get(key).cloned().unwrap_or(CodeState::Absent)
}

#[must_use]
pub fn state_tokens_at(table: &BTreeMap<TokenId, TokenSlot>, key: &TokenId) -> TokenSlot {
    table.get(key).cloned().unwrap_or(TokenSlot::NoToken)
}

#[must_use]
pub fn put<Key: Clone + Ord, Value: Clone>(
    table: &BTreeMap<Key, Value>,
    key: &Key,
    value: &Value,
) -> BTreeMap<Key, Value> {
    let mut updated = table.clone();
    updated.insert(key.clone(), value.clone());
    updated
}

#[must_use]
pub fn check_redirect(
    oauth_version: &OauthVersion,
    redirect_match: &RedirectMatch,
) -> RedirectCheck {
    match redirect_match {
        RedirectMatch::SameRedirectUri => RedirectCheck::RedirectAllowed,
        RedirectMatch::DifferentRedirectUri => RedirectCheck::RedirectMismatch,
        RedirectMatch::NoRedirectUri => match oauth_version {
            OauthVersion::Oauth20 => RedirectCheck::RedirectMissing,
            OauthVersion::Oauth21 => RedirectCheck::RedirectAllowed,
        },
    }
}

#[must_use]
pub fn check_client(
    client_match: &ClientMatch,
    client_kind: &ClientKind,
    client_authentication: &ClientAuthentication,
) -> ClientCheck {
    match client_authentication {
        ClientAuthentication::Authenticated => ClientCheck::ClientAccepted,
        ClientAuthentication::NoCredentials => match client_match {
            ClientMatch::SameClient => match client_kind {
                ClientKind::Confidential => ClientCheck::ClientRejected,
                ClientKind::Public => ClientCheck::ClientAccepted,
            },
            ClientMatch::DifferentClient => ClientCheck::ClientAccepted,
        },
        ClientAuthentication::Unauthenticated => ClientCheck::ClientRejected,
    }
}

#[must_use]
pub fn check_absent_pair(oauth_version: &OauthVersion, client_kind: &ClientKind) -> VerifierCheck {
    match oauth_version {
        OauthVersion::Oauth20 => match client_kind {
            ClientKind::Confidential => VerifierCheck::VerifierAllowed,
            ClientKind::Public => VerifierCheck::VerifierUnpaired,
        },
        OauthVersion::Oauth21 => VerifierCheck::VerifierUnpaired,
    }
}

#[must_use]
pub fn check_verifier(
    oauth_version: &OauthVersion,
    client_kind: &ClientKind,
    code_challenge: &CodeChallenge,
    verifier_match: &VerifierMatch,
) -> VerifierCheck {
    match code_challenge {
        CodeChallenge::WithChallenge => match verifier_match {
            VerifierMatch::VerifierMatches => VerifierCheck::VerifierAllowed,
            VerifierMatch::VerifierDiffers => VerifierCheck::VerifierMismatch,
            VerifierMatch::NoVerifier => VerifierCheck::VerifierMismatch,
        },
        CodeChallenge::WithoutChallenge => match verifier_match {
            VerifierMatch::VerifierMatches => VerifierCheck::VerifierUnpaired,
            VerifierMatch::VerifierDiffers => VerifierCheck::VerifierUnpaired,
            VerifierMatch::NoVerifier => check_absent_pair(oauth_version, client_kind),
        },
    }
}

#[must_use]
pub fn decide(
    client_check: &ClientCheck,
    client_match: &ClientMatch,
    code_status: &CodeStatus,
    redirect_check: &RedirectCheck,
    verifier_check: &VerifierCheck,
    timeliness: &Timeliness,
) -> Redemption {
    match client_check {
        ClientCheck::ClientAccepted => match client_match {
            ClientMatch::SameClient => match redirect_check {
                RedirectCheck::RedirectAllowed => match verifier_check {
                    VerifierCheck::VerifierAllowed => match code_status {
                        CodeStatus::CodeUnused => match timeliness {
                            Timeliness::InTime => Redemption::Redeem,
                            Timeliness::Expired => Redemption::RejectGrant,
                        },
                        CodeStatus::CodeRedeemed => Redemption::ReportReplay,
                    },
                    VerifierCheck::VerifierMismatch => Redemption::RejectGrant,
                    VerifierCheck::VerifierUnpaired => Redemption::RejectRequest,
                },
                RedirectCheck::RedirectMismatch => match verifier_check {
                    VerifierCheck::VerifierAllowed => Redemption::RejectGrant,
                    VerifierCheck::VerifierMismatch => Redemption::RejectGrant,
                    VerifierCheck::VerifierUnpaired => Redemption::RejectRequest,
                },
                RedirectCheck::RedirectMissing => Redemption::RejectRequest,
            },
            ClientMatch::DifferentClient => Redemption::RejectGrant,
        },
        ClientCheck::ClientRejected => Redemption::RejectClient,
    }
}

#[must_use]
pub fn check_issue(
    oauth_version: &OauthVersion,
    client_kind: &ClientKind,
    code_challenge: &CodeChallenge,
    nonce_presence: &NoncePresence,
) -> IssueCheck {
    match code_challenge {
        CodeChallenge::WithChallenge => IssueCheck::IssueAllowed,
        CodeChallenge::WithoutChallenge => match oauth_version {
            OauthVersion::Oauth20 => match client_kind {
                ClientKind::Confidential => match nonce_presence {
                    NoncePresence::WithNonce => IssueCheck::IssueAllowed,
                    NoncePresence::WithoutNonce => IssueCheck::ChallengeMissing,
                },
                ClientKind::Public => IssueCheck::ChallengeMissing,
            },
            OauthVersion::Oauth21 => IssueCheck::ChallengeMissing,
        },
    }
}

#[must_use]
pub fn initial() -> State {
    State { clock: Time(0), codes: BTreeMap::new(), tokens: BTreeMap::new() }
}

#[must_use]
pub fn revoke(token_slot: &TokenSlot) -> TokenSlot {
    match token_slot {
        TokenSlot::NoToken => TokenSlot::NoToken,
        TokenSlot::TokenOf(issued_token) => TokenSlot::TokenOf(IssuedToken {
            code: issued_token.code.clone(),
            client: issued_token.client.clone(),
            status: TokenStatus::Revoked,
        }),
    }
}

pub fn apply(state: &State, event: &Event) -> Result<State, TimeOverflow> {
    match event {
        Event::CodeIssued(issuance) => Ok(State {
            clock: state.clock,
            codes: put(
                &state.codes,
                &issuance.code,
                &CodeState::Unused(Grant {
                    client: issuance.client.clone(),
                    expires_at: issuance.expires_at,
                    version: issuance.version,
                    challenge: issuance.challenge,
                    kind: issuance.kind,
                }),
            ),
            tokens: state.tokens.clone(),
        }),
        Event::CodeExchanged(exchange_record) => Ok(State {
            clock: state.clock,
            codes: put(
                &state.codes,
                &exchange_record.code,
                &CodeState::Used(Spent {
                    granted: exchange_record.granted.clone(),
                    token: exchange_record.token.clone(),
                }),
            ),
            tokens: put(
                &state.tokens,
                &exchange_record.token,
                &TokenSlot::TokenOf(IssuedToken {
                    code: exchange_record.code.clone(),
                    client: exchange_record.granted.client.clone(),
                    status: TokenStatus::Active,
                }),
            ),
        }),
        Event::ReplayDetected(replay_record) => Ok(State {
            clock: state.clock,
            codes: state.codes.clone(),
            tokens: put(
                &state.tokens,
                &replay_record.token,
                &revoke(&state_tokens_at(&state.tokens, &replay_record.token)),
            ),
        }),
        Event::TimePassed => Ok(State {
            clock: next_time(&state.clock)?,
            codes: state.codes.clone(),
            tokens: state.tokens.clone(),
        }),
    }
}

#[must_use]
pub fn match_client(client1: &ClientId, client2: &ClientId) -> ClientMatch {
    if client1 == client2 {
        ClientMatch::SameClient
    } else {
        ClientMatch::DifferentClient
    }
}

#[must_use]
pub fn timeliness_at(current_time: &Time, limit: &Time) -> Timeliness {
    if current_time < limit {
        Timeliness::InTime
    } else {
        Timeliness::Expired
    }
}

#[must_use]
pub fn exchange_with(state: &State, presentation: &Presentation, grant: &Grant) -> Outcome {
    let token_slot = state_tokens_at(&state.tokens, &presentation.token);
    match &token_slot {
        TokenSlot::NoToken => Outcome::Happened(Event::CodeExchanged(ExchangeRecord {
            code: presentation.code.clone(),
            granted: grant.clone(),
            token: presentation.token.clone(),
        })),
        TokenSlot::TokenOf(_) => Outcome::NoEvent,
    }
}

#[must_use]
pub fn replay_of(presentation: &Presentation, code_state: &CodeState) -> Outcome {
    match code_state {
        CodeState::Absent => Outcome::NoEvent,
        CodeState::Unused(_) => Outcome::NoEvent,
        CodeState::Used(spent) => Outcome::Happened(Event::ReplayDetected(
            ReplayRecord { code: presentation.code.clone(), token: spent.token.clone() },
        )),
    }
}

#[must_use]
pub fn answer(
    redemption: &Redemption,
    state: &State,
    presentation: &Presentation,
    grant: &Grant,
    code_state: &CodeState,
) -> Outcome {
    match redemption {
        Redemption::Redeem => exchange_with(state, presentation, grant),
        Redemption::ReportReplay => replay_of(presentation, code_state),
        Redemption::RejectClient => Outcome::NoEvent,
        Redemption::RejectGrant => Outcome::NoEvent,
        Redemption::RejectRequest => Outcome::NoEvent,
    }
}

#[must_use]
pub fn numbered_reply(outcome: &Outcome) -> Reply {
    match outcome {
        Outcome::NoEvent => Reply::HostReusedNumber,
        Outcome::Happened(_) => Reply::Accepted,
    }
}

#[must_use]
pub fn numbered(outcome: &Outcome) -> Verdict {
    Verdict { reply: numbered_reply(outcome), outcome: outcome.clone() }
}

#[must_use]
pub fn reply_for(redemption: &Redemption, outcome: &Outcome) -> Reply {
    match redemption {
        Redemption::Redeem => numbered_reply(outcome),
        Redemption::ReportReplay => Reply::InvalidGrant,
        Redemption::RejectClient => Reply::InvalidClient,
        Redemption::RejectGrant => Reply::InvalidGrant,
        Redemption::RejectRequest => Reply::InvalidRequest,
    }
}

#[must_use]
pub fn ruled(
    redemption: &Redemption,
    state: &State,
    presentation: &Presentation,
    grant: &Grant,
    code_state: &CodeState,
) -> Verdict {
    Verdict {
        reply: reply_for(redemption, &answer(redemption, state, presentation, grant, code_state)),
        outcome: answer(redemption, state, presentation, grant, code_state),
    }
}

#[must_use]
pub fn unknown_code_reply(client_authentication: &ClientAuthentication) -> Reply {
    match client_authentication {
        ClientAuthentication::Authenticated => Reply::InvalidGrant,
        ClientAuthentication::NoCredentials => Reply::InvalidGrant,
        ClientAuthentication::Unauthenticated => Reply::InvalidClient,
    }
}

#[must_use]
pub fn present_at(state: &State, presentation: &Presentation, code_state: &CodeState) -> Verdict {
    match code_state {
        CodeState::Absent => Verdict {
            reply: unknown_code_reply(&presentation.authentication),
            outcome: Outcome::NoEvent,
        },
        CodeState::Unused(grant) => {
            let client_check = check_client(
                &match_client(&presentation.client, &grant.client),
                &grant.kind,
                &presentation.authentication,
            );
            let redemption = match client_check {
                ClientCheck::ClientAccepted => {
                    let client_match = match_client(&presentation.client, &grant.client);
                    match client_match {
                        ClientMatch::SameClient => {
                            let redirect_check = check_redirect(&grant.version, &presentation.redirect);
                            match redirect_check {
                                RedirectCheck::RedirectAllowed => {
                                    let verifier_check = check_verifier(
                                        &grant.version,
                                        &grant.kind,
                                        &grant.challenge,
                                        &presentation.verifier,
                                    );
                                    match verifier_check {
                                        VerifierCheck::VerifierAllowed => {
                                            let timeliness = timeliness_at(&state.clock, &grant.expires_at);
                                            match timeliness {
                                                Timeliness::InTime => Redemption::Redeem,
                                                Timeliness::Expired => Redemption::RejectGrant,
                                            }
                                        }
                                        VerifierCheck::VerifierMismatch => Redemption::RejectGrant,
                                        VerifierCheck::VerifierUnpaired => Redemption::RejectRequest,
                                    }
                                }
                                RedirectCheck::RedirectMismatch => {
                                    let verifier_check2 = check_verifier(
                                        &grant.version,
                                        &grant.kind,
                                        &grant.challenge,
                                        &presentation.verifier,
                                    );
                                    match verifier_check2 {
                                        VerifierCheck::VerifierAllowed => Redemption::RejectGrant,
                                        VerifierCheck::VerifierMismatch => Redemption::RejectGrant,
                                        VerifierCheck::VerifierUnpaired => Redemption::RejectRequest,
                                    }
                                }
                                RedirectCheck::RedirectMissing => Redemption::RejectRequest,
                            }
                        }
                        ClientMatch::DifferentClient => Redemption::RejectGrant,
                    }
                }
                ClientCheck::ClientRejected => Redemption::RejectClient,
            };
            ruled(&redemption, state, presentation, grant, code_state)
        }
        CodeState::Used(spent) => {
            let client_check2 = check_client(
                &match_client(&presentation.client, &spent.granted.client),
                &spent.granted.kind,
                &presentation.authentication,
            );
            let redemption2 = match client_check2 {
                ClientCheck::ClientAccepted => {
                    let client_match2 = match_client(&presentation.client, &spent.granted.client);
                    match client_match2 {
                        ClientMatch::SameClient => {
                            let redirect_check2 = check_redirect(&spent.granted.version, &presentation.redirect);
                            match redirect_check2 {
                                RedirectCheck::RedirectAllowed => {
                                    let verifier_check3 = check_verifier(
                                        &spent.granted.version,
                                        &spent.granted.kind,
                                        &spent.granted.challenge,
                                        &presentation.verifier,
                                    );
                                    match verifier_check3 {
                                        VerifierCheck::VerifierAllowed => Redemption::ReportReplay,
                                        VerifierCheck::VerifierMismatch => Redemption::RejectGrant,
                                        VerifierCheck::VerifierUnpaired => Redemption::RejectRequest,
                                    }
                                }
                                RedirectCheck::RedirectMismatch => {
                                    let verifier_check4 = check_verifier(
                                        &spent.granted.version,
                                        &spent.granted.kind,
                                        &spent.granted.challenge,
                                        &presentation.verifier,
                                    );
                                    match verifier_check4 {
                                        VerifierCheck::VerifierAllowed => Redemption::RejectGrant,
                                        VerifierCheck::VerifierMismatch => Redemption::RejectGrant,
                                        VerifierCheck::VerifierUnpaired => Redemption::RejectRequest,
                                    }
                                }
                                RedirectCheck::RedirectMissing => Redemption::RejectRequest,
                            }
                        }
                        ClientMatch::DifferentClient => Redemption::RejectGrant,
                    }
                }
                ClientCheck::ClientRejected => Redemption::RejectClient,
            };
            ruled(&redemption2, state, presentation, &spent.granted, code_state)
        }
    }
}

#[must_use]
pub fn issue_at(issuance: &Issuance, code_state: &CodeState) -> Outcome {
    match code_state {
        CodeState::Absent => Outcome::Happened(Event::CodeIssued(issuance.clone())),
        CodeState::Unused(_) => Outcome::NoEvent,
        CodeState::Used(_) => Outcome::NoEvent,
    }
}

#[must_use]
pub fn issue_checked(issue_check: &IssueCheck, verdict: &Verdict) -> Verdict {
    match issue_check {
        IssueCheck::IssueAllowed => verdict.clone(),
        IssueCheck::ChallengeMissing => {
            Verdict { reply: Reply::InvalidRequest, outcome: Outcome::NoEvent }
        }
    }
}

#[must_use]
pub fn rule(state: &State, command: &Command) -> Verdict {
    match command {
        Command::IssueCode(issuance) => issue_checked(
            &check_issue(&issuance.version, &issuance.kind, &issuance.challenge, &issuance.nonce),
            &numbered(&issue_at(issuance, &state_codes_at(&state.codes, &issuance.code))),
        ),
        Command::ExchangeCode(presentation) => {
            present_at(state, presentation, &state_codes_at(&state.codes, &presentation.code))
        }
        Command::PassTime => {
            Verdict { reply: Reply::Accepted, outcome: Outcome::Happened(Event::TimePassed) }
        }
    }
}
