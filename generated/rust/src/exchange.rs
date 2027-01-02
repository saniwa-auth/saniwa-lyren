// Generated from spec/ by codegen/lyren/main_rust.lyr. Do not edit.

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

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct SessionId(String);

impl SessionId {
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

impl std::fmt::Debug for SessionId {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("SessionId(..)")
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

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub struct Duration(u64);

impl Duration {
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

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct AccessGrant {
    pub token: TokenId,
    pub session: SessionId,
    pub expires_at: Time,
    pub longest: Duration,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct TokenTerms {
    pub token: TokenId,
    pub session: SessionId,
    pub expires_at: Time,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum TermsSlot {
    NoTerms,
    TermsOf(TokenTerms),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum SessionStatus {
    UnknownSession,
    SessionOngoing,
    SessionEnded,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct AccessState {
    pub terms: BTreeMap<TokenId, TermsSlot>,
    pub sessions: BTreeMap<SessionId, SessionStatus>,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum LifetimeCheck {
    LifetimeAllowed,
    LifetimeEmpty,
    LifetimeTooLong,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum GrantOutcome {
    NothingGranted,
    AccessGranted(TokenTerms),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum AccessReply {
    AccessAccepted,
    InvalidToken,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ApplicationType {
    WebApplication,
    NativeApplication,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum UriScheme {
    HttpsScheme,
    HttpScheme,
    SchemeWithPeriod,
    SchemeWithoutPeriod,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum UriHost {
    LoopbackAddress,
    LocalhostName,
    OtherHost,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum FragmentPresence {
    WithFragment,
    WithoutFragment,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum WildcardPresence {
    WithWildcard,
    WithoutWildcard,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct UriParts {
    pub scheme: UriScheme,
    pub host: UriHost,
    pub fragment: FragmentPresence,
    pub wildcard: WildcardPresence,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum DeclaredUri {
    RelativeUri,
    AbsoluteUri(UriParts),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum UriCheck {
    UriAccepted,
    LocalhostDiscouraged,
    PrivateSchemeDiscouraged,
    UriNotAbsolute,
    FragmentRefused,
    WildcardRefused,
    HttpRefused,
    SchemeRefused,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum PkcePolicy {
    PkceRequired,
    PkceOptional,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum PkceCheck {
    PkceAccepted,
    OmissionDiscouraged,
    OmissionRefused,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum AuthenticationMethod {
    ClientSecret,
    ClientKey,
    NoClientAuthentication,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum MethodCheck {
    MethodAccepted,
    NativeCredentialsDiscouraged,
    SecretOfPublicClient,
    KeyOfPublicClient,
    MethodMissing,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum RedirectCount {
    NoRedirectUris,
    SomeRedirectUris,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Severity {
    NothingFound,
    Warned,
    Refused,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct ClientDeclaration {
    pub kind: ClientKind,
    pub application: ApplicationType,
    pub version: OauthVersion,
    pub pkce: PkcePolicy,
    pub method: AuthenticationMethod,
    pub redirects: RedirectCount,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum UriDifference {
    SameUri,
    OnlyPortDiffers,
    UriDiffers,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct UriComparison {
    pub difference: UriDifference,
    pub scheme: UriScheme,
    pub host: UriHost,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum RequestedClient {
    NoClientId,
    RepeatedClientId,
    UnknownClientId,
    KnownClientId(ApplicationType),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum RequestedRedirect {
    RedirectUriAbsent,
    RedirectUriRepeated,
    RedirectUriSent(UriComparison),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct AuthorizationRequest {
    pub client: RequestedClient,
    pub redirect: RequestedRedirect,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum RequestCheck {
    MayRedirect,
    ClientRefused,
    RedirectRefused,
}

fn next_time(previous: &Time) -> Result<Time, TimeOverflow> {
    previous.0.checked_add(1).map(Time).ok_or(TimeOverflow)
}

fn time_after(start: &Time, duration: &Duration) -> Result<Time, TimeOverflow> {
    start.0.checked_add(duration.0).map(Time).ok_or(TimeOverflow)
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
pub fn access_state_terms_at(table: &BTreeMap<TokenId, TermsSlot>, key: &TokenId) -> TermsSlot {
    table.get(key).cloned().unwrap_or(TermsSlot::NoTerms)
}

#[must_use]
pub fn access_state_sessions_at(
    table: &BTreeMap<SessionId, SessionStatus>,
    key: &SessionId,
) -> SessionStatus {
    table.get(key).cloned().unwrap_or(SessionStatus::UnknownSession)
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
pub fn initial_access() -> AccessState {
    AccessState { terms: BTreeMap::new(), sessions: BTreeMap::new() }
}

#[must_use]
pub fn lifetime_within(timeliness: &Timeliness) -> LifetimeCheck {
    match timeliness {
        Timeliness::InTime => LifetimeCheck::LifetimeTooLong,
        Timeliness::Expired => LifetimeCheck::LifetimeAllowed,
    }
}

pub fn check_lifetime(
    current_time1: &Time,
    current_time2: &Time,
    duration: &Duration,
) -> Result<LifetimeCheck, TimeOverflow> {
    let timeliness = timeliness_at(current_time1, current_time2);
    match timeliness {
        Timeliness::InTime => {
            Ok(lifetime_within(&timeliness_at(&time_after(current_time1, duration)?, current_time2)))
        }
        Timeliness::Expired => Ok(LifetimeCheck::LifetimeEmpty),
    }
}

#[must_use]
pub fn grant_checked(access_grant: &AccessGrant, lifetime_check: &LifetimeCheck) -> GrantOutcome {
    match lifetime_check {
        LifetimeCheck::LifetimeAllowed => GrantOutcome::AccessGranted(TokenTerms {
            token: access_grant.token.clone(),
            session: access_grant.session.clone(),
            expires_at: access_grant.expires_at,
        }),
        LifetimeCheck::LifetimeEmpty => GrantOutcome::NothingGranted,
        LifetimeCheck::LifetimeTooLong => GrantOutcome::NothingGranted,
    }
}

#[must_use]
pub fn grant_for(
    access_grant: &AccessGrant,
    session_status: &SessionStatus,
    lifetime_check: &LifetimeCheck,
) -> GrantOutcome {
    match session_status {
        SessionStatus::UnknownSession => GrantOutcome::NothingGranted,
        SessionStatus::SessionOngoing => grant_checked(access_grant, lifetime_check),
        SessionStatus::SessionEnded => GrantOutcome::NothingGranted,
    }
}

#[must_use]
pub fn grant_at(
    access_grant: &AccessGrant,
    session_status: &SessionStatus,
    lifetime_check: &LifetimeCheck,
    terms_slot: &TermsSlot,
) -> GrantOutcome {
    match terms_slot {
        TermsSlot::NoTerms => grant_for(access_grant, session_status, lifetime_check),
        TermsSlot::TermsOf(_) => GrantOutcome::NothingGranted,
    }
}

pub fn grant_access(
    state: &State,
    access_state: &AccessState,
    access_grant: &AccessGrant,
) -> Result<GrantOutcome, TimeOverflow> {
    Ok(grant_at(
        access_grant,
        &access_state_sessions_at(&access_state.sessions, &access_grant.session),
        &check_lifetime(&state.clock, &access_grant.expires_at, &access_grant.longest)?,
        &access_state_terms_at(&access_state.terms, &access_grant.token),
    ))
}

#[must_use]
pub fn apply_grant(access_state: &AccessState, grant_outcome: &GrantOutcome) -> AccessState {
    match grant_outcome {
        GrantOutcome::NothingGranted => access_state.clone(),
        GrantOutcome::AccessGranted(token_terms) => AccessState {
            terms: put(&access_state.terms, &token_terms.token, &TermsSlot::TermsOf(token_terms.clone())),
            sessions: access_state.sessions.clone(),
        },
    }
}

#[must_use]
pub fn decide_access(
    token_status: &TokenStatus,
    timeliness: &Timeliness,
    session_status: &SessionStatus,
) -> AccessReply {
    match token_status {
        TokenStatus::Active => match timeliness {
            Timeliness::InTime => match session_status {
                SessionStatus::UnknownSession => AccessReply::InvalidToken,
                SessionStatus::SessionOngoing => AccessReply::AccessAccepted,
                SessionStatus::SessionEnded => AccessReply::InvalidToken,
            },
            Timeliness::Expired => AccessReply::InvalidToken,
        },
        TokenStatus::Revoked => AccessReply::InvalidToken,
    }
}

#[must_use]
pub fn judge_terms(
    state: &State,
    access_state: &AccessState,
    token_status: &TokenStatus,
    terms_slot: &TermsSlot,
) -> AccessReply {
    match terms_slot {
        TermsSlot::NoTerms => AccessReply::InvalidToken,
        TermsSlot::TermsOf(token_terms) => decide_access(
            token_status,
            &timeliness_at(&state.clock, &token_terms.expires_at),
            &access_state_sessions_at(&access_state.sessions, &token_terms.session),
        ),
    }
}

#[must_use]
pub fn judge_token(
    state: &State,
    access_state: &AccessState,
    terms_slot: &TermsSlot,
    token_slot: &TokenSlot,
) -> AccessReply {
    match token_slot {
        TokenSlot::NoToken => AccessReply::InvalidToken,
        TokenSlot::TokenOf(issued_token) => {
            judge_terms(state, access_state, &issued_token.status, terms_slot)
        }
    }
}

#[must_use]
pub fn judge_access(state: &State, access_state: &AccessState, token: &TokenId) -> AccessReply {
    judge_token(
        state,
        access_state,
        &access_state_terms_at(&access_state.terms, token),
        &state_tokens_at(&state.tokens, token),
    )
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
pub fn check_http(application_type: &ApplicationType, uri_host: &UriHost) -> UriCheck {
    match application_type {
        ApplicationType::WebApplication => UriCheck::HttpRefused,
        ApplicationType::NativeApplication => match uri_host {
            UriHost::LoopbackAddress => UriCheck::UriAccepted,
            UriHost::LocalhostName => UriCheck::LocalhostDiscouraged,
            UriHost::OtherHost => UriCheck::HttpRefused,
        },
    }
}

#[must_use]
pub fn check_host(uri_host: &UriHost) -> UriCheck {
    match uri_host {
        UriHost::LoopbackAddress => UriCheck::UriAccepted,
        UriHost::LocalhostName => UriCheck::LocalhostDiscouraged,
        UriHost::OtherHost => UriCheck::UriAccepted,
    }
}

#[must_use]
pub fn check_scheme(
    application_type: &ApplicationType,
    uri_scheme: &UriScheme,
    uri_host: &UriHost,
) -> UriCheck {
    match uri_scheme {
        UriScheme::HttpsScheme => check_host(uri_host),
        UriScheme::HttpScheme => check_http(application_type, uri_host),
        UriScheme::SchemeWithPeriod => match application_type {
            ApplicationType::WebApplication => UriCheck::PrivateSchemeDiscouraged,
            ApplicationType::NativeApplication => UriCheck::UriAccepted,
        },
        UriScheme::SchemeWithoutPeriod => UriCheck::SchemeRefused,
    }
}

#[must_use]
pub fn check_parts(application_type: &ApplicationType, uri_parts: &UriParts) -> UriCheck {
    match uri_parts.fragment {
        FragmentPresence::WithFragment => UriCheck::FragmentRefused,
        FragmentPresence::WithoutFragment => match uri_parts.wildcard {
            WildcardPresence::WithWildcard => UriCheck::WildcardRefused,
            WildcardPresence::WithoutWildcard => {
                check_scheme(application_type, &uri_parts.scheme, &uri_parts.host)
            }
        },
    }
}

#[must_use]
pub fn check_uri(application_type: &ApplicationType, declared_uri: &DeclaredUri) -> UriCheck {
    match declared_uri {
        DeclaredUri::RelativeUri => UriCheck::UriNotAbsolute,
        DeclaredUri::AbsoluteUri(uri_parts) => check_parts(application_type, uri_parts),
    }
}

#[must_use]
pub fn check_pkce(
    oauth_version: &OauthVersion,
    client_kind: &ClientKind,
    pkce_policy: &PkcePolicy,
) -> PkceCheck {
    match pkce_policy {
        PkcePolicy::PkceRequired => PkceCheck::PkceAccepted,
        PkcePolicy::PkceOptional => match oauth_version {
            OauthVersion::Oauth20 => match client_kind {
                ClientKind::Confidential => PkceCheck::OmissionDiscouraged,
                ClientKind::Public => PkceCheck::OmissionRefused,
            },
            OauthVersion::Oauth21 => PkceCheck::OmissionRefused,
        },
    }
}

#[must_use]
pub fn check_credentials_holder(application_type: &ApplicationType) -> MethodCheck {
    match application_type {
        ApplicationType::WebApplication => MethodCheck::MethodAccepted,
        ApplicationType::NativeApplication => MethodCheck::NativeCredentialsDiscouraged,
    }
}

#[must_use]
pub fn check_method(
    client_kind: &ClientKind,
    application_type: &ApplicationType,
    authentication_method: &AuthenticationMethod,
) -> MethodCheck {
    match authentication_method {
        AuthenticationMethod::ClientSecret => match client_kind {
            ClientKind::Confidential => check_credentials_holder(application_type),
            ClientKind::Public => MethodCheck::SecretOfPublicClient,
        },
        AuthenticationMethod::ClientKey => match client_kind {
            ClientKind::Confidential => check_credentials_holder(application_type),
            ClientKind::Public => MethodCheck::KeyOfPublicClient,
        },
        AuthenticationMethod::NoClientAuthentication => match client_kind {
            ClientKind::Confidential => MethodCheck::MethodMissing,
            ClientKind::Public => MethodCheck::MethodAccepted,
        },
    }
}

#[must_use]
pub fn uri_severity(uri_check: &UriCheck) -> Severity {
    match uri_check {
        UriCheck::UriAccepted => Severity::NothingFound,
        UriCheck::LocalhostDiscouraged => Severity::Warned,
        UriCheck::PrivateSchemeDiscouraged => Severity::Warned,
        UriCheck::UriNotAbsolute => Severity::Refused,
        UriCheck::FragmentRefused => Severity::Refused,
        UriCheck::WildcardRefused => Severity::Refused,
        UriCheck::HttpRefused => Severity::Refused,
        UriCheck::SchemeRefused => Severity::Refused,
    }
}

#[must_use]
pub fn pkce_severity(pkce_check: &PkceCheck) -> Severity {
    match pkce_check {
        PkceCheck::PkceAccepted => Severity::NothingFound,
        PkceCheck::OmissionDiscouraged => Severity::Warned,
        PkceCheck::OmissionRefused => Severity::Refused,
    }
}

#[must_use]
pub fn method_severity(method_check: &MethodCheck) -> Severity {
    match method_check {
        MethodCheck::MethodAccepted => Severity::NothingFound,
        MethodCheck::NativeCredentialsDiscouraged => Severity::Warned,
        MethodCheck::SecretOfPublicClient => Severity::Refused,
        MethodCheck::KeyOfPublicClient => Severity::Refused,
        MethodCheck::MethodMissing => Severity::Refused,
    }
}

#[must_use]
pub fn count_severity(redirect_count: &RedirectCount) -> Severity {
    match redirect_count {
        RedirectCount::NoRedirectUris => Severity::Refused,
        RedirectCount::SomeRedirectUris => Severity::NothingFound,
    }
}

#[must_use]
pub fn worse(severity1: &Severity, severity2: &Severity) -> Severity {
    match severity1 {
        Severity::NothingFound => *severity2,
        Severity::Warned => match severity2 {
            Severity::NothingFound => Severity::Warned,
            Severity::Warned => Severity::Warned,
            Severity::Refused => Severity::Refused,
        },
        Severity::Refused => Severity::Refused,
    }
}

#[must_use]
pub fn judge_client(client_declaration: &ClientDeclaration) -> Severity {
    worse(
        &pkce_severity(&check_pkce(
            &client_declaration.version,
            &client_declaration.kind,
            &client_declaration.pkce,
        )),
        &worse(
            &method_severity(&check_method(
                &client_declaration.kind,
                &client_declaration.application,
                &client_declaration.method,
            )),
            &count_severity(&client_declaration.redirects),
        ),
    )
}

#[must_use]
pub fn judge_uri(
    severity: &Severity,
    application_type: &ApplicationType,
    declared_uri: &DeclaredUri,
) -> Severity {
    worse(severity, &uri_severity(&check_uri(application_type, declared_uri)))
}

#[must_use]
pub fn check_port(
    application_type: &ApplicationType,
    uri_scheme: &UriScheme,
    uri_host: &UriHost,
) -> RequestCheck {
    match application_type {
        ApplicationType::WebApplication => RequestCheck::RedirectRefused,
        ApplicationType::NativeApplication => match uri_scheme {
            UriScheme::HttpsScheme => RequestCheck::RedirectRefused,
            UriScheme::HttpScheme => match uri_host {
                UriHost::LoopbackAddress => RequestCheck::MayRedirect,
                UriHost::LocalhostName => RequestCheck::MayRedirect,
                UriHost::OtherHost => RequestCheck::RedirectRefused,
            },
            UriScheme::SchemeWithPeriod => RequestCheck::RedirectRefused,
            UriScheme::SchemeWithoutPeriod => RequestCheck::RedirectRefused,
        },
    }
}

#[must_use]
pub fn check_comparison(
    application_type: &ApplicationType,
    uri_comparison: &UriComparison,
) -> RequestCheck {
    match uri_comparison.difference {
        UriDifference::SameUri => RequestCheck::MayRedirect,
        UriDifference::OnlyPortDiffers => {
            check_port(application_type, &uri_comparison.scheme, &uri_comparison.host)
        }
        UriDifference::UriDiffers => RequestCheck::RedirectRefused,
    }
}

#[must_use]
pub fn check_requested_redirect(
    application_type: &ApplicationType,
    requested_redirect: &RequestedRedirect,
) -> RequestCheck {
    match requested_redirect {
        RequestedRedirect::RedirectUriAbsent => RequestCheck::RedirectRefused,
        RequestedRedirect::RedirectUriRepeated => RequestCheck::RedirectRefused,
        RequestedRedirect::RedirectUriSent(uri_comparison) => {
            check_comparison(application_type, uri_comparison)
        }
    }
}

#[must_use]
pub fn check_request(authorization_request: &AuthorizationRequest) -> RequestCheck {
    match &authorization_request.client {
        RequestedClient::NoClientId => RequestCheck::ClientRefused,
        RequestedClient::RepeatedClientId => RequestCheck::ClientRefused,
        RequestedClient::UnknownClientId => RequestCheck::ClientRefused,
        RequestedClient::KnownClientId(application_type) => {
            check_requested_redirect(application_type, &authorization_request.redirect)
        }
    }
}
