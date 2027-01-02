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
pub struct NonceValue(String);

impl NonceValue {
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

impl std::fmt::Debug for NonceValue {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("NonceValue(..)")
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

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct UserId(String);

impl UserId {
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

impl std::fmt::Debug for UserId {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("UserId(..)")
    }
}

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct LoginId(String);

impl LoginId {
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

impl std::fmt::Debug for LoginId {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("LoginId(..)")
    }
}

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct LogoutId(String);

impl LogoutId {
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

impl std::fmt::Debug for LogoutId {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("LogoutId(..)")
    }
}

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct BrowserId(String);

impl BrowserId {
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

impl std::fmt::Debug for BrowserId {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("BrowserId(..)")
    }
}

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct AttemptSource(String);

impl AttemptSource {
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

impl std::fmt::Debug for AttemptSource {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("AttemptSource(..)")
    }
}

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct AttemptPair(String);

impl AttemptPair {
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

impl std::fmt::Debug for AttemptPair {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str("AttemptPair(..)")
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

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub struct Count(u64);

impl Count {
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
pub struct Round(u64);

impl Round {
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

pub trait Identifier: Eq {}

impl Identifier for AuthorizationCode {}
impl Identifier for ClientId {}
impl Identifier for TokenId {}
impl Identifier for NonceValue {}
impl Identifier for SessionId {}
impl Identifier for UserId {}
impl Identifier for LoginId {}
impl Identifier for LogoutId {}
impl Identifier for BrowserId {}
impl Identifier for AttemptSource {}
impl Identifier for AttemptPair {}
impl Identifier for Round {}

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
pub enum NumberMatch {
    NumbersMatch,
    NumbersDiffer,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum SessionProof {
    SessionProven,
    SessionUnproven,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ConsentMark {
    NotConsented,
    Consented,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct SessionLimits {
    pub idle: Duration,
    pub longest: Duration,
    pub login_lifetime: Duration,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct SessionRecord {
    pub user: UserId,
    pub signed_in_at: Time,
    pub idle_until: Time,
    pub expires_at: Time,
    pub consents: BTreeMap<ClientId, ConsentMark>,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum SessionSlot {
    NoSession,
    SessionRunning(SessionRecord),
    SessionFinished,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Presence {
    Nobody,
    SignedIn(SessionRecord),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct StoredSession {
    pub session: SessionId,
    pub record: SessionRecord,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum SessionChange {
    SessionUnchanged,
    SessionStored(StoredSession),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Closing {
    ClosesNothing,
    ClosesSession(SessionId),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct AttemptLimits {
    pub window: Duration,
    pub source_limit: Count,
    pub pair_limit: Count,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct AttemptTally {
    pub made: Count,
    pub until: Time,
    pub round: Round,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum TallySlot {
    NoTally,
    TallyHeld(AttemptTally),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct AttemptState {
    pub sources: BTreeMap<AttemptSource, TallySlot>,
    pub pairs: BTreeMap<AttemptPair, TallySlot>,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct AttemptRequest {
    pub source: AttemptSource,
    pub pair: AttemptPair,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct AttemptReturn {
    pub pair: AttemptPair,
    pub until: Time,
    pub round: Round,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum AttemptCommand {
    ReserveAttempt(AttemptRequest),
    ClearFailures(AttemptPair),
    ReturnAttempt(AttemptReturn),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum AttemptReply {
    AttemptAdmitted,
    AttemptLimited(Time),
    FailuresCleared,
    AttemptReturned,
    NothingReturned,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct StoredSource {
    pub source: AttemptSource,
    pub record: AttemptTally,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum SourceChange {
    SourceUnchanged,
    SourceStored(StoredSource),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct StoredPair {
    pub pair: AttemptPair,
    pub record: AttemptTally,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum PairChange {
    PairUnchanged,
    PairStored(StoredPair),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct AttemptVerdict {
    pub reply: AttemptReply,
    pub from_source: SourceChange,
    pub from_pair: PairChange,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum RoomCheck {
    RoomLeft,
    NoRoom,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum HintSignature {
    SignatureVerified,
    SignatureUnverified,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum AlgorithmMatch {
    ExpectedAlgorithm,
    OtherAlgorithm,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum KeyMatch {
    OwnKey,
    OtherKey,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum IssuerMatch {
    OwnIssuer,
    OtherIssuer,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum SubjectPresence {
    WithSubject,
    WithoutSubject,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum HintAudience {
    SingleAudience(ClientId),
    UnusableAudience,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct HintClaims {
    pub signature: HintSignature,
    pub algorithm: AlgorithmMatch,
    pub key: KeyMatch,
    pub issuer: IssuerMatch,
    pub subject: SubjectPresence,
    pub audience: HintAudience,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum LogoutHint {
    NoHint,
    UnreadableHint,
    ReadableHint(HintClaims),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum HintTrust {
    NamesNobody,
    NamesClient(ClientId),
    Untrusted,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum AskedClient {
    ClientOmitted,
    ClientAsked(ClientId),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ReturnUri {
    ReturnUriAbsent,
    ReturnUriRegistered,
    ReturnUriUnregistered,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct DepartureRequest {
    pub hint: LogoutHint,
    pub asked: AskedClient,
    pub registered: ClientId,
    pub uri: ReturnUri,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Departure {
    Stays,
    ReturnsTo(ClientId),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum DepartureCheck {
    DepartureRefused,
    DepartureAllowed(Departure),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Demand {
    Demanded,
    Undemanded,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Prompt {
    Silent,
    AskSignIn,
    AskConsent,
    AskNothing,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum PromptReading {
    PromptConflict,
    PromptRead(Prompt),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum ExpectedUser {
    Anyone,
    OnlyUser(UserId),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum AgeLimit {
    AnyAge,
    AtMost(Duration),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Reuse {
    NotReusable,
    Reusable(SessionRecord),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Step {
    DemandSignIn,
    DemandConsent(SessionRecord),
    Proceed(SessionRecord),
    SignInRequired,
    ConsentRequired,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct SignInMark {
    pub user: UserId,
    pub at: Time,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum LoginProgress {
    AwaitingUser,
    AwaitingConsent(SignInMark),
    LoginDone,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum OpenedSession {
    NoneOpened,
    OpenedAs(SessionId),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct LoginRecord {
    pub browser: BrowserId,
    pub client: ClientId,
    pub expires_at: Time,
    pub expected: ExpectedUser,
    pub opened: OpenedSession,
    pub progress: LoginProgress,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum LoginSlot {
    NoLogin,
    LoginOf(LoginRecord),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct CodeBinding {
    pub client: ClientId,
    pub user: UserId,
    pub session: SessionId,
    pub signed_in_at: Time,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum BindingSlot {
    NoBinding,
    BoundTo(CodeBinding),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct LoginState {
    pub sessions: BTreeMap<SessionId, SessionSlot>,
    pub logins: BTreeMap<LoginId, LoginSlot>,
    pub bindings: BTreeMap<AuthorizationCode, BindingSlot>,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum PasswordResult {
    PasswordWrong,
    PasswordOf(UserId),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ConsentDecision {
    ConsentAllowed,
    ConsentDenied,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct LoginRequest {
    pub session: SessionId,
    pub proof: SessionProof,
    pub client: ClientId,
    pub prompt: Prompt,
    pub age: AgeLimit,
    pub expected: ExpectedUser,
    pub login: LoginId,
    pub browser: BrowserId,
    pub code: AuthorizationCode,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct SignInRequest {
    pub login: LoginId,
    pub browser: BrowserId,
    pub password: PasswordResult,
    pub session: SessionId,
    pub proof: SessionProof,
    pub candidate: SessionId,
    pub spare: SessionId,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct ConsentRequest {
    pub login: LoginId,
    pub browser: BrowserId,
    pub decision: ConsentDecision,
    pub session: SessionId,
    pub proof: SessionProof,
    pub code: AuthorizationCode,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum LoginCommand {
    RequestLogin(LoginRequest),
    SignIn(SignInRequest),
    AnswerConsent(ConsentRequest),
    SignOut(SessionId),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct StoredLogin {
    pub login: LoginId,
    pub record: LoginRecord,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum LoginChange {
    LoginUnchanged,
    LoginStored(StoredLogin),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct StoredBinding {
    pub code: AuthorizationCode,
    pub record: CodeBinding,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum BindingChange {
    CodeUnbound,
    CodeBound(StoredBinding),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct LoginEffect {
    pub session: SessionChange,
    pub first: Closing,
    pub second: Closing,
    pub login: LoginChange,
    pub binding: BindingChange,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum LoginReply {
    SignInPage,
    ConsentPage,
    CodeAllowed,
    LoginRequired,
    ConsentNeeded,
    AccessDenied,
    WrongPassword,
    StaleLogin,
    NumberInUse,
    SignedOut,
    NotSignedIn,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct LoginVerdict {
    pub reply: LoginReply,
    pub effect: LoginEffect,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum FlowStanding {
    FlowOpen,
    FlowOver,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Placing {
    pub before: LoginState,
    pub current: SessionSlot,
    pub cookie: SessionId,
    pub candidate: SessionId,
    pub spare: SessionId,
    pub opening: SessionRecord,
    pub earlier: OpenedSession,
    pub now: Time,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Targeted {
    pub number: SessionId,
    pub session: SessionChange,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Target {
    NoTarget,
    TargetAt(Targeted),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct PlacedSession {
    pub number: SessionId,
    pub session: SessionChange,
    pub first: Closing,
    pub second: Closing,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Placement {
    NotPlaced,
    Placed(PlacedSession),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Backing {
    Backed,
    Unbacked,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum Bearer {
    BearerRefused,
    BearerUser(UserId),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum NonceSlot {
    NoNonce,
    NonceOf(NonceValue),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct IdentityState {
    pub current: State,
    pub nonces: BTreeMap<AuthorizationCode, NonceSlot>,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct NotedIssuance {
    pub issuance: Issuance,
    pub nonce: NonceSlot,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct NotedVerdict {
    pub verdict: Verdict,
    pub nonce: NonceSlot,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct IdentityRequest {
    pub presentation: Presentation,
    pub expires_at: Time,
    pub longest: Duration,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct IdentityClaims {
    pub subject: UserId,
    pub audience: ClientId,
    pub nonce: NonceSlot,
    pub issued_at: Time,
    pub expires_at: Time,
    pub authenticated_at: Time,
    pub session: SessionId,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct IssuedResponse {
    pub verdict: Verdict,
    pub claims: IdentityClaims,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum TokenResponse {
    ResponseWithheld,
    ResponseRefused(Verdict),
    ResponseIssued(IssuedResponse),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum LogoutProgress {
    AwaitingAnswer,
    LogoutDone,
    KeptSignedIn,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct LogoutRecord {
    pub browser: BrowserId,
    pub target: SessionId,
    pub leaving: Departure,
    pub expires_at: Time,
    pub progress: LogoutProgress,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum LogoutSlot {
    NoLogout,
    LogoutOf(LogoutRecord),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct LogoutState {
    pub login: LoginState,
    pub logouts: BTreeMap<LogoutId, LogoutSlot>,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct LogoutRequest {
    pub departure: DepartureRequest,
    pub session: SessionId,
    pub proof: SessionProof,
    pub logout: LogoutId,
    pub browser: BrowserId,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum LogoutDecision {
    LogoutConfirmed,
    LogoutCanceled,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct LogoutAnswer {
    pub logout: LogoutId,
    pub browser: BrowserId,
    pub shown: SessionId,
    pub decision: LogoutDecision,
    pub session: SessionId,
    pub proof: SessionProof,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum LogoutCommand {
    RequestLogout(LogoutRequest),
    AnswerLogout(LogoutAnswer),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum LogoutReply {
    LogoutRefused,
    LogoutComplete(Departure),
    ConfirmationPage(SessionId),
    CancelPage,
    StaleLogout,
    LogoutNumberInUse,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct StoredLogout {
    pub logout: LogoutId,
    pub record: LogoutRecord,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum LogoutChange {
    LogoutUnchanged,
    LogoutStored(StoredLogout),
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct LogoutVerdict {
    pub reply: LogoutReply,
    pub closing: Closing,
    pub change: LogoutChange,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum BasicSupport {
    BasicAccepted,
    BasicRefused,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum PublicClientSupport {
    PublicClientsAccepted,
    PublicClientsRefused,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum PublishedMethods {
    BasicMethodOnly,
    NoneMethodOnly,
    BasicAndNoneMethods,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum PublishedScope {
    OpenidScope,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum PublishedResponseType {
    CodeResponseType,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum PublishedResponseMode {
    QueryResponseMode,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum PublishedGrantType {
    AuthorizationCodeGrantType,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum PublishedSubjectType {
    PublicSubjectType,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum PublishedSignature {
    Rs256Signature,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum PublishedChallengeMethod {
    S256ChallengeMethod,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum PublishedParameter {
    ParameterUnsupported,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum ClaimName {
    ClaimIss,
    ClaimSub,
    ClaimAud,
    ClaimExp,
    ClaimIat,
    ClaimAuthTime,
    ClaimNonce,
    ClaimSid,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct PublishedClaims {
    pub issuer_claim: ClaimName,
    pub subject_claim: ClaimName,
    pub audience_claim: ClaimName,
    pub expiry_claim: ClaimName,
    pub issue_time_claim: ClaimName,
    pub authentication_time_claim: ClaimName,
    pub nonce_claim: ClaimName,
    pub session_claim: ClaimName,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct MetadataDocument {
    pub authentication_methods: PublishedMethods,
    pub offered_scope: PublishedScope,
    pub offered_response_type: PublishedResponseType,
    pub offered_response_mode: PublishedResponseMode,
    pub offered_grant_type: PublishedGrantType,
    pub request_uri_parameter: PublishedParameter,
    pub request_parameter: PublishedParameter,
    pub claims_parameter: PublishedParameter,
    pub offered_subject_type: PublishedSubjectType,
    pub offered_signature: PublishedSignature,
    pub offered_challenge: PublishedChallengeMethod,
    pub listed_claims: PublishedClaims,
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum MetadataReply {
    MetadataRejected,
    MetadataPublished(MetadataDocument),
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

#[derive(Clone, PartialEq, Eq, Debug)]
pub enum UserinfoReply {
    UserinfoRefused,
    UserinfoClaims(UserId),
}

fn next_time(previous: &Time) -> Result<Time, TimeOverflow> {
    previous.0.checked_add(1).map(Time).ok_or(TimeOverflow)
}

fn time_after(start: &Time, duration: &Duration) -> Result<Time, TimeOverflow> {
    start.0.checked_add(duration.0).map(Time).ok_or(TimeOverflow)
}

fn next_count(previous: &Count) -> Result<Count, TimeOverflow> {
    previous.0.checked_add(1).map(Count).ok_or(TimeOverflow)
}

fn next_round(previous: &Round) -> Result<Round, TimeOverflow> {
    previous.0.checked_add(1).map(Round).ok_or(TimeOverflow)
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
pub fn session_record_consents_at(
    table: &BTreeMap<ClientId, ConsentMark>,
    key: &ClientId,
) -> ConsentMark {
    table.get(key).cloned().unwrap_or(ConsentMark::NotConsented)
}

#[must_use]
pub fn attempt_state_sources_at(
    table: &BTreeMap<AttemptSource, TallySlot>,
    key: &AttemptSource,
) -> TallySlot {
    table.get(key).cloned().unwrap_or(TallySlot::NoTally)
}

#[must_use]
pub fn attempt_state_pairs_at(
    table: &BTreeMap<AttemptPair, TallySlot>,
    key: &AttemptPair,
) -> TallySlot {
    table.get(key).cloned().unwrap_or(TallySlot::NoTally)
}

#[must_use]
pub fn login_state_sessions_at(
    table: &BTreeMap<SessionId, SessionSlot>,
    key: &SessionId,
) -> SessionSlot {
    table.get(key).cloned().unwrap_or(SessionSlot::NoSession)
}

#[must_use]
pub fn login_state_logins_at(table: &BTreeMap<LoginId, LoginSlot>, key: &LoginId) -> LoginSlot {
    table.get(key).cloned().unwrap_or(LoginSlot::NoLogin)
}

#[must_use]
pub fn login_state_bindings_at(
    table: &BTreeMap<AuthorizationCode, BindingSlot>,
    key: &AuthorizationCode,
) -> BindingSlot {
    table.get(key).cloned().unwrap_or(BindingSlot::NoBinding)
}

#[must_use]
pub fn identity_state_nonces_at(
    table: &BTreeMap<AuthorizationCode, NonceSlot>,
    key: &AuthorizationCode,
) -> NonceSlot {
    table.get(key).cloned().unwrap_or(NonceSlot::NoNonce)
}

#[must_use]
pub fn logout_state_logouts_at(
    table: &BTreeMap<LogoutId, LogoutSlot>,
    key: &LogoutId,
) -> LogoutSlot {
    table.get(key).cloned().unwrap_or(LogoutSlot::NoLogout)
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
pub fn match_number<Id: Identifier>(identifier1: &Id, identifier2: &Id) -> NumberMatch {
    if identifier1 == identifier2 {
        NumberMatch::NumbersMatch
    } else {
        NumberMatch::NumbersDiffer
    }
}

#[must_use]
pub fn status_of(session_slot: &SessionSlot) -> SessionStatus {
    match session_slot {
        SessionSlot::NoSession => SessionStatus::UnknownSession,
        SessionSlot::SessionRunning(_) => SessionStatus::SessionOngoing,
        SessionSlot::SessionFinished => SessionStatus::SessionEnded,
    }
}

pub fn start_session(
    current_time: &Time,
    session_limits: &SessionLimits,
    user: &UserId,
) -> Result<SessionRecord, TimeOverflow> {
    Ok(SessionRecord {
        user: user.clone(),
        signed_in_at: *current_time,
        idle_until: time_after(current_time, &session_limits.idle)?,
        expires_at: time_after(current_time, &session_limits.longest)?,
        consents: BTreeMap::new(),
    })
}

pub fn touch_session(
    current_time: &Time,
    session_limits: &SessionLimits,
    session_record: &SessionRecord,
) -> Result<SessionRecord, TimeOverflow> {
    Ok(SessionRecord {
        user: session_record.user.clone(),
        signed_in_at: session_record.signed_in_at,
        idle_until: time_after(current_time, &session_limits.idle)?,
        expires_at: session_record.expires_at,
        consents: session_record.consents.clone(),
    })
}

#[must_use]
pub fn add_consent(session_record: &SessionRecord, client: &ClientId) -> SessionRecord {
    SessionRecord {
        user: session_record.user.clone(),
        signed_in_at: session_record.signed_in_at,
        idle_until: session_record.idle_until,
        expires_at: session_record.expires_at,
        consents: put(&session_record.consents, client, &ConsentMark::Consented),
    }
}

#[must_use]
pub fn both_in_time(timeliness1: &Timeliness, timeliness2: &Timeliness) -> Timeliness {
    match timeliness1 {
        Timeliness::InTime => *timeliness2,
        Timeliness::Expired => Timeliness::Expired,
    }
}

#[must_use]
pub fn session_standing(current_time: &Time, session_record: &SessionRecord) -> Timeliness {
    both_in_time(
        &timeliness_at(current_time, &session_record.idle_until),
        &timeliness_at(current_time, &session_record.expires_at),
    )
}

#[must_use]
pub fn presented_slot(session_proof: &SessionProof, session_slot: &SessionSlot) -> SessionSlot {
    match session_proof {
        SessionProof::SessionProven => session_slot.clone(),
        SessionProof::SessionUnproven => SessionSlot::NoSession,
    }
}

#[must_use]
pub fn presence_within(timeliness: &Timeliness, session_record: &SessionRecord) -> Presence {
    match timeliness {
        Timeliness::InTime => Presence::SignedIn(session_record.clone()),
        Timeliness::Expired => Presence::Nobody,
    }
}

#[must_use]
pub fn presence_of(current_time: &Time, session_slot: &SessionSlot) -> Presence {
    match session_slot {
        SessionSlot::NoSession => Presence::Nobody,
        SessionSlot::SessionRunning(session_record) => {
            presence_within(&session_standing(current_time, session_record), session_record)
        }
        SessionSlot::SessionFinished => Presence::Nobody,
    }
}

#[must_use]
pub fn presence_at(
    current_time: &Time,
    session_proof: &SessionProof,
    session_slot: &SessionSlot,
) -> Presence {
    presence_of(current_time, &presented_slot(session_proof, session_slot))
}

#[must_use]
pub fn finished_slot(session_slot: &SessionSlot) -> SessionSlot {
    match session_slot {
        SessionSlot::NoSession => SessionSlot::NoSession,
        SessionSlot::SessionRunning(_) => SessionSlot::SessionFinished,
        SessionSlot::SessionFinished => SessionSlot::SessionFinished,
    }
}

#[must_use]
pub fn initial_attempts() -> AttemptState {
    AttemptState { sources: BTreeMap::new(), pairs: BTreeMap::new() }
}

#[must_use]
pub fn room_under(current_count: &Count, limit: &Count) -> RoomCheck {
    if current_count < limit {
        RoomCheck::RoomLeft
    } else {
        RoomCheck::NoRoom
    }
}

#[must_use]
pub fn one_fewer(previous: &Count) -> Count {
    Count(previous.0.saturating_sub(1))
}

pub fn fresh_tally(
    current_time: &Time,
    duration: &Duration,
    current_round: &Round,
) -> Result<AttemptTally, TimeOverflow> {
    Ok(AttemptTally {
        made: Count(0),
        until: time_after(current_time, duration)?,
        round: *current_round,
    })
}

#[must_use]
pub fn kept_tally(
    timeliness: &Timeliness,
    room_check: &RoomCheck,
    attempt_tally1: &AttemptTally,
    attempt_tally2: &AttemptTally,
) -> AttemptTally {
    match timeliness {
        Timeliness::InTime => match room_check {
            RoomCheck::RoomLeft => attempt_tally1.clone(),
            RoomCheck::NoRoom => attempt_tally2.clone(),
        },
        Timeliness::Expired => attempt_tally2.clone(),
    }
}

pub fn running_tally(
    current_time: &Time,
    duration: &Duration,
    tally_slot: &TallySlot,
) -> Result<AttemptTally, TimeOverflow> {
    match tally_slot {
        TallySlot::NoTally => fresh_tally(current_time, duration, &Round(0)),
        TallySlot::TallyHeld(attempt_tally) => Ok(kept_tally(
            &timeliness_at(current_time, &attempt_tally.until),
            &room_under(&Count(0), &attempt_tally.made),
            attempt_tally,
            &fresh_tally(current_time, duration, &attempt_tally.round)?,
        )),
    }
}

pub fn counted_once(attempt_tally: &AttemptTally) -> Result<AttemptTally, TimeOverflow> {
    Ok(AttemptTally {
        made: next_count(&attempt_tally.made)?,
        until: attempt_tally.until,
        round: attempt_tally.round,
    })
}

#[must_use]
pub fn turned_down(current_time: &Time) -> AttemptVerdict {
    AttemptVerdict {
        reply: AttemptReply::AttemptLimited(*current_time),
        from_source: SourceChange::SourceUnchanged,
        from_pair: PairChange::PairUnchanged,
    }
}

pub fn admit_both(
    attempt_request: &AttemptRequest,
    attempt_tally1: &AttemptTally,
    attempt_tally2: &AttemptTally,
) -> Result<AttemptVerdict, TimeOverflow> {
    Ok(AttemptVerdict {
        reply: AttemptReply::AttemptAdmitted,
        from_source: SourceChange::SourceStored(StoredSource {
            source: attempt_request.source.clone(),
            record: counted_once(attempt_tally1)?,
        }),
        from_pair: PairChange::PairStored(StoredPair {
            pair: attempt_request.pair.clone(),
            record: counted_once(attempt_tally2)?,
        }),
    })
}

pub fn judge_pair_room(
    room_check: &RoomCheck,
    attempt_request: &AttemptRequest,
    attempt_tally1: &AttemptTally,
    attempt_tally2: &AttemptTally,
) -> Result<AttemptVerdict, TimeOverflow> {
    match room_check {
        RoomCheck::RoomLeft => admit_both(attempt_request, attempt_tally1, attempt_tally2),
        RoomCheck::NoRoom => Ok(turned_down(&attempt_tally2.until)),
    }
}

pub fn judge_rooms(
    room_check1: &RoomCheck,
    room_check2: &RoomCheck,
    attempt_request: &AttemptRequest,
    attempt_tally1: &AttemptTally,
    attempt_tally2: &AttemptTally,
) -> Result<AttemptVerdict, TimeOverflow> {
    match room_check1 {
        RoomCheck::RoomLeft => {
            judge_pair_room(room_check2, attempt_request, attempt_tally1, attempt_tally2)
        }
        RoomCheck::NoRoom => Ok(turned_down(&attempt_tally1.until)),
    }
}

pub fn judge_attempt(
    attempt_limits: &AttemptLimits,
    attempt_request: &AttemptRequest,
    attempt_tally1: &AttemptTally,
    attempt_tally2: &AttemptTally,
) -> Result<AttemptVerdict, TimeOverflow> {
    judge_rooms(
        &room_under(&attempt_tally1.made, &attempt_limits.source_limit),
        &room_under(&attempt_tally2.made, &attempt_limits.pair_limit),
        attempt_request,
        attempt_tally1,
        attempt_tally2,
    )
}

pub fn cleared_tally(
    current_time: &Time,
    tally_slot: &TallySlot,
) -> Result<AttemptTally, TimeOverflow> {
    match tally_slot {
        TallySlot::NoTally => {
            Ok(AttemptTally { made: Count(0), until: *current_time, round: Round(0) })
        }
        TallySlot::TallyHeld(attempt_tally) => Ok(AttemptTally {
            made: Count(0),
            until: attempt_tally.until,
            round: next_round(&attempt_tally.round)?,
        }),
    }
}

pub fn clear_pair(
    current_time: &Time,
    pair: &AttemptPair,
    tally_slot: &TallySlot,
) -> Result<AttemptVerdict, TimeOverflow> {
    Ok(AttemptVerdict {
        reply: AttemptReply::FailuresCleared,
        from_source: SourceChange::SourceUnchanged,
        from_pair: PairChange::PairStored(
            StoredPair { pair: pair.clone(), record: cleared_tally(current_time, tally_slot)? },
        ),
    })
}

#[must_use]
pub fn taken_back(attempt_tally: &AttemptTally) -> AttemptTally {
    AttemptTally {
        made: one_fewer(&attempt_tally.made),
        until: attempt_tally.until,
        round: attempt_tally.round,
    }
}

#[must_use]
pub fn return_one(pair: &AttemptPair, attempt_tally: &AttemptTally) -> AttemptVerdict {
    AttemptVerdict {
        reply: AttemptReply::AttemptReturned,
        from_source: SourceChange::SourceUnchanged,
        from_pair: PairChange::PairStored(StoredPair { pair: pair.clone(), record: taken_back(attempt_tally) }),
    }
}

#[must_use]
pub fn return_none() -> AttemptVerdict {
    AttemptVerdict {
        reply: AttemptReply::NothingReturned,
        from_source: SourceChange::SourceUnchanged,
        from_pair: PairChange::PairUnchanged,
    }
}

#[must_use]
pub fn return_matching(
    timeliness: &Timeliness,
    number_match1: &NumberMatch,
    number_match2: &NumberMatch,
    room_check: &RoomCheck,
    pair: &AttemptPair,
    attempt_tally: &AttemptTally,
) -> AttemptVerdict {
    match timeliness {
        Timeliness::InTime => match number_match1 {
            NumberMatch::NumbersMatch => match number_match2 {
                NumberMatch::NumbersMatch => match room_check {
                    RoomCheck::RoomLeft => return_one(pair, attempt_tally),
                    RoomCheck::NoRoom => AttemptVerdict {
                        reply: AttemptReply::NothingReturned,
                        from_source: SourceChange::SourceUnchanged,
                        from_pair: PairChange::PairUnchanged,
                    },
                },
                NumberMatch::NumbersDiffer => AttemptVerdict {
                    reply: AttemptReply::NothingReturned,
                    from_source: SourceChange::SourceUnchanged,
                    from_pair: PairChange::PairUnchanged,
                },
            },
            NumberMatch::NumbersDiffer => AttemptVerdict {
                reply: AttemptReply::NothingReturned,
                from_source: SourceChange::SourceUnchanged,
                from_pair: PairChange::PairUnchanged,
            },
        },
        Timeliness::Expired => AttemptVerdict {
            reply: AttemptReply::NothingReturned,
            from_source: SourceChange::SourceUnchanged,
            from_pair: PairChange::PairUnchanged,
        },
    }
}

#[must_use]
pub fn match_ends(timeliness1: &Timeliness, timeliness2: &Timeliness) -> NumberMatch {
    match timeliness1 {
        Timeliness::InTime => NumberMatch::NumbersDiffer,
        Timeliness::Expired => match timeliness2 {
            Timeliness::InTime => NumberMatch::NumbersDiffer,
            Timeliness::Expired => NumberMatch::NumbersMatch,
        },
    }
}

#[must_use]
pub fn return_to(
    current_time: &Time,
    attempt_return: &AttemptReturn,
    tally_slot: &TallySlot,
) -> AttemptVerdict {
    match tally_slot {
        TallySlot::NoTally => AttemptVerdict {
            reply: AttemptReply::NothingReturned,
            from_source: SourceChange::SourceUnchanged,
            from_pair: PairChange::PairUnchanged,
        },
        TallySlot::TallyHeld(attempt_tally) => return_matching(
            &timeliness_at(current_time, &attempt_tally.until),
            &match_ends(
                &timeliness_at(&attempt_tally.until, &attempt_return.until),
                &timeliness_at(&attempt_return.until, &attempt_tally.until),
            ),
            &match_number(&attempt_tally.round, &attempt_return.round),
            &room_under(&Count(0), &attempt_tally.made),
            &attempt_return.pair,
            attempt_tally,
        ),
    }
}

pub fn attempt_rule(
    state: &State,
    attempt_state: &AttemptState,
    attempt_limits: &AttemptLimits,
    attempt_command: &AttemptCommand,
) -> Result<AttemptVerdict, TimeOverflow> {
    match attempt_command {
        AttemptCommand::ReserveAttempt(attempt_request) => judge_attempt(
            attempt_limits,
            attempt_request,
            &running_tally(
                &state.clock,
                &attempt_limits.window,
                &attempt_state_sources_at(&attempt_state.sources, &attempt_request.source),
            )?,
            &running_tally(
                &state.clock,
                &attempt_limits.window,
                &attempt_state_pairs_at(&attempt_state.pairs, &attempt_request.pair),
            )?,
        ),
        AttemptCommand::ClearFailures(pair) => {
            clear_pair(&state.clock, pair, &attempt_state_pairs_at(&attempt_state.pairs, pair))
        }
        AttemptCommand::ReturnAttempt(attempt_return) => Ok(return_to(
            &state.clock,
            attempt_return,
            &attempt_state_pairs_at(&attempt_state.pairs, &attempt_return.pair),
        )),
    }
}

#[must_use]
pub fn store_source(attempt_state: &AttemptState, source_change: &SourceChange) -> AttemptState {
    match source_change {
        SourceChange::SourceUnchanged => attempt_state.clone(),
        SourceChange::SourceStored(stored_source) => AttemptState {
            sources: put(
                &attempt_state.sources,
                &stored_source.source,
                &TallySlot::TallyHeld(stored_source.record.clone()),
            ),
            pairs: attempt_state.pairs.clone(),
        },
    }
}

#[must_use]
pub fn store_pair(attempt_state: &AttemptState, pair_change: &PairChange) -> AttemptState {
    match pair_change {
        PairChange::PairUnchanged => attempt_state.clone(),
        PairChange::PairStored(stored_pair) => AttemptState {
            sources: attempt_state.sources.clone(),
            pairs: put(
                &attempt_state.pairs,
                &stored_pair.pair,
                &TallySlot::TallyHeld(stored_pair.record.clone()),
            ),
        },
    }
}

#[must_use]
pub fn apply_attempt(
    attempt_state: &AttemptState,
    attempt_verdict: &AttemptVerdict,
) -> AttemptState {
    store_pair(
        &store_source(attempt_state, &attempt_verdict.from_source),
        &attempt_verdict.from_pair,
    )
}

#[must_use]
pub fn trust_audience(hint_audience: &HintAudience) -> HintTrust {
    match hint_audience {
        HintAudience::SingleAudience(client) => HintTrust::NamesClient(client.clone()),
        HintAudience::UnusableAudience => HintTrust::Untrusted,
    }
}

#[must_use]
pub fn trust_parts(
    hint_signature: &HintSignature,
    algorithm_match: &AlgorithmMatch,
    key_match: &KeyMatch,
    issuer_match: &IssuerMatch,
    subject_presence: &SubjectPresence,
    hint_audience: &HintAudience,
) -> HintTrust {
    match hint_signature {
        HintSignature::SignatureVerified => match algorithm_match {
            AlgorithmMatch::ExpectedAlgorithm => match key_match {
                KeyMatch::OwnKey => match issuer_match {
                    IssuerMatch::OwnIssuer => match subject_presence {
                        SubjectPresence::WithSubject => trust_audience(hint_audience),
                        SubjectPresence::WithoutSubject => HintTrust::Untrusted,
                    },
                    IssuerMatch::OtherIssuer => HintTrust::Untrusted,
                },
                KeyMatch::OtherKey => HintTrust::Untrusted,
            },
            AlgorithmMatch::OtherAlgorithm => HintTrust::Untrusted,
        },
        HintSignature::SignatureUnverified => HintTrust::Untrusted,
    }
}

#[must_use]
pub fn trust_claims(hint_claims: &HintClaims) -> HintTrust {
    trust_parts(
        &hint_claims.signature,
        &hint_claims.algorithm,
        &hint_claims.key,
        &hint_claims.issuer,
        &hint_claims.subject,
        &hint_claims.audience,
    )
}

#[must_use]
pub fn trust_hint(logout_hint: &LogoutHint) -> HintTrust {
    match logout_hint {
        LogoutHint::NoHint => HintTrust::NamesNobody,
        LogoutHint::UnreadableHint => HintTrust::Untrusted,
        LogoutHint::ReadableHint(hint_claims) => trust_claims(hint_claims),
    }
}

#[must_use]
pub fn match_asked(asked_client: &AskedClient, client: &ClientId) -> ClientMatch {
    match asked_client {
        AskedClient::ClientOmitted => ClientMatch::SameClient,
        AskedClient::ClientAsked(client2) => match_client(client2, client),
    }
}

#[must_use]
pub fn depart_unnamed(client_match: &ClientMatch, return_uri: &ReturnUri) -> DepartureCheck {
    match client_match {
        ClientMatch::SameClient => match return_uri {
            ReturnUri::ReturnUriAbsent => DepartureCheck::DepartureAllowed(Departure::Stays),
            ReturnUri::ReturnUriRegistered => DepartureCheck::DepartureAllowed(Departure::Stays),
            ReturnUri::ReturnUriUnregistered => DepartureCheck::DepartureRefused,
        },
        ClientMatch::DifferentClient => DepartureCheck::DepartureRefused,
    }
}

#[must_use]
pub fn depart_registered(client_match: &ClientMatch, client: &ClientId) -> DepartureCheck {
    match client_match {
        ClientMatch::SameClient => {
            DepartureCheck::DepartureAllowed(Departure::ReturnsTo(client.clone()))
        }
        ClientMatch::DifferentClient => DepartureCheck::DepartureRefused,
    }
}

#[must_use]
pub fn depart_named(
    client_match1: &ClientMatch,
    client_match2: &ClientMatch,
    client: &ClientId,
    return_uri: &ReturnUri,
) -> DepartureCheck {
    match client_match1 {
        ClientMatch::SameClient => match return_uri {
            ReturnUri::ReturnUriAbsent => DepartureCheck::DepartureAllowed(Departure::Stays),
            ReturnUri::ReturnUriRegistered => depart_registered(client_match2, client),
            ReturnUri::ReturnUriUnregistered => DepartureCheck::DepartureRefused,
        },
        ClientMatch::DifferentClient => DepartureCheck::DepartureRefused,
    }
}

#[must_use]
pub fn depart(hint_trust: &HintTrust, departure_request: &DepartureRequest) -> DepartureCheck {
    match hint_trust {
        HintTrust::NamesNobody => depart_unnamed(
            &match_asked(&departure_request.asked, &departure_request.registered),
            &departure_request.uri,
        ),
        HintTrust::NamesClient(client) => depart_named(
            &match_asked(&departure_request.asked, client),
            &match_client(client, &departure_request.registered),
            client,
            &departure_request.uri,
        ),
        HintTrust::Untrusted => DepartureCheck::DepartureRefused,
    }
}

#[must_use]
pub fn choose_departure(departure_request: &DepartureRequest) -> DepartureCheck {
    depart(&trust_hint(&departure_request.hint), departure_request)
}

#[must_use]
pub fn prompt_asked(demand1: &Demand, demand2: &Demand) -> Prompt {
    match demand1 {
        Demand::Demanded => Prompt::AskSignIn,
        Demand::Undemanded => match demand2 {
            Demand::Demanded => Prompt::AskConsent,
            Demand::Undemanded => Prompt::AskNothing,
        },
    }
}

#[must_use]
pub fn read_alone(demand1: &Demand, demand2: &Demand, demand3: &Demand) -> PromptReading {
    match demand1 {
        Demand::Demanded => PromptReading::PromptConflict,
        Demand::Undemanded => match demand2 {
            Demand::Demanded => PromptReading::PromptConflict,
            Demand::Undemanded => match demand3 {
                Demand::Demanded => PromptReading::PromptConflict,
                Demand::Undemanded => PromptReading::PromptRead(Prompt::Silent),
            },
        },
    }
}

#[must_use]
pub fn read_prompt(
    demand1: &Demand,
    demand2: &Demand,
    demand3: &Demand,
    demand4: &Demand,
) -> PromptReading {
    match demand1 {
        Demand::Demanded => read_alone(demand2, demand3, demand4),
        Demand::Undemanded => PromptReading::PromptRead(prompt_asked(demand3, demand4)),
    }
}

#[must_use]
pub fn match_expected(expected_user: &ExpectedUser, user: &UserId) -> NumberMatch {
    match expected_user {
        ExpectedUser::Anyone => NumberMatch::NumbersMatch,
        ExpectedUser::OnlyUser(user2) => match_number(user2, user),
    }
}

pub fn within_age(
    timeliness: &Timeliness,
    current_time1: &Time,
    current_time2: &Time,
    duration: &Duration,
) -> Result<Timeliness, TimeOverflow> {
    Ok(both_in_time(
        timeliness,
        &timeliness_at(current_time1, &next_time(&time_after(current_time2, duration)?)?),
    ))
}

pub fn recency(
    current_time1: &Time,
    current_time2: &Time,
    age_limit: &AgeLimit,
) -> Result<Timeliness, TimeOverflow> {
    match age_limit {
        AgeLimit::AnyAge => Ok(Timeliness::InTime),
        AgeLimit::AtMost(duration) => within_age(
            &timeliness_at(current_time2, &time_after(current_time2, duration)?),
            current_time1,
            current_time2,
            duration,
        ),
    }
}

#[must_use]
pub fn reuse_matching(number_match: &NumberMatch, session_record: &SessionRecord) -> Reuse {
    match number_match {
        NumberMatch::NumbersMatch => Reuse::Reusable(session_record.clone()),
        NumberMatch::NumbersDiffer => Reuse::NotReusable,
    }
}

#[must_use]
pub fn reuse_recent(
    timeliness: &Timeliness,
    expected_user: &ExpectedUser,
    session_record: &SessionRecord,
) -> Reuse {
    match timeliness {
        Timeliness::InTime => {
            reuse_matching(&match_expected(expected_user, &session_record.user), session_record)
        }
        Timeliness::Expired => Reuse::NotReusable,
    }
}

pub fn reuse_of(
    current_time: &Time,
    presence: &Presence,
    age_limit: &AgeLimit,
    expected_user: &ExpectedUser,
) -> Result<Reuse, TimeOverflow> {
    match presence {
        Presence::Nobody => Ok(Reuse::NotReusable),
        Presence::SignedIn(session_record) => Ok(reuse_recent(
            &recency(current_time, &session_record.signed_in_at, age_limit)?,
            expected_user,
            session_record,
        )),
    }
}

#[must_use]
pub fn silent_consented(consent_mark: &ConsentMark, session_record: &SessionRecord) -> Step {
    match consent_mark {
        ConsentMark::NotConsented => Step::ConsentRequired,
        ConsentMark::Consented => Step::Proceed(session_record.clone()),
    }
}

#[must_use]
pub fn silent_step(reuse: &Reuse, client: &ClientId) -> Step {
    match reuse {
        Reuse::NotReusable => Step::SignInRequired,
        Reuse::Reusable(session_record) => silent_consented(
            &session_record_consents_at(&session_record.consents, client),
            session_record,
        ),
    }
}

#[must_use]
pub fn consent_step(reuse: &Reuse) -> Step {
    match reuse {
        Reuse::NotReusable => Step::DemandSignIn,
        Reuse::Reusable(session_record) => Step::DemandConsent(session_record.clone()),
    }
}

#[must_use]
pub fn nothing_consented(consent_mark: &ConsentMark, session_record: &SessionRecord) -> Step {
    match consent_mark {
        ConsentMark::NotConsented => Step::DemandConsent(session_record.clone()),
        ConsentMark::Consented => Step::Proceed(session_record.clone()),
    }
}

#[must_use]
pub fn nothing_step(reuse: &Reuse, client: &ClientId) -> Step {
    match reuse {
        Reuse::NotReusable => Step::DemandSignIn,
        Reuse::Reusable(session_record) => nothing_consented(
            &session_record_consents_at(&session_record.consents, client),
            session_record,
        ),
    }
}

#[must_use]
pub fn choose_step(prompt: &Prompt, reuse: &Reuse, client: &ClientId) -> Step {
    match prompt {
        Prompt::Silent => silent_step(reuse, client),
        Prompt::AskSignIn => Step::DemandSignIn,
        Prompt::AskConsent => consent_step(reuse),
        Prompt::AskNothing => nothing_step(reuse, client),
    }
}

#[must_use]
pub fn initial_login() -> LoginState {
    LoginState { sessions: BTreeMap::new(), logins: BTreeMap::new(), bindings: BTreeMap::new() }
}

#[must_use]
pub fn no_effect() -> LoginEffect {
    LoginEffect {
        session: SessionChange::SessionUnchanged,
        first: Closing::ClosesNothing,
        second: Closing::ClosesNothing,
        login: LoginChange::LoginUnchanged,
        binding: BindingChange::CodeUnbound,
    }
}

#[must_use]
pub fn unchanged_with(login_reply: &LoginReply) -> LoginVerdict {
    LoginVerdict {
        reply: *login_reply,
        effect: LoginEffect {
            session: SessionChange::SessionUnchanged,
            first: Closing::ClosesNothing,
            second: Closing::ClosesNothing,
            login: LoginChange::LoginUnchanged,
            binding: BindingChange::CodeUnbound,
        },
    }
}

#[must_use]
pub fn when_login_free(login_slot: &LoginSlot, login_verdict: &LoginVerdict) -> LoginVerdict {
    match login_slot {
        LoginSlot::NoLogin => login_verdict.clone(),
        LoginSlot::LoginOf(_) => unchanged_with(&LoginReply::NumberInUse),
    }
}

#[must_use]
pub fn when_code_free(binding_slot: &BindingSlot, login_verdict: &LoginVerdict) -> LoginVerdict {
    match binding_slot {
        BindingSlot::NoBinding => login_verdict.clone(),
        BindingSlot::BoundTo(_) => unchanged_with(&LoginReply::NumberInUse),
    }
}

pub fn new_login(
    current_time: &Time,
    session_limits: &SessionLimits,
    login_request: &LoginRequest,
    login_progress: &LoginProgress,
) -> Result<LoginRecord, TimeOverflow> {
    Ok(LoginRecord {
        browser: login_request.browser.clone(),
        client: login_request.client.clone(),
        expires_at: time_after(current_time, &session_limits.login_lifetime)?,
        expected: login_request.expected.clone(),
        opened: OpenedSession::NoneOpened,
        progress: login_progress.clone(),
    })
}

pub fn ask_user(
    current_time: &Time,
    session_limits: &SessionLimits,
    login_request: &LoginRequest,
) -> Result<LoginVerdict, TimeOverflow> {
    Ok(LoginVerdict {
        reply: LoginReply::SignInPage,
        effect: LoginEffect {
            session: SessionChange::SessionUnchanged,
            first: Closing::ClosesNothing,
            second: Closing::ClosesNothing,
            login: LoginChange::LoginStored(StoredLogin {
                login: login_request.login.clone(),
                record: new_login(
                    current_time,
                    session_limits,
                    login_request,
                    &LoginProgress::AwaitingUser,
                )?,
            }),
            binding: BindingChange::CodeUnbound,
        },
    })
}

pub fn ask_agreement(
    current_time: &Time,
    session_limits: &SessionLimits,
    login_request: &LoginRequest,
    session_record: &SessionRecord,
) -> Result<LoginVerdict, TimeOverflow> {
    Ok(LoginVerdict {
        reply: LoginReply::ConsentPage,
        effect: LoginEffect {
            session: SessionChange::SessionStored(StoredSession {
                session: login_request.session.clone(),
                record: touch_session(current_time, session_limits, session_record)?,
            }),
            first: Closing::ClosesNothing,
            second: Closing::ClosesNothing,
            login: LoginChange::LoginStored(StoredLogin {
                login: login_request.login.clone(),
                record: new_login(
                    current_time,
                    session_limits,
                    login_request,
                    &LoginProgress::AwaitingConsent(SignInMark {
                        user: session_record.user.clone(),
                        at: session_record.signed_in_at,
                    }),
                )?,
            }),
            binding: BindingChange::CodeUnbound,
        },
    })
}

pub fn issue_directly(
    current_time: &Time,
    session_limits: &SessionLimits,
    login_request: &LoginRequest,
    session_record: &SessionRecord,
) -> Result<LoginVerdict, TimeOverflow> {
    Ok(LoginVerdict {
        reply: LoginReply::CodeAllowed,
        effect: LoginEffect {
            session: SessionChange::SessionStored(StoredSession {
                session: login_request.session.clone(),
                record: touch_session(current_time, session_limits, session_record)?,
            }),
            first: Closing::ClosesNothing,
            second: Closing::ClosesNothing,
            login: LoginChange::LoginUnchanged,
            binding: BindingChange::CodeBound(StoredBinding {
                code: login_request.code.clone(),
                record: CodeBinding {
                    client: login_request.client.clone(),
                    user: session_record.user.clone(),
                    session: login_request.session.clone(),
                    signed_in_at: session_record.signed_in_at,
                },
            }),
        },
    })
}

pub fn decide_request(
    step: &Step,
    current_time: &Time,
    session_limits: &SessionLimits,
    login_request: &LoginRequest,
    login_slot: &LoginSlot,
    binding_slot: &BindingSlot,
) -> Result<LoginVerdict, TimeOverflow> {
    match step {
        Step::DemandSignIn => {
            Ok(when_login_free(login_slot, &ask_user(current_time, session_limits, login_request)?))
        }
        Step::DemandConsent(session_record) => Ok(when_login_free(
            login_slot,
            &ask_agreement(current_time, session_limits, login_request, session_record)?,
        )),
        Step::Proceed(session_record2) => Ok(when_code_free(
            binding_slot,
            &issue_directly(current_time, session_limits, login_request, session_record2)?,
        )),
        Step::SignInRequired => Ok(unchanged_with(&LoginReply::LoginRequired)),
        Step::ConsentRequired => Ok(unchanged_with(&LoginReply::ConsentNeeded)),
    }
}

pub fn request_at(
    current_time: &Time,
    login_state: &LoginState,
    session_limits: &SessionLimits,
    login_request: &LoginRequest,
) -> Result<LoginVerdict, TimeOverflow> {
    decide_request(
        &choose_step(
            &login_request.prompt,
            &reuse_of(
                current_time,
                &presence_at(
                    current_time,
                    &login_request.proof,
                    &login_state_sessions_at(&login_state.sessions, &login_request.session),
                ),
                &login_request.age,
                &login_request.expected,
            )?,
            &login_request.client,
        ),
        current_time,
        session_limits,
        login_request,
        &login_state_logins_at(&login_state.logins, &login_request.login),
        &login_state_bindings_at(&login_state.bindings, &login_request.code),
    )
}

#[must_use]
pub fn moved_login(
    login_record: &LoginRecord,
    opened_session: &OpenedSession,
    login_progress: &LoginProgress,
) -> LoginRecord {
    LoginRecord {
        browser: login_record.browser.clone(),
        client: login_record.client.clone(),
        expires_at: login_record.expires_at,
        expected: login_record.expected.clone(),
        opened: opened_session.clone(),
        progress: login_progress.clone(),
    }
}

#[must_use]
pub fn guarded_login(
    number_match: &NumberMatch,
    timeliness: &Timeliness,
    login_verdict: &LoginVerdict,
) -> LoginVerdict {
    match number_match {
        NumberMatch::NumbersMatch => match timeliness {
            Timeliness::InTime => login_verdict.clone(),
            Timeliness::Expired => unchanged_with(&LoginReply::StaleLogin),
        },
        NumberMatch::NumbersDiffer => unchanged_with(&LoginReply::StaleLogin),
    }
}

#[must_use]
pub fn slot_standing(session_slot: &SessionSlot) -> FlowStanding {
    match session_slot {
        SessionSlot::NoSession => FlowStanding::FlowOver,
        SessionSlot::SessionRunning(_) => FlowStanding::FlowOpen,
        SessionSlot::SessionFinished => FlowStanding::FlowOver,
    }
}

#[must_use]
pub fn standing_of(opened_session: &OpenedSession, login_state: &LoginState) -> FlowStanding {
    match opened_session {
        OpenedSession::NoneOpened => FlowStanding::FlowOpen,
        OpenedSession::OpenedAs(session) => {
            slot_standing(&login_state_sessions_at(&login_state.sessions, session))
        }
    }
}

#[must_use]
pub fn unless_over(flow_standing: &FlowStanding, login_verdict: &LoginVerdict) -> LoginVerdict {
    match flow_standing {
        FlowStanding::FlowOpen => login_verdict.clone(),
        FlowStanding::FlowOver => unchanged_with(&LoginReply::StaleLogin),
    }
}

pub fn placing_of(
    current_time: &Time,
    session_limits: &SessionLimits,
    user: &UserId,
    login_state: &LoginState,
    opened_session: &OpenedSession,
    sign_in_request: &SignInRequest,
) -> Result<Placing, TimeOverflow> {
    Ok(Placing {
        before: login_state.clone(),
        current: presented_slot(
            &sign_in_request.proof,
            &login_state_sessions_at(&login_state.sessions, &sign_in_request.session),
        ),
        cookie: sign_in_request.session.clone(),
        candidate: sign_in_request.candidate.clone(),
        spare: sign_in_request.spare.clone(),
        opening: start_session(current_time, session_limits, user)?,
        earlier: opened_session.clone(),
        now: *current_time,
    })
}

#[must_use]
pub fn stored_at(session: &SessionId, session_record: &SessionRecord) -> Target {
    Target::TargetAt(Targeted {
        number: session.clone(),
        session: SessionChange::SessionStored(
            StoredSession { session: session.clone(), record: session_record.clone() },
        ),
    })
}

#[must_use]
pub fn open_spare(session_slot: &SessionSlot, placing: &Placing) -> Target {
    match session_slot {
        SessionSlot::NoSession => stored_at(&placing.spare, &placing.opening),
        SessionSlot::SessionRunning(_) => Target::NoTarget,
        SessionSlot::SessionFinished => Target::NoTarget,
    }
}

#[must_use]
pub fn open_candidate(session_slot: &SessionSlot, placing: &Placing) -> Target {
    match session_slot {
        SessionSlot::NoSession => stored_at(&placing.candidate, &placing.opening),
        SessionSlot::SessionRunning(_) => {
            open_spare(&login_state_sessions_at(&placing.before.sessions, &placing.spare), placing)
        }
        SessionSlot::SessionFinished => {
            open_spare(&login_state_sessions_at(&placing.before.sessions, &placing.spare), placing)
        }
    }
}

#[must_use]
pub fn open_new(placing: &Placing) -> Target {
    open_candidate(&login_state_sessions_at(&placing.before.sessions, &placing.candidate), placing)
}

#[must_use]
pub fn enter_live(timeliness: &Timeliness, placing: &Placing) -> Target {
    match timeliness {
        Timeliness::InTime => stored_at(&placing.cookie, &placing.opening),
        Timeliness::Expired => open_new(placing),
    }
}

#[must_use]
pub fn enter_matching(
    number_match: &NumberMatch,
    session_record: &SessionRecord,
    placing: &Placing,
) -> Target {
    match number_match {
        NumberMatch::NumbersMatch => {
            enter_live(&session_standing(&placing.now, session_record), placing)
        }
        NumberMatch::NumbersDiffer => open_new(placing),
    }
}

#[must_use]
pub fn enter_current(session_slot: &SessionSlot, placing: &Placing) -> Target {
    match session_slot {
        SessionSlot::NoSession => open_new(placing),
        SessionSlot::SessionRunning(session_record) => enter_matching(
            &match_number(&session_record.user, &placing.opening.user),
            session_record,
            placing,
        ),
        SessionSlot::SessionFinished => open_new(placing),
    }
}

#[must_use]
pub fn enter_session(placing: &Placing) -> Target {
    enter_current(&placing.current, placing)
}

#[must_use]
pub fn kept_at(session: &SessionId) -> Target {
    Target::TargetAt(Targeted { number: session.clone(), session: SessionChange::SessionUnchanged })
}

#[must_use]
pub fn keep_number(
    number_match1: &NumberMatch,
    number_match2: &NumberMatch,
    number_match3: &NumberMatch,
    session: &SessionId,
    placing: &Placing,
) -> Target {
    match number_match1 {
        NumberMatch::NumbersMatch => kept_at(session),
        NumberMatch::NumbersDiffer => match number_match2 {
            NumberMatch::NumbersMatch => kept_at(session),
            NumberMatch::NumbersDiffer => match number_match3 {
                NumberMatch::NumbersMatch => kept_at(session),
                NumberMatch::NumbersDiffer => enter_session(placing),
            },
        },
    }
}

#[must_use]
pub fn keep_live(timeliness: &Timeliness, session: &SessionId, placing: &Placing) -> Target {
    match timeliness {
        Timeliness::InTime => keep_number(
            &match_number(session, &placing.cookie),
            &match_number(session, &placing.candidate),
            &match_number(session, &placing.spare),
            session,
            placing,
        ),
        Timeliness::Expired => enter_session(placing),
    }
}

#[must_use]
pub fn keep_matching(
    number_match: &NumberMatch,
    session_record: &SessionRecord,
    session: &SessionId,
    placing: &Placing,
) -> Target {
    match number_match {
        NumberMatch::NumbersMatch => {
            keep_live(&session_standing(&placing.now, session_record), session, placing)
        }
        NumberMatch::NumbersDiffer => enter_session(placing),
    }
}

#[must_use]
pub fn keep_slot(session_slot: &SessionSlot, session: &SessionId, placing: &Placing) -> Target {
    match session_slot {
        SessionSlot::NoSession => enter_session(placing),
        SessionSlot::SessionRunning(session_record) => keep_matching(
            &match_number(&session_record.user, &placing.opening.user),
            session_record,
            session,
            placing,
        ),
        SessionSlot::SessionFinished => enter_session(placing),
    }
}

#[must_use]
pub fn keep_opened(opened_session: &OpenedSession, placing: &Placing) -> Target {
    match opened_session {
        OpenedSession::NoneOpened => enter_session(placing),
        OpenedSession::OpenedAs(session) => {
            keep_slot(&login_state_sessions_at(&placing.before.sessions, session), session, placing)
        }
    }
}

#[must_use]
pub fn keep_session(placing: &Placing) -> Target {
    keep_opened(&placing.earlier, placing)
}

#[must_use]
pub fn closing_unless(number_match: &NumberMatch, session: &SessionId) -> Closing {
    match number_match {
        NumberMatch::NumbersMatch => Closing::ClosesNothing,
        NumberMatch::NumbersDiffer => Closing::ClosesSession(session.clone()),
    }
}

#[must_use]
pub fn close_earlier(opened_session: &OpenedSession, session: &SessionId) -> Closing {
    match opened_session {
        OpenedSession::NoneOpened => Closing::ClosesNothing,
        OpenedSession::OpenedAs(session2) => {
            closing_unless(&match_number(session2, session), session2)
        }
    }
}

#[must_use]
pub fn close_cookie(
    session_slot: &SessionSlot,
    session1: &SessionId,
    session2: &SessionId,
) -> Closing {
    match session_slot {
        SessionSlot::NoSession => Closing::ClosesNothing,
        SessionSlot::SessionRunning(_) => {
            closing_unless(&match_number(session1, session2), session1)
        }
        SessionSlot::SessionFinished => Closing::ClosesNothing,
    }
}

#[must_use]
pub fn settle(target: &Target, placing: &Placing) -> Placement {
    match target {
        Target::NoTarget => Placement::NotPlaced,
        Target::TargetAt(targeted) => Placement::Placed(PlacedSession {
            number: targeted.number.clone(),
            session: targeted.session.clone(),
            first: close_earlier(&placing.earlier, &targeted.number),
            second: close_cookie(&placing.current, &placing.cookie, &targeted.number),
        }),
    }
}

#[must_use]
pub fn admitted(
    placement: &Placement,
    login: &LoginId,
    login_record: &LoginRecord,
    login_progress: &LoginProgress,
) -> LoginVerdict {
    match placement {
        Placement::NotPlaced => unchanged_with(&LoginReply::NumberInUse),
        Placement::Placed(placed_session) => LoginVerdict {
            reply: LoginReply::ConsentPage,
            effect: LoginEffect {
                session: placed_session.session.clone(),
                first: placed_session.first.clone(),
                second: placed_session.second.clone(),
                login: LoginChange::LoginStored(StoredLogin {
                    login: login.clone(),
                    record: moved_login(
                        login_record,
                        &OpenedSession::OpenedAs(placed_session.number.clone()),
                        login_progress,
                    ),
                }),
                binding: BindingChange::CodeUnbound,
            },
        },
    }
}

#[must_use]
pub fn turned_away(
    placement: &Placement,
    login: &LoginId,
    login_record: &LoginRecord,
) -> LoginVerdict {
    match placement {
        Placement::NotPlaced => unchanged_with(&LoginReply::NumberInUse),
        Placement::Placed(placed_session) => LoginVerdict {
            reply: LoginReply::LoginRequired,
            effect: LoginEffect {
                session: placed_session.session.clone(),
                first: placed_session.first.clone(),
                second: placed_session.second.clone(),
                login: LoginChange::LoginStored(StoredLogin {
                    login: login.clone(),
                    record: moved_login(
                        login_record,
                        &OpenedSession::OpenedAs(placed_session.number.clone()),
                        &LoginProgress::LoginDone,
                    ),
                }),
                binding: BindingChange::CodeUnbound,
            },
        },
    }
}

#[must_use]
pub fn expected_sign_in(
    number_match: &NumberMatch,
    placement: &Placement,
    current_time: &Time,
    user: &UserId,
    login: &LoginId,
    login_record: &LoginRecord,
) -> LoginVerdict {
    match number_match {
        NumberMatch::NumbersMatch => admitted(
            placement,
            login,
            login_record,
            &LoginProgress::AwaitingConsent(SignInMark { user: user.clone(), at: *current_time }),
        ),
        NumberMatch::NumbersDiffer => turned_away(placement, login, login_record),
    }
}

pub fn first_sign_in(
    password_result: &PasswordResult,
    current_time: &Time,
    session_limits: &SessionLimits,
    login_state: &LoginState,
    sign_in_request: &SignInRequest,
    login_record: &LoginRecord,
) -> Result<LoginVerdict, TimeOverflow> {
    match password_result {
        PasswordResult::PasswordWrong => Ok(unchanged_with(&LoginReply::WrongPassword)),
        PasswordResult::PasswordOf(user) => {
            let session_slot = presented_slot(
                &sign_in_request.proof,
                &login_state_sessions_at(&login_state.sessions, &sign_in_request.session),
            );
            let target = match &session_slot {
                SessionSlot::NoSession => {
                    let session_slot2 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                    match &session_slot2 {
                        SessionSlot::NoSession => stored_at(
                            &sign_in_request.candidate,
                            &start_session(current_time, session_limits, user)?,
                        ),
                        SessionSlot::SessionRunning(_) => {
                            let session_slot3 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                            match &session_slot3 {
                                SessionSlot::NoSession => stored_at(
                                    &sign_in_request.spare,
                                    &start_session(current_time, session_limits, user)?,
                                ),
                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                SessionSlot::SessionFinished => Target::NoTarget,
                            }
                        }
                        SessionSlot::SessionFinished => {
                            let session_slot4 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                            match &session_slot4 {
                                SessionSlot::NoSession => stored_at(
                                    &sign_in_request.spare,
                                    &start_session(current_time, session_limits, user)?,
                                ),
                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                SessionSlot::SessionFinished => Target::NoTarget,
                            }
                        }
                    }
                }
                SessionSlot::SessionRunning(session_record) => {
                    let number_match = match_number(&session_record.user, user);
                    match number_match {
                        NumberMatch::NumbersMatch => {
                            let timeliness = session_standing(current_time, session_record);
                            match timeliness {
                                Timeliness::InTime => stored_at(
                                    &sign_in_request.session,
                                    &start_session(current_time, session_limits, user)?,
                                ),
                                Timeliness::Expired => {
                                    let session_slot5 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                                    match &session_slot5 {
                                        SessionSlot::NoSession => stored_at(
                                            &sign_in_request.candidate,
                                            &start_session(current_time, session_limits, user)?,
                                        ),
                                        SessionSlot::SessionRunning(_) => {
                                            let session_slot6 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                            match &session_slot6 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.spare,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                SessionSlot::SessionFinished => Target::NoTarget,
                                            }
                                        }
                                        SessionSlot::SessionFinished => {
                                            let session_slot7 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                            match &session_slot7 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.spare,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                SessionSlot::SessionFinished => Target::NoTarget,
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        NumberMatch::NumbersDiffer => {
                            let session_slot8 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                            match &session_slot8 {
                                SessionSlot::NoSession => stored_at(
                                    &sign_in_request.candidate,
                                    &start_session(current_time, session_limits, user)?,
                                ),
                                SessionSlot::SessionRunning(_) => {
                                    let session_slot9 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                    match &session_slot9 {
                                        SessionSlot::NoSession => stored_at(
                                            &sign_in_request.spare,
                                            &start_session(current_time, session_limits, user)?,
                                        ),
                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                        SessionSlot::SessionFinished => Target::NoTarget,
                                    }
                                }
                                SessionSlot::SessionFinished => {
                                    let session_slot10 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                    match &session_slot10 {
                                        SessionSlot::NoSession => stored_at(
                                            &sign_in_request.spare,
                                            &start_session(current_time, session_limits, user)?,
                                        ),
                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                        SessionSlot::SessionFinished => Target::NoTarget,
                                    }
                                }
                            }
                        }
                    }
                }
                SessionSlot::SessionFinished => {
                    let session_slot11 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                    match &session_slot11 {
                        SessionSlot::NoSession => stored_at(
                            &sign_in_request.candidate,
                            &start_session(current_time, session_limits, user)?,
                        ),
                        SessionSlot::SessionRunning(_) => {
                            let session_slot12 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                            match &session_slot12 {
                                SessionSlot::NoSession => stored_at(
                                    &sign_in_request.spare,
                                    &start_session(current_time, session_limits, user)?,
                                ),
                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                SessionSlot::SessionFinished => Target::NoTarget,
                            }
                        }
                        SessionSlot::SessionFinished => {
                            let session_slot13 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                            match &session_slot13 {
                                SessionSlot::NoSession => stored_at(
                                    &sign_in_request.spare,
                                    &start_session(current_time, session_limits, user)?,
                                ),
                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                SessionSlot::SessionFinished => Target::NoTarget,
                            }
                        }
                    }
                }
            };
            let placement = match &target {
                Target::NoTarget => Placement::NotPlaced,
                Target::TargetAt(targeted) => Placement::Placed(PlacedSession {
                    number: targeted.number.clone(),
                    session: targeted.session.clone(),
                    first: close_earlier(&login_record.opened, &targeted.number),
                    second: close_cookie(
                        &presented_slot(
                            &sign_in_request.proof,
                            &login_state_sessions_at(&login_state.sessions, &sign_in_request.session),
                        ),
                        &sign_in_request.session,
                        &targeted.number,
                    ),
                }),
            };
            Ok(expected_sign_in(
                &match_expected(&login_record.expected, user),
                &placement,
                current_time,
                user,
                &sign_in_request.login,
                login_record,
            ))
        }
    }
}

#[must_use]
pub fn same_user_sign_in(
    number_match: &NumberMatch,
    placement: &Placement,
    login: &LoginId,
    login_record: &LoginRecord,
    sign_in_mark: &SignInMark,
) -> LoginVerdict {
    match number_match {
        NumberMatch::NumbersMatch => admitted(
            placement,
            login,
            login_record,
            &LoginProgress::AwaitingConsent(sign_in_mark.clone()),
        ),
        NumberMatch::NumbersDiffer => unchanged_with(&LoginReply::StaleLogin),
    }
}

pub fn resent_sign_in(
    password_result: &PasswordResult,
    current_time: &Time,
    session_limits: &SessionLimits,
    login_state: &LoginState,
    sign_in_request: &SignInRequest,
    login_record: &LoginRecord,
    sign_in_mark: &SignInMark,
) -> Result<LoginVerdict, TimeOverflow> {
    match password_result {
        PasswordResult::PasswordWrong => Ok(unchanged_with(&LoginReply::StaleLogin)),
        PasswordResult::PasswordOf(user) => {
            let target = match &login_record.opened {
                OpenedSession::NoneOpened => {
                    let session_slot = presented_slot(
                        &sign_in_request.proof,
                        &login_state_sessions_at(&login_state.sessions, &sign_in_request.session),
                    );
                    match &session_slot {
                        SessionSlot::NoSession => {
                            let session_slot2 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                            match &session_slot2 {
                                SessionSlot::NoSession => stored_at(
                                    &sign_in_request.candidate,
                                    &start_session(current_time, session_limits, user)?,
                                ),
                                SessionSlot::SessionRunning(_) => {
                                    let session_slot3 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                    match &session_slot3 {
                                        SessionSlot::NoSession => stored_at(
                                            &sign_in_request.spare,
                                            &start_session(current_time, session_limits, user)?,
                                        ),
                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                        SessionSlot::SessionFinished => Target::NoTarget,
                                    }
                                }
                                SessionSlot::SessionFinished => {
                                    let session_slot4 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                    match &session_slot4 {
                                        SessionSlot::NoSession => stored_at(
                                            &sign_in_request.spare,
                                            &start_session(current_time, session_limits, user)?,
                                        ),
                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                        SessionSlot::SessionFinished => Target::NoTarget,
                                    }
                                }
                            }
                        }
                        SessionSlot::SessionRunning(session_record) => {
                            let number_match = match_number(&session_record.user, user);
                            match number_match {
                                NumberMatch::NumbersMatch => {
                                    let timeliness = session_standing(current_time, session_record);
                                    match timeliness {
                                        Timeliness::InTime => stored_at(
                                            &sign_in_request.session,
                                            &start_session(current_time, session_limits, user)?,
                                        ),
                                        Timeliness::Expired => {
                                            let session_slot5 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                                            match &session_slot5 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.candidate,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => {
                                                    let session_slot6 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                                    match &session_slot6 {
                                                        SessionSlot::NoSession => stored_at(
                                                            &sign_in_request.spare,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                    }
                                                }
                                                SessionSlot::SessionFinished => {
                                                    let session_slot7 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                                    match &session_slot7 {
                                                        SessionSlot::NoSession => stored_at(
                                                            &sign_in_request.spare,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                                NumberMatch::NumbersDiffer => {
                                    let session_slot8 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                                    match &session_slot8 {
                                        SessionSlot::NoSession => stored_at(
                                            &sign_in_request.candidate,
                                            &start_session(current_time, session_limits, user)?,
                                        ),
                                        SessionSlot::SessionRunning(_) => {
                                            let session_slot9 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                            match &session_slot9 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.spare,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                SessionSlot::SessionFinished => Target::NoTarget,
                                            }
                                        }
                                        SessionSlot::SessionFinished => {
                                            let session_slot10 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                            match &session_slot10 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.spare,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                SessionSlot::SessionFinished => Target::NoTarget,
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        SessionSlot::SessionFinished => {
                            let session_slot11 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                            match &session_slot11 {
                                SessionSlot::NoSession => stored_at(
                                    &sign_in_request.candidate,
                                    &start_session(current_time, session_limits, user)?,
                                ),
                                SessionSlot::SessionRunning(_) => {
                                    let session_slot12 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                    match &session_slot12 {
                                        SessionSlot::NoSession => stored_at(
                                            &sign_in_request.spare,
                                            &start_session(current_time, session_limits, user)?,
                                        ),
                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                        SessionSlot::SessionFinished => Target::NoTarget,
                                    }
                                }
                                SessionSlot::SessionFinished => {
                                    let session_slot13 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                    match &session_slot13 {
                                        SessionSlot::NoSession => stored_at(
                                            &sign_in_request.spare,
                                            &start_session(current_time, session_limits, user)?,
                                        ),
                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                        SessionSlot::SessionFinished => Target::NoTarget,
                                    }
                                }
                            }
                        }
                    }
                }
                OpenedSession::OpenedAs(session) => {
                    let session_slot14 = login_state_sessions_at(&login_state.sessions, session);
                    match &session_slot14 {
                        SessionSlot::NoSession => {
                            let session_slot15 = presented_slot(
                                &sign_in_request.proof,
                                &login_state_sessions_at(&login_state.sessions, &sign_in_request.session),
                            );
                            match &session_slot15 {
                                SessionSlot::NoSession => {
                                    let session_slot16 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                                    match &session_slot16 {
                                        SessionSlot::NoSession => stored_at(
                                            &sign_in_request.candidate,
                                            &start_session(current_time, session_limits, user)?,
                                        ),
                                        SessionSlot::SessionRunning(_) => {
                                            let session_slot17 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                            match &session_slot17 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.spare,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                SessionSlot::SessionFinished => Target::NoTarget,
                                            }
                                        }
                                        SessionSlot::SessionFinished => {
                                            let session_slot18 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                            match &session_slot18 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.spare,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                SessionSlot::SessionFinished => Target::NoTarget,
                                            }
                                        }
                                    }
                                }
                                SessionSlot::SessionRunning(session_record2) => {
                                    let number_match2 = match_number(&session_record2.user, user);
                                    match number_match2 {
                                        NumberMatch::NumbersMatch => {
                                            let timeliness2 = session_standing(current_time, session_record2);
                                            match timeliness2 {
                                                Timeliness::InTime => stored_at(
                                                    &sign_in_request.session,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                Timeliness::Expired => {
                                                    let session_slot19 = login_state_sessions_at(
                                                        &login_state.sessions,
                                                        &sign_in_request.candidate,
                                                    );
                                                    match &session_slot19 {
                                                        SessionSlot::NoSession => stored_at(
                                                            &sign_in_request.candidate,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        SessionSlot::SessionRunning(_) => {
                                                            let session_slot20 = login_state_sessions_at(
                                                                &login_state.sessions,
                                                                &sign_in_request.spare,
                                                            );
                                                            match &session_slot20 {
                                                                SessionSlot::NoSession => stored_at(
                                                                    &sign_in_request.spare,
                                                                    &start_session(current_time, session_limits, user)?,
                                                                ),
                                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                SessionSlot::SessionFinished => Target::NoTarget,
                                                            }
                                                        }
                                                        SessionSlot::SessionFinished => {
                                                            let session_slot21 = login_state_sessions_at(
                                                                &login_state.sessions,
                                                                &sign_in_request.spare,
                                                            );
                                                            match &session_slot21 {
                                                                SessionSlot::NoSession => stored_at(
                                                                    &sign_in_request.spare,
                                                                    &start_session(current_time, session_limits, user)?,
                                                                ),
                                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                SessionSlot::SessionFinished => Target::NoTarget,
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                        NumberMatch::NumbersDiffer => {
                                            let session_slot22 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                                            match &session_slot22 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.candidate,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => {
                                                    let session_slot23 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                                    match &session_slot23 {
                                                        SessionSlot::NoSession => stored_at(
                                                            &sign_in_request.spare,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                    }
                                                }
                                                SessionSlot::SessionFinished => {
                                                    let session_slot24 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                                    match &session_slot24 {
                                                        SessionSlot::NoSession => stored_at(
                                                            &sign_in_request.spare,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                                SessionSlot::SessionFinished => {
                                    let session_slot25 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                                    match &session_slot25 {
                                        SessionSlot::NoSession => stored_at(
                                            &sign_in_request.candidate,
                                            &start_session(current_time, session_limits, user)?,
                                        ),
                                        SessionSlot::SessionRunning(_) => {
                                            let session_slot26 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                            match &session_slot26 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.spare,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                SessionSlot::SessionFinished => Target::NoTarget,
                                            }
                                        }
                                        SessionSlot::SessionFinished => {
                                            let session_slot27 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                            match &session_slot27 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.spare,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                SessionSlot::SessionFinished => Target::NoTarget,
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        SessionSlot::SessionRunning(session_record3) => {
                            let number_match3 = match_number(&session_record3.user, user);
                            match number_match3 {
                                NumberMatch::NumbersMatch => {
                                    let timeliness3 = session_standing(current_time, session_record3);
                                    match timeliness3 {
                                        Timeliness::InTime => {
                                            let number_match4 = match_number(session, &sign_in_request.session);
                                            match number_match4 {
                                                NumberMatch::NumbersMatch => kept_at(session),
                                                NumberMatch::NumbersDiffer => {
                                                    let number_match5 = match_number(session, &sign_in_request.candidate);
                                                    match number_match5 {
                                                        NumberMatch::NumbersMatch => kept_at(session),
                                                        NumberMatch::NumbersDiffer => {
                                                            let number_match6 = match_number(session, &sign_in_request.spare);
                                                            match number_match6 {
                                                                NumberMatch::NumbersMatch => kept_at(session),
                                                                NumberMatch::NumbersDiffer => {
                                                                    let session_slot28 = presented_slot(
                                                                        &sign_in_request.proof,
                                                                        &login_state_sessions_at(
                                                                            &login_state.sessions,
                                                                            &sign_in_request.session,
                                                                        ),
                                                                    );
                                                                    match &session_slot28 {
                                                                        SessionSlot::NoSession => {
                                                                            let session_slot29 = login_state_sessions_at(
                                                                                &login_state.sessions,
                                                                                &sign_in_request.candidate,
                                                                            );
                                                                            match &session_slot29 {
                                                                                SessionSlot::NoSession => stored_at(
                                                                                    &sign_in_request.candidate,
                                                                                    &start_session(current_time, session_limits, user)?,
                                                                                ),
                                                                                SessionSlot::SessionRunning(_) => {
                                                                                    let session_slot30 = login_state_sessions_at(
                                                                                        &login_state.sessions,
                                                                                        &sign_in_request.spare,
                                                                                    );
                                                                                    match &session_slot30 {
                                                                                        SessionSlot::NoSession => stored_at(
                                                                                            &sign_in_request.spare,
                                                                                            &start_session(
                                                                                                current_time,
                                                                                                session_limits,
                                                                                                user,
                                                                                            )?,
                                                                                        ),
                                                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                                                    }
                                                                                }
                                                                                SessionSlot::SessionFinished => {
                                                                                    let session_slot31 = login_state_sessions_at(
                                                                                        &login_state.sessions,
                                                                                        &sign_in_request.spare,
                                                                                    );
                                                                                    match &session_slot31 {
                                                                                        SessionSlot::NoSession => stored_at(
                                                                                            &sign_in_request.spare,
                                                                                            &start_session(
                                                                                                current_time,
                                                                                                session_limits,
                                                                                                user,
                                                                                            )?,
                                                                                        ),
                                                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                                                    }
                                                                                }
                                                                            }
                                                                        }
                                                                        SessionSlot::SessionRunning(session_record4) => {
                                                                            let number_match7 = match_number(&session_record4.user, user);
                                                                            match number_match7 {
                                                                                NumberMatch::NumbersMatch => {
                                                                                    let timeliness4 = session_standing(current_time, session_record4);
                                                                                    match timeliness4 {
                                                                                        Timeliness::InTime => stored_at(
                                                                                            &sign_in_request.session,
                                                                                            &start_session(
                                                                                                current_time,
                                                                                                session_limits,
                                                                                                user,
                                                                                            )?,
                                                                                        ),
                                                                                        Timeliness::Expired => {
                                                                                            let session_slot32 = login_state_sessions_at(
                                                                                                &login_state.sessions,
                                                                                                &sign_in_request.candidate,
                                                                                            );
                                                                                            match &session_slot32 {
                                                                                                SessionSlot::NoSession => stored_at(
                                                                                                    &sign_in_request.candidate,
                                                                                                    &start_session(
                                                                                                        current_time,
                                                                                                        session_limits,
                                                                                                        user,
                                                                                                    )?,
                                                                                                ),
                                                                                                SessionSlot::SessionRunning(_) => {
                                                                                                    let session_slot33 = login_state_sessions_at(
                                                                                                        &login_state.sessions,
                                                                                                        &sign_in_request.spare,
                                                                                                    );
                                                                                                    match &session_slot33 {
                                                                                                        SessionSlot::NoSession => stored_at(
                                                                                                            &sign_in_request.spare,
                                                                                                            &start_session(
                                                                                                                current_time,
                                                                                                                session_limits,
                                                                                                                user,
                                                                                                            )?,
                                                                                                        ),
                                                                                                        SessionSlot::SessionRunning(_) => {
                                                                                                            Target::NoTarget
                                                                                                        }
                                                                                                        SessionSlot::SessionFinished => {
                                                                                                            Target::NoTarget
                                                                                                        }
                                                                                                    }
                                                                                                }
                                                                                                SessionSlot::SessionFinished => {
                                                                                                    let session_slot34 = login_state_sessions_at(
                                                                                                        &login_state.sessions,
                                                                                                        &sign_in_request.spare,
                                                                                                    );
                                                                                                    match &session_slot34 {
                                                                                                        SessionSlot::NoSession => stored_at(
                                                                                                            &sign_in_request.spare,
                                                                                                            &start_session(
                                                                                                                current_time,
                                                                                                                session_limits,
                                                                                                                user,
                                                                                                            )?,
                                                                                                        ),
                                                                                                        SessionSlot::SessionRunning(_) => {
                                                                                                            Target::NoTarget
                                                                                                        }
                                                                                                        SessionSlot::SessionFinished => {
                                                                                                            Target::NoTarget
                                                                                                        }
                                                                                                    }
                                                                                                }
                                                                                            }
                                                                                        }
                                                                                    }
                                                                                }
                                                                                NumberMatch::NumbersDiffer => {
                                                                                    let session_slot35 = login_state_sessions_at(
                                                                                        &login_state.sessions,
                                                                                        &sign_in_request.candidate,
                                                                                    );
                                                                                    match &session_slot35 {
                                                                                        SessionSlot::NoSession => stored_at(
                                                                                            &sign_in_request.candidate,
                                                                                            &start_session(
                                                                                                current_time,
                                                                                                session_limits,
                                                                                                user,
                                                                                            )?,
                                                                                        ),
                                                                                        SessionSlot::SessionRunning(_) => {
                                                                                            let session_slot36 = login_state_sessions_at(
                                                                                                &login_state.sessions,
                                                                                                &sign_in_request.spare,
                                                                                            );
                                                                                            match &session_slot36 {
                                                                                                SessionSlot::NoSession => stored_at(
                                                                                                    &sign_in_request.spare,
                                                                                                    &start_session(
                                                                                                        current_time,
                                                                                                        session_limits,
                                                                                                        user,
                                                                                                    )?,
                                                                                                ),
                                                                                                SessionSlot::SessionRunning(_) => {
                                                                                                    Target::NoTarget
                                                                                                }
                                                                                                SessionSlot::SessionFinished => {
                                                                                                    Target::NoTarget
                                                                                                }
                                                                                            }
                                                                                        }
                                                                                        SessionSlot::SessionFinished => {
                                                                                            let session_slot37 = login_state_sessions_at(
                                                                                                &login_state.sessions,
                                                                                                &sign_in_request.spare,
                                                                                            );
                                                                                            match &session_slot37 {
                                                                                                SessionSlot::NoSession => stored_at(
                                                                                                    &sign_in_request.spare,
                                                                                                    &start_session(
                                                                                                        current_time,
                                                                                                        session_limits,
                                                                                                        user,
                                                                                                    )?,
                                                                                                ),
                                                                                                SessionSlot::SessionRunning(_) => {
                                                                                                    Target::NoTarget
                                                                                                }
                                                                                                SessionSlot::SessionFinished => {
                                                                                                    Target::NoTarget
                                                                                                }
                                                                                            }
                                                                                        }
                                                                                    }
                                                                                }
                                                                            }
                                                                        }
                                                                        SessionSlot::SessionFinished => {
                                                                            let session_slot38 = login_state_sessions_at(
                                                                                &login_state.sessions,
                                                                                &sign_in_request.candidate,
                                                                            );
                                                                            match &session_slot38 {
                                                                                SessionSlot::NoSession => stored_at(
                                                                                    &sign_in_request.candidate,
                                                                                    &start_session(current_time, session_limits, user)?,
                                                                                ),
                                                                                SessionSlot::SessionRunning(_) => {
                                                                                    let session_slot39 = login_state_sessions_at(
                                                                                        &login_state.sessions,
                                                                                        &sign_in_request.spare,
                                                                                    );
                                                                                    match &session_slot39 {
                                                                                        SessionSlot::NoSession => stored_at(
                                                                                            &sign_in_request.spare,
                                                                                            &start_session(
                                                                                                current_time,
                                                                                                session_limits,
                                                                                                user,
                                                                                            )?,
                                                                                        ),
                                                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                                                    }
                                                                                }
                                                                                SessionSlot::SessionFinished => {
                                                                                    let session_slot40 = login_state_sessions_at(
                                                                                        &login_state.sessions,
                                                                                        &sign_in_request.spare,
                                                                                    );
                                                                                    match &session_slot40 {
                                                                                        SessionSlot::NoSession => stored_at(
                                                                                            &sign_in_request.spare,
                                                                                            &start_session(
                                                                                                current_time,
                                                                                                session_limits,
                                                                                                user,
                                                                                            )?,
                                                                                        ),
                                                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                                                    }
                                                                                }
                                                                            }
                                                                        }
                                                                    }
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                        Timeliness::Expired => {
                                            let session_slot41 = presented_slot(
                                                &sign_in_request.proof,
                                                &login_state_sessions_at(&login_state.sessions, &sign_in_request.session),
                                            );
                                            match &session_slot41 {
                                                SessionSlot::NoSession => {
                                                    let session_slot42 = login_state_sessions_at(
                                                        &login_state.sessions,
                                                        &sign_in_request.candidate,
                                                    );
                                                    match &session_slot42 {
                                                        SessionSlot::NoSession => stored_at(
                                                            &sign_in_request.candidate,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        SessionSlot::SessionRunning(_) => {
                                                            let session_slot43 = login_state_sessions_at(
                                                                &login_state.sessions,
                                                                &sign_in_request.spare,
                                                            );
                                                            match &session_slot43 {
                                                                SessionSlot::NoSession => stored_at(
                                                                    &sign_in_request.spare,
                                                                    &start_session(current_time, session_limits, user)?,
                                                                ),
                                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                SessionSlot::SessionFinished => Target::NoTarget,
                                                            }
                                                        }
                                                        SessionSlot::SessionFinished => {
                                                            let session_slot44 = login_state_sessions_at(
                                                                &login_state.sessions,
                                                                &sign_in_request.spare,
                                                            );
                                                            match &session_slot44 {
                                                                SessionSlot::NoSession => stored_at(
                                                                    &sign_in_request.spare,
                                                                    &start_session(current_time, session_limits, user)?,
                                                                ),
                                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                SessionSlot::SessionFinished => Target::NoTarget,
                                                            }
                                                        }
                                                    }
                                                }
                                                SessionSlot::SessionRunning(session_record5) => {
                                                    let number_match8 = match_number(&session_record5.user, user);
                                                    match number_match8 {
                                                        NumberMatch::NumbersMatch => {
                                                            let timeliness5 = session_standing(current_time, session_record5);
                                                            match timeliness5 {
                                                                Timeliness::InTime => stored_at(
                                                                    &sign_in_request.session,
                                                                    &start_session(current_time, session_limits, user)?,
                                                                ),
                                                                Timeliness::Expired => {
                                                                    let session_slot45 = login_state_sessions_at(
                                                                        &login_state.sessions,
                                                                        &sign_in_request.candidate,
                                                                    );
                                                                    match &session_slot45 {
                                                                        SessionSlot::NoSession => stored_at(
                                                                            &sign_in_request.candidate,
                                                                            &start_session(current_time, session_limits, user)?,
                                                                        ),
                                                                        SessionSlot::SessionRunning(_) => {
                                                                            let session_slot46 = login_state_sessions_at(
                                                                                &login_state.sessions,
                                                                                &sign_in_request.spare,
                                                                            );
                                                                            match &session_slot46 {
                                                                                SessionSlot::NoSession => stored_at(
                                                                                    &sign_in_request.spare,
                                                                                    &start_session(current_time, session_limits, user)?,
                                                                                ),
                                                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                                SessionSlot::SessionFinished => Target::NoTarget,
                                                                            }
                                                                        }
                                                                        SessionSlot::SessionFinished => {
                                                                            let session_slot47 = login_state_sessions_at(
                                                                                &login_state.sessions,
                                                                                &sign_in_request.spare,
                                                                            );
                                                                            match &session_slot47 {
                                                                                SessionSlot::NoSession => stored_at(
                                                                                    &sign_in_request.spare,
                                                                                    &start_session(current_time, session_limits, user)?,
                                                                                ),
                                                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                                SessionSlot::SessionFinished => Target::NoTarget,
                                                                            }
                                                                        }
                                                                    }
                                                                }
                                                            }
                                                        }
                                                        NumberMatch::NumbersDiffer => {
                                                            let session_slot48 = login_state_sessions_at(
                                                                &login_state.sessions,
                                                                &sign_in_request.candidate,
                                                            );
                                                            match &session_slot48 {
                                                                SessionSlot::NoSession => stored_at(
                                                                    &sign_in_request.candidate,
                                                                    &start_session(current_time, session_limits, user)?,
                                                                ),
                                                                SessionSlot::SessionRunning(_) => {
                                                                    let session_slot49 = login_state_sessions_at(
                                                                        &login_state.sessions,
                                                                        &sign_in_request.spare,
                                                                    );
                                                                    match &session_slot49 {
                                                                        SessionSlot::NoSession => stored_at(
                                                                            &sign_in_request.spare,
                                                                            &start_session(current_time, session_limits, user)?,
                                                                        ),
                                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                                    }
                                                                }
                                                                SessionSlot::SessionFinished => {
                                                                    let session_slot50 = login_state_sessions_at(
                                                                        &login_state.sessions,
                                                                        &sign_in_request.spare,
                                                                    );
                                                                    match &session_slot50 {
                                                                        SessionSlot::NoSession => stored_at(
                                                                            &sign_in_request.spare,
                                                                            &start_session(current_time, session_limits, user)?,
                                                                        ),
                                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                                    }
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                                SessionSlot::SessionFinished => {
                                                    let session_slot51 = login_state_sessions_at(
                                                        &login_state.sessions,
                                                        &sign_in_request.candidate,
                                                    );
                                                    match &session_slot51 {
                                                        SessionSlot::NoSession => stored_at(
                                                            &sign_in_request.candidate,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        SessionSlot::SessionRunning(_) => {
                                                            let session_slot52 = login_state_sessions_at(
                                                                &login_state.sessions,
                                                                &sign_in_request.spare,
                                                            );
                                                            match &session_slot52 {
                                                                SessionSlot::NoSession => stored_at(
                                                                    &sign_in_request.spare,
                                                                    &start_session(current_time, session_limits, user)?,
                                                                ),
                                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                SessionSlot::SessionFinished => Target::NoTarget,
                                                            }
                                                        }
                                                        SessionSlot::SessionFinished => {
                                                            let session_slot53 = login_state_sessions_at(
                                                                &login_state.sessions,
                                                                &sign_in_request.spare,
                                                            );
                                                            match &session_slot53 {
                                                                SessionSlot::NoSession => stored_at(
                                                                    &sign_in_request.spare,
                                                                    &start_session(current_time, session_limits, user)?,
                                                                ),
                                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                SessionSlot::SessionFinished => Target::NoTarget,
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                                NumberMatch::NumbersDiffer => {
                                    let session_slot54 = presented_slot(
                                        &sign_in_request.proof,
                                        &login_state_sessions_at(&login_state.sessions, &sign_in_request.session),
                                    );
                                    match &session_slot54 {
                                        SessionSlot::NoSession => {
                                            let session_slot55 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                                            match &session_slot55 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.candidate,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => {
                                                    let session_slot56 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                                    match &session_slot56 {
                                                        SessionSlot::NoSession => stored_at(
                                                            &sign_in_request.spare,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                    }
                                                }
                                                SessionSlot::SessionFinished => {
                                                    let session_slot57 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                                    match &session_slot57 {
                                                        SessionSlot::NoSession => stored_at(
                                                            &sign_in_request.spare,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                    }
                                                }
                                            }
                                        }
                                        SessionSlot::SessionRunning(session_record6) => {
                                            let number_match9 = match_number(&session_record6.user, user);
                                            match number_match9 {
                                                NumberMatch::NumbersMatch => {
                                                    let timeliness6 = session_standing(current_time, session_record6);
                                                    match timeliness6 {
                                                        Timeliness::InTime => stored_at(
                                                            &sign_in_request.session,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        Timeliness::Expired => {
                                                            let session_slot58 = login_state_sessions_at(
                                                                &login_state.sessions,
                                                                &sign_in_request.candidate,
                                                            );
                                                            match &session_slot58 {
                                                                SessionSlot::NoSession => stored_at(
                                                                    &sign_in_request.candidate,
                                                                    &start_session(current_time, session_limits, user)?,
                                                                ),
                                                                SessionSlot::SessionRunning(_) => {
                                                                    let session_slot59 = login_state_sessions_at(
                                                                        &login_state.sessions,
                                                                        &sign_in_request.spare,
                                                                    );
                                                                    match &session_slot59 {
                                                                        SessionSlot::NoSession => stored_at(
                                                                            &sign_in_request.spare,
                                                                            &start_session(current_time, session_limits, user)?,
                                                                        ),
                                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                                    }
                                                                }
                                                                SessionSlot::SessionFinished => {
                                                                    let session_slot60 = login_state_sessions_at(
                                                                        &login_state.sessions,
                                                                        &sign_in_request.spare,
                                                                    );
                                                                    match &session_slot60 {
                                                                        SessionSlot::NoSession => stored_at(
                                                                            &sign_in_request.spare,
                                                                            &start_session(current_time, session_limits, user)?,
                                                                        ),
                                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                                    }
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                                NumberMatch::NumbersDiffer => {
                                                    let session_slot61 = login_state_sessions_at(
                                                        &login_state.sessions,
                                                        &sign_in_request.candidate,
                                                    );
                                                    match &session_slot61 {
                                                        SessionSlot::NoSession => stored_at(
                                                            &sign_in_request.candidate,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        SessionSlot::SessionRunning(_) => {
                                                            let session_slot62 = login_state_sessions_at(
                                                                &login_state.sessions,
                                                                &sign_in_request.spare,
                                                            );
                                                            match &session_slot62 {
                                                                SessionSlot::NoSession => stored_at(
                                                                    &sign_in_request.spare,
                                                                    &start_session(current_time, session_limits, user)?,
                                                                ),
                                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                SessionSlot::SessionFinished => Target::NoTarget,
                                                            }
                                                        }
                                                        SessionSlot::SessionFinished => {
                                                            let session_slot63 = login_state_sessions_at(
                                                                &login_state.sessions,
                                                                &sign_in_request.spare,
                                                            );
                                                            match &session_slot63 {
                                                                SessionSlot::NoSession => stored_at(
                                                                    &sign_in_request.spare,
                                                                    &start_session(current_time, session_limits, user)?,
                                                                ),
                                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                SessionSlot::SessionFinished => Target::NoTarget,
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                        SessionSlot::SessionFinished => {
                                            let session_slot64 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                                            match &session_slot64 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.candidate,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => {
                                                    let session_slot65 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                                    match &session_slot65 {
                                                        SessionSlot::NoSession => stored_at(
                                                            &sign_in_request.spare,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                    }
                                                }
                                                SessionSlot::SessionFinished => {
                                                    let session_slot66 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                                    match &session_slot66 {
                                                        SessionSlot::NoSession => stored_at(
                                                            &sign_in_request.spare,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                        SessionSlot::SessionFinished => {
                            let session_slot67 = presented_slot(
                                &sign_in_request.proof,
                                &login_state_sessions_at(&login_state.sessions, &sign_in_request.session),
                            );
                            match &session_slot67 {
                                SessionSlot::NoSession => {
                                    let session_slot68 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                                    match &session_slot68 {
                                        SessionSlot::NoSession => stored_at(
                                            &sign_in_request.candidate,
                                            &start_session(current_time, session_limits, user)?,
                                        ),
                                        SessionSlot::SessionRunning(_) => {
                                            let session_slot69 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                            match &session_slot69 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.spare,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                SessionSlot::SessionFinished => Target::NoTarget,
                                            }
                                        }
                                        SessionSlot::SessionFinished => {
                                            let session_slot70 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                            match &session_slot70 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.spare,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                SessionSlot::SessionFinished => Target::NoTarget,
                                            }
                                        }
                                    }
                                }
                                SessionSlot::SessionRunning(session_record7) => {
                                    let number_match10 = match_number(&session_record7.user, user);
                                    match number_match10 {
                                        NumberMatch::NumbersMatch => {
                                            let timeliness7 = session_standing(current_time, session_record7);
                                            match timeliness7 {
                                                Timeliness::InTime => stored_at(
                                                    &sign_in_request.session,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                Timeliness::Expired => {
                                                    let session_slot71 = login_state_sessions_at(
                                                        &login_state.sessions,
                                                        &sign_in_request.candidate,
                                                    );
                                                    match &session_slot71 {
                                                        SessionSlot::NoSession => stored_at(
                                                            &sign_in_request.candidate,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        SessionSlot::SessionRunning(_) => {
                                                            let session_slot72 = login_state_sessions_at(
                                                                &login_state.sessions,
                                                                &sign_in_request.spare,
                                                            );
                                                            match &session_slot72 {
                                                                SessionSlot::NoSession => stored_at(
                                                                    &sign_in_request.spare,
                                                                    &start_session(current_time, session_limits, user)?,
                                                                ),
                                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                SessionSlot::SessionFinished => Target::NoTarget,
                                                            }
                                                        }
                                                        SessionSlot::SessionFinished => {
                                                            let session_slot73 = login_state_sessions_at(
                                                                &login_state.sessions,
                                                                &sign_in_request.spare,
                                                            );
                                                            match &session_slot73 {
                                                                SessionSlot::NoSession => stored_at(
                                                                    &sign_in_request.spare,
                                                                    &start_session(current_time, session_limits, user)?,
                                                                ),
                                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                                SessionSlot::SessionFinished => Target::NoTarget,
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                        NumberMatch::NumbersDiffer => {
                                            let session_slot74 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                                            match &session_slot74 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.candidate,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => {
                                                    let session_slot75 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                                    match &session_slot75 {
                                                        SessionSlot::NoSession => stored_at(
                                                            &sign_in_request.spare,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                    }
                                                }
                                                SessionSlot::SessionFinished => {
                                                    let session_slot76 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                                    match &session_slot76 {
                                                        SessionSlot::NoSession => stored_at(
                                                            &sign_in_request.spare,
                                                            &start_session(current_time, session_limits, user)?,
                                                        ),
                                                        SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                        SessionSlot::SessionFinished => Target::NoTarget,
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                                SessionSlot::SessionFinished => {
                                    let session_slot77 = login_state_sessions_at(&login_state.sessions, &sign_in_request.candidate);
                                    match &session_slot77 {
                                        SessionSlot::NoSession => stored_at(
                                            &sign_in_request.candidate,
                                            &start_session(current_time, session_limits, user)?,
                                        ),
                                        SessionSlot::SessionRunning(_) => {
                                            let session_slot78 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                            match &session_slot78 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.spare,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                SessionSlot::SessionFinished => Target::NoTarget,
                                            }
                                        }
                                        SessionSlot::SessionFinished => {
                                            let session_slot79 = login_state_sessions_at(&login_state.sessions, &sign_in_request.spare);
                                            match &session_slot79 {
                                                SessionSlot::NoSession => stored_at(
                                                    &sign_in_request.spare,
                                                    &start_session(current_time, session_limits, user)?,
                                                ),
                                                SessionSlot::SessionRunning(_) => Target::NoTarget,
                                                SessionSlot::SessionFinished => Target::NoTarget,
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            };
            let placement = match &target {
                Target::NoTarget => Placement::NotPlaced,
                Target::TargetAt(targeted) => Placement::Placed(PlacedSession {
                    number: targeted.number.clone(),
                    session: targeted.session.clone(),
                    first: close_earlier(&login_record.opened, &targeted.number),
                    second: close_cookie(
                        &presented_slot(
                            &sign_in_request.proof,
                            &login_state_sessions_at(&login_state.sessions, &sign_in_request.session),
                        ),
                        &sign_in_request.session,
                        &targeted.number,
                    ),
                }),
            };
            Ok(same_user_sign_in(
                &match_number(&sign_in_mark.user, user),
                &placement,
                &sign_in_request.login,
                login_record,
                sign_in_mark,
            ))
        }
    }
}

pub fn progress_sign_in(
    login_progress: &LoginProgress,
    current_time: &Time,
    session_limits: &SessionLimits,
    login_state: &LoginState,
    sign_in_request: &SignInRequest,
    login_record: &LoginRecord,
) -> Result<LoginVerdict, TimeOverflow> {
    match login_progress {
        LoginProgress::AwaitingUser => first_sign_in(
            &sign_in_request.password,
            current_time,
            session_limits,
            login_state,
            sign_in_request,
            login_record,
        ),
        LoginProgress::AwaitingConsent(sign_in_mark) => resent_sign_in(
            &sign_in_request.password,
            current_time,
            session_limits,
            login_state,
            sign_in_request,
            login_record,
            sign_in_mark,
        ),
        LoginProgress::LoginDone => Ok(unchanged_with(&LoginReply::StaleLogin)),
    }
}

pub fn sign_in_to(
    login_slot: &LoginSlot,
    current_time: &Time,
    session_limits: &SessionLimits,
    login_state: &LoginState,
    sign_in_request: &SignInRequest,
) -> Result<LoginVerdict, TimeOverflow> {
    match login_slot {
        LoginSlot::NoLogin => Ok(unchanged_with(&LoginReply::StaleLogin)),
        LoginSlot::LoginOf(login_record) => Ok(guarded_login(
            &match_number(&login_record.browser, &sign_in_request.browser),
            &timeliness_at(current_time, &login_record.expires_at),
            &unless_over(
                &standing_of(&login_record.opened, login_state),
                &progress_sign_in(
                    &login_record.progress,
                    current_time,
                    session_limits,
                    login_state,
                    sign_in_request,
                    login_record,
                )?,
            ),
        )),
    }
}

#[must_use]
pub fn close_beside(
    session_slot: &SessionSlot,
    opened_session: &OpenedSession,
    session: &SessionId,
) -> Closing {
    match session_slot {
        SessionSlot::NoSession => Closing::ClosesNothing,
        SessionSlot::SessionRunning(_) => close_earlier(opened_session, session),
        SessionSlot::SessionFinished => Closing::ClosesNothing,
    }
}

#[must_use]
pub fn deny_consent(
    session_slot: &SessionSlot,
    consent_request: &ConsentRequest,
    login_record: &LoginRecord,
) -> LoginVerdict {
    LoginVerdict {
        reply: LoginReply::AccessDenied,
        effect: LoginEffect {
            session: SessionChange::SessionUnchanged,
            first: close_beside(session_slot, &login_record.opened, &consent_request.session),
            second: Closing::ClosesNothing,
            login: LoginChange::LoginStored(StoredLogin {
                login: consent_request.login.clone(),
                record: moved_login(login_record, &login_record.opened, &LoginProgress::LoginDone),
            }),
            binding: BindingChange::CodeUnbound,
        },
    }
}

#[must_use]
pub fn sign_in_again(login: &LoginId, login_record: &LoginRecord) -> LoginVerdict {
    LoginVerdict {
        reply: LoginReply::SignInPage,
        effect: LoginEffect {
            session: SessionChange::SessionUnchanged,
            first: Closing::ClosesNothing,
            second: Closing::ClosesNothing,
            login: LoginChange::LoginStored(StoredLogin {
                login: login.clone(),
                record: moved_login(login_record, &login_record.opened, &LoginProgress::AwaitingUser),
            }),
            binding: BindingChange::CodeUnbound,
        },
    }
}

pub fn issue_consented(
    current_time: &Time,
    session_limits: &SessionLimits,
    consent_request: &ConsentRequest,
    login_record: &LoginRecord,
    session_record: &SessionRecord,
) -> Result<LoginVerdict, TimeOverflow> {
    Ok(LoginVerdict {
        reply: LoginReply::CodeAllowed,
        effect: LoginEffect {
            session: SessionChange::SessionStored(StoredSession {
                session: consent_request.session.clone(),
                record: SessionRecord {
                    user: session_record.user.clone(),
                    signed_in_at: session_record.signed_in_at,
                    idle_until: time_after(current_time, &session_limits.idle)?,
                    expires_at: session_record.expires_at,
                    consents: put(
                        &session_record.consents,
                        &login_record.client,
                        &ConsentMark::Consented,
                    ),
                },
            }),
            first: close_earlier(&login_record.opened, &consent_request.session),
            second: Closing::ClosesNothing,
            login: LoginChange::LoginStored(StoredLogin {
                login: consent_request.login.clone(),
                record: moved_login(login_record, &login_record.opened, &LoginProgress::LoginDone),
            }),
            binding: BindingChange::CodeBound(StoredBinding {
                code: consent_request.code.clone(),
                record: CodeBinding {
                    client: login_record.client.clone(),
                    user: session_record.user.clone(),
                    session: consent_request.session.clone(),
                    signed_in_at: session_record.signed_in_at,
                },
            }),
        },
    })
}

#[must_use]
pub fn consenting_user(
    number_match: &NumberMatch,
    login_verdict1: &LoginVerdict,
    login_verdict2: &LoginVerdict,
) -> LoginVerdict {
    match number_match {
        NumberMatch::NumbersMatch => login_verdict1.clone(),
        NumberMatch::NumbersDiffer => login_verdict2.clone(),
    }
}

pub fn allow_consent(
    presence: &Presence,
    current_time: &Time,
    session_limits: &SessionLimits,
    consent_request: &ConsentRequest,
    login_record: &LoginRecord,
    sign_in_mark: &SignInMark,
    binding_slot: &BindingSlot,
) -> Result<LoginVerdict, TimeOverflow> {
    match presence {
        Presence::Nobody => Ok(sign_in_again(&consent_request.login, login_record)),
        Presence::SignedIn(session_record) => Ok(consenting_user(
            &match_number(&session_record.user, &sign_in_mark.user),
            &when_code_free(
                binding_slot,
                &issue_consented(
                    current_time,
                    session_limits,
                    consent_request,
                    login_record,
                    session_record,
                )?,
            ),
            &sign_in_again(&consent_request.login, login_record),
        )),
    }
}

#[must_use]
pub fn decided_consent(
    consent_decision: &ConsentDecision,
    login_verdict1: &LoginVerdict,
    login_verdict2: &LoginVerdict,
) -> LoginVerdict {
    match consent_decision {
        ConsentDecision::ConsentAllowed => login_verdict1.clone(),
        ConsentDecision::ConsentDenied => login_verdict2.clone(),
    }
}

pub fn progress_consent(
    login_progress: &LoginProgress,
    current_time: &Time,
    login_state: &LoginState,
    session_limits: &SessionLimits,
    consent_request: &ConsentRequest,
    login_record: &LoginRecord,
) -> Result<LoginVerdict, TimeOverflow> {
    match login_progress {
        LoginProgress::AwaitingUser => Ok(unchanged_with(&LoginReply::StaleLogin)),
        LoginProgress::AwaitingConsent(sign_in_mark) => Ok(decided_consent(
            &consent_request.decision,
            &allow_consent(
                &presence_at(
                    current_time,
                    &consent_request.proof,
                    &login_state_sessions_at(&login_state.sessions, &consent_request.session),
                ),
                current_time,
                session_limits,
                consent_request,
                login_record,
                sign_in_mark,
                &login_state_bindings_at(&login_state.bindings, &consent_request.code),
            )?,
            &deny_consent(
                &presented_slot(
                    &consent_request.proof,
                    &login_state_sessions_at(&login_state.sessions, &consent_request.session),
                ),
                consent_request,
                login_record,
            ),
        )),
        LoginProgress::LoginDone => Ok(unchanged_with(&LoginReply::StaleLogin)),
    }
}

pub fn consent_to(
    login_slot: &LoginSlot,
    current_time: &Time,
    login_state: &LoginState,
    session_limits: &SessionLimits,
    consent_request: &ConsentRequest,
) -> Result<LoginVerdict, TimeOverflow> {
    match login_slot {
        LoginSlot::NoLogin => Ok(unchanged_with(&LoginReply::StaleLogin)),
        LoginSlot::LoginOf(login_record) => Ok(guarded_login(
            &match_number(&login_record.browser, &consent_request.browser),
            &timeliness_at(current_time, &login_record.expires_at),
            &unless_over(
                &standing_of(&login_record.opened, login_state),
                &progress_consent(
                    &login_record.progress,
                    current_time,
                    login_state,
                    session_limits,
                    consent_request,
                    login_record,
                )?,
            ),
        )),
    }
}

#[must_use]
pub fn sign_out_of(session_slot: &SessionSlot, session: &SessionId) -> LoginVerdict {
    match session_slot {
        SessionSlot::NoSession => unchanged_with(&LoginReply::NotSignedIn),
        SessionSlot::SessionRunning(_) => LoginVerdict {
            reply: LoginReply::SignedOut,
            effect: LoginEffect {
                session: SessionChange::SessionUnchanged,
                first: Closing::ClosesSession(session.clone()),
                second: Closing::ClosesNothing,
                login: LoginChange::LoginUnchanged,
                binding: BindingChange::CodeUnbound,
            },
        },
        SessionSlot::SessionFinished => unchanged_with(&LoginReply::NotSignedIn),
    }
}

pub fn login_rule(
    state: &State,
    login_state: &LoginState,
    session_limits: &SessionLimits,
    login_command: &LoginCommand,
) -> Result<LoginVerdict, TimeOverflow> {
    match login_command {
        LoginCommand::RequestLogin(login_request) => {
            request_at(&state.clock, login_state, session_limits, login_request)
        }
        LoginCommand::SignIn(sign_in_request) => sign_in_to(
            &login_state_logins_at(&login_state.logins, &sign_in_request.login),
            &state.clock,
            session_limits,
            login_state,
            sign_in_request,
        ),
        LoginCommand::AnswerConsent(consent_request) => consent_to(
            &login_state_logins_at(&login_state.logins, &consent_request.login),
            &state.clock,
            login_state,
            session_limits,
            consent_request,
        ),
        LoginCommand::SignOut(session) => {
            Ok(sign_out_of(&login_state_sessions_at(&login_state.sessions, session), session))
        }
    }
}

#[must_use]
pub fn store_session(login_state: &LoginState, session_change: &SessionChange) -> LoginState {
    match session_change {
        SessionChange::SessionUnchanged => login_state.clone(),
        SessionChange::SessionStored(stored_session) => LoginState {
            sessions: put(
                &login_state.sessions,
                &stored_session.session,
                &SessionSlot::SessionRunning(stored_session.record.clone()),
            ),
            logins: login_state.logins.clone(),
            bindings: login_state.bindings.clone(),
        },
    }
}

#[must_use]
pub fn close_session(login_state: &LoginState, closing: &Closing) -> LoginState {
    match closing {
        Closing::ClosesNothing => login_state.clone(),
        Closing::ClosesSession(session) => LoginState {
            sessions: put(
                &login_state.sessions,
                session,
                &finished_slot(&login_state_sessions_at(&login_state.sessions, session)),
            ),
            logins: login_state.logins.clone(),
            bindings: login_state.bindings.clone(),
        },
    }
}

#[must_use]
pub fn store_login(login_state: &LoginState, login_change: &LoginChange) -> LoginState {
    match login_change {
        LoginChange::LoginUnchanged => login_state.clone(),
        LoginChange::LoginStored(stored_login) => LoginState {
            sessions: login_state.sessions.clone(),
            logins: put(
                &login_state.logins,
                &stored_login.login,
                &LoginSlot::LoginOf(stored_login.record.clone()),
            ),
            bindings: login_state.bindings.clone(),
        },
    }
}

#[must_use]
pub fn store_binding(login_state: &LoginState, binding_change: &BindingChange) -> LoginState {
    match binding_change {
        BindingChange::CodeUnbound => login_state.clone(),
        BindingChange::CodeBound(stored_binding) => LoginState {
            sessions: login_state.sessions.clone(),
            logins: login_state.logins.clone(),
            bindings: put(
                &login_state.bindings,
                &stored_binding.code,
                &BindingSlot::BoundTo(stored_binding.record.clone()),
            ),
        },
    }
}

#[must_use]
pub fn written_state(
    login_state1: &LoginState,
    login_state2: &LoginState,
    login_state3: &LoginState,
) -> LoginState {
    LoginState {
        sessions: login_state1.sessions.clone(),
        logins: login_state2.logins.clone(),
        bindings: login_state3.bindings.clone(),
    }
}

#[must_use]
pub fn apply_login(login_state: &LoginState, login_effect: &LoginEffect) -> LoginState {
    written_state(
        &close_session(
            &close_session(&store_session(login_state, &login_effect.session), &login_effect.first),
            &login_effect.second,
        ),
        &store_login(login_state, &login_effect.login),
        &store_binding(login_state, &login_effect.binding),
    )
}

#[must_use]
pub fn backing_matching(number_match: &NumberMatch, backing: &Backing) -> Backing {
    match number_match {
        NumberMatch::NumbersMatch => *backing,
        NumberMatch::NumbersDiffer => Backing::Unbacked,
    }
}

#[must_use]
pub fn backing_session(session_slot: &SessionSlot, user: &UserId) -> Backing {
    match session_slot {
        SessionSlot::NoSession => Backing::Unbacked,
        SessionSlot::SessionRunning(session_record) => {
            backing_matching(&match_number(&session_record.user, user), &Backing::Backed)
        }
        SessionSlot::SessionFinished => Backing::Unbacked,
    }
}

#[must_use]
pub fn backing_of(
    login_state: &LoginState,
    client: &ClientId,
    binding_slot: &BindingSlot,
) -> Backing {
    match binding_slot {
        BindingSlot::NoBinding => Backing::Unbacked,
        BindingSlot::BoundTo(code_binding) => backing_matching(
            &match_number(&code_binding.client, client),
            &backing_session(
                &login_state_sessions_at(&login_state.sessions, &code_binding.session),
                &code_binding.user,
            ),
        ),
    }
}

#[must_use]
pub fn backed_verdict(backing: &Backing, verdict: &Verdict) -> Verdict {
    match backing {
        Backing::Backed => verdict.clone(),
        Backing::Unbacked => Verdict { reply: Reply::InvalidGrant, outcome: Outcome::NoEvent },
    }
}

#[must_use]
pub fn checked_event(
    event: &Event,
    login_state: &LoginState,
    code: &AuthorizationCode,
    verdict: &Verdict,
) -> Verdict {
    match event {
        Event::CodeIssued(_) => verdict.clone(),
        Event::CodeExchanged(exchange_record) => backed_verdict(
            &backing_of(
                login_state,
                &exchange_record.granted.client,
                &login_state_bindings_at(&login_state.bindings, code),
            ),
            verdict,
        ),
        Event::ReplayDetected(_) => verdict.clone(),
        Event::TimePassed => verdict.clone(),
    }
}

#[must_use]
pub fn checked_exchange(
    outcome: &Outcome,
    login_state: &LoginState,
    code: &AuthorizationCode,
    verdict: &Verdict,
) -> Verdict {
    match outcome {
        Outcome::NoEvent => verdict.clone(),
        Outcome::Happened(event) => checked_event(event, login_state, code, verdict),
    }
}

#[must_use]
pub fn checked_verdict(
    verdict: &Verdict,
    login_state: &LoginState,
    code: &AuthorizationCode,
) -> Verdict {
    checked_exchange(&verdict.outcome, login_state, code, verdict)
}

#[must_use]
pub fn exchange_for_user(
    state: &State,
    login_state: &LoginState,
    presentation: &Presentation,
) -> Verdict {
    checked_verdict(
        &present_at(state, presentation, &state_codes_at(&state.codes, &presentation.code)),
        login_state,
        &presentation.code,
    )
}

#[must_use]
pub fn access_view(
    access_state: &AccessState,
    login_state: &LoginState,
    session: &SessionId,
) -> AccessState {
    AccessState {
        terms: access_state.terms.clone(),
        sessions: put(
            &access_state.sessions,
            session,
            &status_of(&login_state_sessions_at(&login_state.sessions, session)),
        ),
    }
}

#[must_use]
pub fn bearer_backed(backing: &Backing, user: &UserId) -> Bearer {
    match backing {
        Backing::Backed => Bearer::BearerUser(user.clone()),
        Backing::Unbacked => Bearer::BearerRefused,
    }
}

#[must_use]
pub fn bearer_session(number_match: &NumberMatch, bearer: &Bearer) -> Bearer {
    match number_match {
        NumberMatch::NumbersMatch => bearer.clone(),
        NumberMatch::NumbersDiffer => Bearer::BearerRefused,
    }
}

#[must_use]
pub fn bearer_terms(
    terms_slot: &TermsSlot,
    code_binding: &CodeBinding,
    backing: &Backing,
) -> Bearer {
    match terms_slot {
        TermsSlot::NoTerms => Bearer::BearerRefused,
        TermsSlot::TermsOf(token_terms) => bearer_session(
            &match_number(&token_terms.session, &code_binding.session),
            &bearer_backed(backing, &code_binding.user),
        ),
    }
}

#[must_use]
pub fn bearer_binding(
    binding_slot: &BindingSlot,
    terms_slot: &TermsSlot,
    backing: &Backing,
) -> Bearer {
    match binding_slot {
        BindingSlot::NoBinding => Bearer::BearerRefused,
        BindingSlot::BoundTo(code_binding) => bearer_terms(terms_slot, code_binding, backing),
    }
}

#[must_use]
pub fn bearer_token(
    token_slot: &TokenSlot,
    terms_slot: &TermsSlot,
    login_state: &LoginState,
) -> Bearer {
    match token_slot {
        TokenSlot::NoToken => Bearer::BearerRefused,
        TokenSlot::TokenOf(issued_token) => bearer_binding(
            &login_state_bindings_at(&login_state.bindings, &issued_token.code),
            terms_slot,
            &backing_of(
                login_state,
                &issued_token.client,
                &login_state_bindings_at(&login_state.bindings, &issued_token.code),
            ),
        ),
    }
}

#[must_use]
pub fn bearer_checked(access_reply: &AccessReply, bearer: &Bearer) -> Bearer {
    match access_reply {
        AccessReply::AccessAccepted => bearer.clone(),
        AccessReply::InvalidToken => Bearer::BearerRefused,
    }
}

#[must_use]
pub fn judge_recorded(
    terms_slot: &TermsSlot,
    state: &State,
    access_state: &AccessState,
    login_state: &LoginState,
    token: &TokenId,
) -> Bearer {
    match terms_slot {
        TermsSlot::NoTerms => Bearer::BearerRefused,
        TermsSlot::TermsOf(token_terms) => {
            let token_slot = state_tokens_at(&state.tokens, token);
            let access_reply = match &token_slot {
                TokenSlot::NoToken => AccessReply::InvalidToken,
                TokenSlot::TokenOf(issued_token) => {
                    let terms_slot2 = access_state_terms_at(&access_state.terms, token);
                    match &terms_slot2 {
                        TermsSlot::NoTerms => AccessReply::InvalidToken,
                        TermsSlot::TermsOf(token_terms2) => decide_access(
                            &issued_token.status,
                            &timeliness_at(&state.clock, &token_terms2.expires_at),
                            &access_state_sessions_at(
                                &put(
                                    &access_state.sessions,
                                    &token_terms.session,
                                    &status_of(
                                        &login_state_sessions_at(&login_state.sessions, &token_terms.session),
                                    ),
                                ),
                                &token_terms2.session,
                            ),
                        ),
                    }
                }
            };
            let token_slot2 = state_tokens_at(&state.tokens, token);
            let bearer = match &token_slot2 {
                TokenSlot::NoToken => Bearer::BearerRefused,
                TokenSlot::TokenOf(issued_token2) => {
                    let binding_slot = login_state_bindings_at(&login_state.bindings, &issued_token2.code);
                    match &binding_slot {
                        BindingSlot::NoBinding => Bearer::BearerRefused,
                        BindingSlot::BoundTo(code_binding) => bearer_session(
                            &match_number(&token_terms.session, &code_binding.session),
                            &bearer_backed(
                                &backing_of(
                                    login_state,
                                    &issued_token2.client,
                                    &login_state_bindings_at(&login_state.bindings, &issued_token2.code),
                                ),
                                &code_binding.user,
                            ),
                        ),
                    }
                }
            };
            bearer_checked(&access_reply, &bearer)
        }
    }
}

#[must_use]
pub fn judge_bearer(
    state: &State,
    access_state: &AccessState,
    login_state: &LoginState,
    token: &TokenId,
) -> Bearer {
    judge_recorded(
        &access_state_terms_at(&access_state.terms, token),
        state,
        access_state,
        login_state,
        token,
    )
}

#[must_use]
pub fn initial_identity() -> IdentityState {
    IdentityState {
        current: State { clock: Time(0), codes: BTreeMap::new(), tokens: BTreeMap::new() },
        nonces: BTreeMap::new(),
    }
}

#[must_use]
pub fn presence_of_nonce(nonce_slot: &NonceSlot) -> NoncePresence {
    match nonce_slot {
        NonceSlot::NoNonce => NoncePresence::WithoutNonce,
        NonceSlot::NonceOf(_) => NoncePresence::WithNonce,
    }
}

#[must_use]
pub fn issuance_noted(noted_issuance: &NotedIssuance) -> Issuance {
    Issuance {
        code: noted_issuance.issuance.code.clone(),
        client: noted_issuance.issuance.client.clone(),
        expires_at: noted_issuance.issuance.expires_at,
        version: noted_issuance.issuance.version,
        challenge: noted_issuance.issuance.challenge,
        kind: noted_issuance.issuance.kind,
        nonce: presence_of_nonce(&noted_issuance.nonce),
    }
}

#[must_use]
pub fn issue_noted(state: &State, noted_issuance: &NotedIssuance) -> NotedVerdict {
    NotedVerdict {
        verdict: issue_checked(
            &check_issue(
                &noted_issuance.issuance.version,
                &noted_issuance.issuance.kind,
                &noted_issuance.issuance.challenge,
                &presence_of_nonce(&noted_issuance.nonce),
            ),
            &numbered(&issue_at(
                &issuance_noted(noted_issuance),
                &state_codes_at(&state.codes, &noted_issuance.issuance.code),
            )),
        ),
        nonce: noted_issuance.nonce.clone(),
    }
}

pub fn apply_noted_event(
    identity_state: &IdentityState,
    nonce_slot: &NonceSlot,
    event: &Event,
) -> Result<IdentityState, TimeOverflow> {
    match event {
        Event::CodeIssued(issuance) => Ok(IdentityState {
            current: State {
                clock: identity_state.current.clock,
                codes: put(
                    &identity_state.current.codes,
                    &issuance.code,
                    &CodeState::Unused(Grant {
                        client: issuance.client.clone(),
                        expires_at: issuance.expires_at,
                        version: issuance.version,
                        challenge: issuance.challenge,
                        kind: issuance.kind,
                    }),
                ),
                tokens: identity_state.current.tokens.clone(),
            },
            nonces: put(&identity_state.nonces, &issuance.code, nonce_slot),
        }),
        Event::CodeExchanged(exchange_record) => Ok(IdentityState {
            current: State {
                clock: identity_state.current.clock,
                codes: put(
                    &identity_state.current.codes,
                    &exchange_record.code,
                    &CodeState::Used(Spent {
                        granted: exchange_record.granted.clone(),
                        token: exchange_record.token.clone(),
                    }),
                ),
                tokens: put(
                    &identity_state.current.tokens,
                    &exchange_record.token,
                    &TokenSlot::TokenOf(IssuedToken {
                        code: exchange_record.code.clone(),
                        client: exchange_record.granted.client.clone(),
                        status: TokenStatus::Active,
                    }),
                ),
            },
            nonces: identity_state.nonces.clone(),
        }),
        Event::ReplayDetected(replay_record) => Ok(IdentityState {
            current: State {
                clock: identity_state.current.clock,
                codes: identity_state.current.codes.clone(),
                tokens: put(
                    &identity_state.current.tokens,
                    &replay_record.token,
                    &revoke(
                        &state_tokens_at(&identity_state.current.tokens, &replay_record.token),
                    ),
                ),
            },
            nonces: identity_state.nonces.clone(),
        }),
        Event::TimePassed => Ok(IdentityState {
            current: State {
                clock: next_time(&identity_state.current.clock)?,
                codes: identity_state.current.codes.clone(),
                tokens: identity_state.current.tokens.clone(),
            },
            nonces: identity_state.nonces.clone(),
        }),
    }
}

pub fn apply_noted(
    identity_state: &IdentityState,
    noted_verdict: &NotedVerdict,
) -> Result<IdentityState, TimeOverflow> {
    match &noted_verdict.verdict.outcome {
        Outcome::NoEvent => Ok(identity_state.clone()),
        Outcome::Happened(event) => apply_noted_event(identity_state, &noted_verdict.nonce, event),
    }
}

#[must_use]
pub fn claims_of(
    identity_state: &IdentityState,
    identity_request: &IdentityRequest,
    exchange_record: &ExchangeRecord,
    code_binding: &CodeBinding,
) -> IdentityClaims {
    IdentityClaims {
        subject: code_binding.user.clone(),
        audience: exchange_record.granted.client.clone(),
        nonce: identity_state_nonces_at(&identity_state.nonces, &exchange_record.code),
        issued_at: identity_state.current.clock,
        expires_at: identity_request.expires_at,
        authenticated_at: code_binding.signed_in_at,
        session: code_binding.session.clone(),
    }
}

#[must_use]
pub fn respond_within(
    lifetime_check: &LifetimeCheck,
    verdict: &Verdict,
    identity_claims: &IdentityClaims,
) -> TokenResponse {
    match lifetime_check {
        LifetimeCheck::LifetimeAllowed => TokenResponse::ResponseIssued(
            IssuedResponse { verdict: verdict.clone(), claims: identity_claims.clone() },
        ),
        LifetimeCheck::LifetimeEmpty => TokenResponse::ResponseWithheld,
        LifetimeCheck::LifetimeTooLong => TokenResponse::ResponseWithheld,
    }
}

pub fn respond_bound(
    binding_slot: &BindingSlot,
    verdict: &Verdict,
    identity_state: &IdentityState,
    identity_request: &IdentityRequest,
    exchange_record: &ExchangeRecord,
) -> Result<TokenResponse, TimeOverflow> {
    match binding_slot {
        BindingSlot::NoBinding => Ok(TokenResponse::ResponseRefused(
            Verdict { reply: Reply::InvalidGrant, outcome: Outcome::NoEvent },
        )),
        BindingSlot::BoundTo(code_binding) => Ok(respond_within(
            &check_lifetime(
                &identity_state.current.clock,
                &identity_request.expires_at,
                &identity_request.longest,
            )?,
            verdict,
            &claims_of(identity_state, identity_request, exchange_record, code_binding),
        )),
    }
}

pub fn respond_event(
    event: &Event,
    verdict: &Verdict,
    identity_state: &IdentityState,
    login_state: &LoginState,
    identity_request: &IdentityRequest,
) -> Result<TokenResponse, TimeOverflow> {
    match event {
        Event::CodeIssued(_) => Ok(TokenResponse::ResponseRefused(verdict.clone())),
        Event::CodeExchanged(exchange_record) => respond_bound(
            &login_state_bindings_at(&login_state.bindings, &exchange_record.code),
            verdict,
            identity_state,
            identity_request,
            exchange_record,
        ),
        Event::ReplayDetected(_) => Ok(TokenResponse::ResponseRefused(verdict.clone())),
        Event::TimePassed => Ok(TokenResponse::ResponseRefused(verdict.clone())),
    }
}

pub fn respond_outcome(
    outcome: &Outcome,
    verdict: &Verdict,
    identity_state: &IdentityState,
    login_state: &LoginState,
    identity_request: &IdentityRequest,
) -> Result<TokenResponse, TimeOverflow> {
    match outcome {
        Outcome::NoEvent => Ok(TokenResponse::ResponseRefused(verdict.clone())),
        Outcome::Happened(event) => {
            respond_event(event, verdict, identity_state, login_state, identity_request)
        }
    }
}

pub fn respond_reply(
    reply: &Reply,
    verdict: &Verdict,
    identity_state: &IdentityState,
    login_state: &LoginState,
    identity_request: &IdentityRequest,
) -> Result<TokenResponse, TimeOverflow> {
    match reply {
        Reply::Accepted => {
            respond_outcome(&verdict.outcome, verdict, identity_state, login_state, identity_request)
        }
        Reply::InvalidClient => Ok(TokenResponse::ResponseRefused(verdict.clone())),
        Reply::InvalidGrant => Ok(TokenResponse::ResponseRefused(verdict.clone())),
        Reply::HostReusedNumber => Ok(TokenResponse::ResponseRefused(verdict.clone())),
        Reply::InvalidRequest => Ok(TokenResponse::ResponseRefused(verdict.clone())),
    }
}

pub fn respond_verdict(
    verdict: &Verdict,
    identity_state: &IdentityState,
    login_state: &LoginState,
    identity_request: &IdentityRequest,
) -> Result<TokenResponse, TimeOverflow> {
    respond_reply(&verdict.reply, verdict, identity_state, login_state, identity_request)
}

pub fn respond(
    identity_state: &IdentityState,
    login_state: &LoginState,
    identity_request: &IdentityRequest,
) -> Result<TokenResponse, TimeOverflow> {
    respond_verdict(
        &exchange_for_user(&identity_state.current, login_state, &identity_request.presentation),
        identity_state,
        login_state,
        identity_request,
    )
}

pub fn apply_response(
    identity_state: &IdentityState,
    token_response: &TokenResponse,
) -> Result<IdentityState, TimeOverflow> {
    match token_response {
        TokenResponse::ResponseWithheld => Ok(identity_state.clone()),
        TokenResponse::ResponseRefused(verdict) => match &verdict.outcome {
            Outcome::NoEvent => Ok(identity_state.clone()),
            Outcome::Happened(event) => {
                apply_noted_event(identity_state, &NonceSlot::NoNonce, event)
            }
        },
        TokenResponse::ResponseIssued(issued_response) => match &issued_response.verdict.outcome {
            Outcome::NoEvent => Ok(identity_state.clone()),
            Outcome::Happened(event2) => {
                apply_noted_event(identity_state, &NonceSlot::NoNonce, event2)
            }
        },
    }
}

#[must_use]
pub fn initial_logout() -> LogoutState {
    LogoutState {
        login: LoginState { sessions: BTreeMap::new(), logins: BTreeMap::new(), bindings: BTreeMap::new() },
        logouts: BTreeMap::new(),
    }
}

#[must_use]
pub fn reply_only(logout_reply: &LogoutReply) -> LogoutVerdict {
    LogoutVerdict {
        reply: logout_reply.clone(),
        closing: Closing::ClosesNothing,
        change: LogoutChange::LogoutUnchanged,
    }
}

pub fn ask_logout(
    current_time: &Time,
    duration: &Duration,
    logout_request: &LogoutRequest,
    departure: &Departure,
) -> Result<LogoutVerdict, TimeOverflow> {
    Ok(LogoutVerdict {
        reply: LogoutReply::ConfirmationPage(logout_request.session.clone()),
        closing: Closing::ClosesNothing,
        change: LogoutChange::LogoutStored(StoredLogout {
            logout: logout_request.logout.clone(),
            record: LogoutRecord {
                browser: logout_request.browser.clone(),
                target: logout_request.session.clone(),
                leaving: departure.clone(),
                expires_at: time_after(current_time, duration)?,
                progress: LogoutProgress::AwaitingAnswer,
            },
        }),
    })
}

#[must_use]
pub fn when_logout_free(logout_slot: &LogoutSlot, logout_verdict: &LogoutVerdict) -> LogoutVerdict {
    match logout_slot {
        LogoutSlot::NoLogout => logout_verdict.clone(),
        LogoutSlot::LogoutOf(_) => reply_only(&LogoutReply::LogoutNumberInUse),
    }
}

pub fn request_as(
    presence: &Presence,
    departure: &Departure,
    current_time: &Time,
    duration: &Duration,
    logout_request: &LogoutRequest,
    logout_slot: &LogoutSlot,
) -> Result<LogoutVerdict, TimeOverflow> {
    match presence {
        Presence::Nobody => Ok(reply_only(&LogoutReply::LogoutComplete(departure.clone()))),
        Presence::SignedIn(_) => Ok(when_logout_free(
            logout_slot,
            &ask_logout(current_time, duration, logout_request, departure)?,
        )),
    }
}

pub fn request_checked(
    departure_check: &DepartureCheck,
    presence: &Presence,
    current_time: &Time,
    duration: &Duration,
    logout_request: &LogoutRequest,
    logout_slot: &LogoutSlot,
) -> Result<LogoutVerdict, TimeOverflow> {
    match departure_check {
        DepartureCheck::DepartureRefused => Ok(reply_only(&LogoutReply::LogoutRefused)),
        DepartureCheck::DepartureAllowed(departure) => {
            request_as(presence, departure, current_time, duration, logout_request, logout_slot)
        }
    }
}

#[must_use]
pub fn moved_logout(
    logout_record: &LogoutRecord,
    session: &SessionId,
    departure: &Departure,
    logout_progress: &LogoutProgress,
) -> LogoutRecord {
    LogoutRecord {
        browser: logout_record.browser.clone(),
        target: session.clone(),
        leaving: departure.clone(),
        expires_at: logout_record.expires_at,
        progress: *logout_progress,
    }
}

#[must_use]
pub fn answered(
    logout_reply: &LogoutReply,
    closing: &Closing,
    logout: &LogoutId,
    logout_record: &LogoutRecord,
) -> LogoutVerdict {
    LogoutVerdict {
        reply: logout_reply.clone(),
        closing: closing.clone(),
        change: LogoutChange::LogoutStored(
            StoredLogout { logout: logout.clone(), record: logout_record.clone() },
        ),
    }
}

#[must_use]
pub fn complete_logout(
    closing: &Closing,
    logout: &LogoutId,
    logout_record: &LogoutRecord,
) -> LogoutVerdict {
    answered(
        &LogoutReply::LogoutComplete(logout_record.leaving.clone()),
        closing,
        logout,
        &moved_logout(
            logout_record,
            &logout_record.target,
            &logout_record.leaving,
            &LogoutProgress::LogoutDone,
        ),
    )
}

#[must_use]
pub fn finish_target(
    session_slot: &SessionSlot,
    logout: &LogoutId,
    logout_record: &LogoutRecord,
) -> LogoutVerdict {
    match session_slot {
        SessionSlot::NoSession => complete_logout(&Closing::ClosesNothing, logout, logout_record),
        SessionSlot::SessionRunning(_) => complete_logout(
            &Closing::ClosesSession(logout_record.target.clone()),
            logout,
            logout_record,
        ),
        SessionSlot::SessionFinished => {
            complete_logout(&Closing::ClosesNothing, logout, logout_record)
        }
    }
}

#[must_use]
pub fn ask_again(
    session: &SessionId,
    logout: &LogoutId,
    logout_record: &LogoutRecord,
) -> LogoutVerdict {
    answered(
        &LogoutReply::ConfirmationPage(session.clone()),
        &Closing::ClosesNothing,
        logout,
        &moved_logout(
            logout_record,
            session,
            &logout_record.leaving,
            &LogoutProgress::AwaitingAnswer,
        ),
    )
}

#[must_use]
pub fn finish_matching(
    number_match: &NumberMatch,
    session_slot: &SessionSlot,
    logout_answer: &LogoutAnswer,
    logout_record: &LogoutRecord,
) -> LogoutVerdict {
    match number_match {
        NumberMatch::NumbersMatch => {
            finish_target(session_slot, &logout_answer.logout, logout_record)
        }
        NumberMatch::NumbersDiffer => {
            ask_again(&logout_answer.session, &logout_answer.logout, logout_record)
        }
    }
}

#[must_use]
pub fn confirm_shown(
    presence: &Presence,
    session_slot: &SessionSlot,
    logout_answer: &LogoutAnswer,
    logout_record: &LogoutRecord,
) -> LogoutVerdict {
    match presence {
        Presence::Nobody => finish_target(session_slot, &logout_answer.logout, logout_record),
        Presence::SignedIn(_) => finish_matching(
            &match_number(&logout_answer.session, &logout_record.target),
            session_slot,
            logout_answer,
            logout_record,
        ),
    }
}

#[must_use]
pub fn ask_unshown(
    presence: &Presence,
    logout_answer: &LogoutAnswer,
    logout_record: &LogoutRecord,
) -> LogoutVerdict {
    match presence {
        Presence::Nobody => ask_again(&logout_record.target, &logout_answer.logout, logout_record),
        Presence::SignedIn(_) => {
            ask_again(&logout_answer.session, &logout_answer.logout, logout_record)
        }
    }
}

#[must_use]
pub fn confirm_checked(
    number_match: &NumberMatch,
    presence: &Presence,
    session_slot: &SessionSlot,
    logout_answer: &LogoutAnswer,
    logout_record: &LogoutRecord,
) -> LogoutVerdict {
    match number_match {
        NumberMatch::NumbersMatch => {
            confirm_shown(presence, session_slot, logout_answer, logout_record)
        }
        NumberMatch::NumbersDiffer => ask_unshown(presence, logout_answer, logout_record),
    }
}

#[must_use]
pub fn confirm_logout(
    presence: &Presence,
    session_slot: &SessionSlot,
    logout_answer: &LogoutAnswer,
    logout_record: &LogoutRecord,
) -> LogoutVerdict {
    confirm_checked(
        &match_number(&logout_answer.shown, &logout_record.target),
        presence,
        session_slot,
        logout_answer,
        logout_record,
    )
}

#[must_use]
pub fn cancel_logout(
    presence: &Presence,
    logout: &LogoutId,
    logout_record: &LogoutRecord,
) -> LogoutVerdict {
    match presence {
        Presence::Nobody => answered(
            &LogoutReply::LogoutComplete(Departure::Stays),
            &Closing::ClosesNothing,
            logout,
            &moved_logout(
                logout_record,
                &logout_record.target,
                &Departure::Stays,
                &LogoutProgress::KeptSignedIn,
            ),
        ),
        Presence::SignedIn(_) => answered(
            &LogoutReply::CancelPage,
            &Closing::ClosesNothing,
            logout,
            &moved_logout(
                logout_record,
                &logout_record.target,
                &logout_record.leaving,
                &LogoutProgress::KeptSignedIn,
            ),
        ),
    }
}

#[must_use]
pub fn repeat_logout(
    presence: &Presence,
    logout: &LogoutId,
    logout_record: &LogoutRecord,
) -> LogoutVerdict {
    match presence {
        Presence::Nobody => complete_logout(&Closing::ClosesNothing, logout, logout_record),
        Presence::SignedIn(_) => reply_only(&LogoutReply::StaleLogout),
    }
}

#[must_use]
pub fn decide_waiting(
    logout_decision: &LogoutDecision,
    presence: &Presence,
    session_slot: &SessionSlot,
    logout_answer: &LogoutAnswer,
    logout_record: &LogoutRecord,
) -> LogoutVerdict {
    match logout_decision {
        LogoutDecision::LogoutConfirmed => {
            confirm_logout(presence, session_slot, logout_answer, logout_record)
        }
        LogoutDecision::LogoutCanceled => {
            cancel_logout(presence, &logout_answer.logout, logout_record)
        }
    }
}

#[must_use]
pub fn decide_done(
    logout_decision: &LogoutDecision,
    presence: &Presence,
    logout: &LogoutId,
    logout_record: &LogoutRecord,
) -> LogoutVerdict {
    match logout_decision {
        LogoutDecision::LogoutConfirmed => repeat_logout(presence, logout, logout_record),
        LogoutDecision::LogoutCanceled => reply_only(&LogoutReply::StaleLogout),
    }
}

#[must_use]
pub fn decide_kept(
    logout_decision: &LogoutDecision,
    presence: &Presence,
    logout: &LogoutId,
    logout_record: &LogoutRecord,
) -> LogoutVerdict {
    match logout_decision {
        LogoutDecision::LogoutConfirmed => reply_only(&LogoutReply::StaleLogout),
        LogoutDecision::LogoutCanceled => cancel_logout(presence, logout, logout_record),
    }
}

#[must_use]
pub fn progress_logout(
    logout_progress: &LogoutProgress,
    presence: &Presence,
    session_slot: &SessionSlot,
    logout_answer: &LogoutAnswer,
    logout_record: &LogoutRecord,
) -> LogoutVerdict {
    match logout_progress {
        LogoutProgress::AwaitingAnswer => decide_waiting(
            &logout_answer.decision,
            presence,
            session_slot,
            logout_answer,
            logout_record,
        ),
        LogoutProgress::LogoutDone => {
            decide_done(&logout_answer.decision, presence, &logout_answer.logout, logout_record)
        }
        LogoutProgress::KeptSignedIn => {
            decide_kept(&logout_answer.decision, presence, &logout_answer.logout, logout_record)
        }
    }
}

#[must_use]
pub fn guarded_logout(
    number_match: &NumberMatch,
    timeliness: &Timeliness,
    logout_verdict: &LogoutVerdict,
) -> LogoutVerdict {
    match number_match {
        NumberMatch::NumbersMatch => match timeliness {
            Timeliness::InTime => logout_verdict.clone(),
            Timeliness::Expired => reply_only(&LogoutReply::StaleLogout),
        },
        NumberMatch::NumbersDiffer => reply_only(&LogoutReply::StaleLogout),
    }
}

#[must_use]
pub fn answer_to(
    logout_slot: &LogoutSlot,
    current_time: &Time,
    login_state: &LoginState,
    logout_answer: &LogoutAnswer,
) -> LogoutVerdict {
    match logout_slot {
        LogoutSlot::NoLogout => reply_only(&LogoutReply::StaleLogout),
        LogoutSlot::LogoutOf(logout_record) => guarded_logout(
            &match_number(&logout_record.browser, &logout_answer.browser),
            &timeliness_at(current_time, &logout_record.expires_at),
            &progress_logout(
                &logout_record.progress,
                &presence_at(
                    current_time,
                    &logout_answer.proof,
                    &login_state_sessions_at(&login_state.sessions, &logout_answer.session),
                ),
                &login_state_sessions_at(&login_state.sessions, &logout_record.target),
                logout_answer,
                logout_record,
            ),
        ),
    }
}

pub fn logout_rule(
    state: &State,
    logout_state: &LogoutState,
    duration: &Duration,
    logout_command: &LogoutCommand,
) -> Result<LogoutVerdict, TimeOverflow> {
    match logout_command {
        LogoutCommand::RequestLogout(logout_request) => request_checked(
            &choose_departure(&logout_request.departure),
            &presence_at(
                &state.clock,
                &logout_request.proof,
                &login_state_sessions_at(&logout_state.login.sessions, &logout_request.session),
            ),
            &state.clock,
            duration,
            logout_request,
            &logout_state_logouts_at(&logout_state.logouts, &logout_request.logout),
        ),
        LogoutCommand::AnswerLogout(logout_answer) => Ok(answer_to(
            &logout_state_logouts_at(&logout_state.logouts, &logout_answer.logout),
            &state.clock,
            &logout_state.login,
            logout_answer,
        )),
    }
}

#[must_use]
pub fn close_target(logout_state: &LogoutState, closing: &Closing) -> LogoutState {
    LogoutState {
        login: close_session(&logout_state.login, closing),
        logouts: logout_state.logouts.clone(),
    }
}

#[must_use]
pub fn store_logout(logout_state: &LogoutState, logout_change: &LogoutChange) -> LogoutState {
    match logout_change {
        LogoutChange::LogoutUnchanged => logout_state.clone(),
        LogoutChange::LogoutStored(stored_logout) => LogoutState {
            login: logout_state.login.clone(),
            logouts: put(
                &logout_state.logouts,
                &stored_logout.logout,
                &LogoutSlot::LogoutOf(stored_logout.record.clone()),
            ),
        },
    }
}

#[must_use]
pub fn apply_logout(logout_state: &LogoutState, logout_verdict: &LogoutVerdict) -> LogoutState {
    match &logout_verdict.change {
        LogoutChange::LogoutUnchanged => close_target(logout_state, &logout_verdict.closing),
        LogoutChange::LogoutStored(stored_logout) => LogoutState {
            login: close_session(&logout_state.login, &logout_verdict.closing),
            logouts: put(
                &logout_state.logouts,
                &stored_logout.logout,
                &LogoutSlot::LogoutOf(stored_logout.record.clone()),
            ),
        },
    }
}

#[must_use]
pub fn provider_claims() -> PublishedClaims {
    PublishedClaims {
        issuer_claim: ClaimName::ClaimIss,
        subject_claim: ClaimName::ClaimSub,
        audience_claim: ClaimName::ClaimAud,
        expiry_claim: ClaimName::ClaimExp,
        issue_time_claim: ClaimName::ClaimIat,
        authentication_time_claim: ClaimName::ClaimAuthTime,
        nonce_claim: ClaimName::ClaimNonce,
        session_claim: ClaimName::ClaimSid,
    }
}

#[must_use]
pub fn document_of(published_methods: &PublishedMethods) -> MetadataDocument {
    MetadataDocument {
        authentication_methods: *published_methods,
        offered_scope: PublishedScope::OpenidScope,
        offered_response_type: PublishedResponseType::CodeResponseType,
        offered_response_mode: PublishedResponseMode::QueryResponseMode,
        offered_grant_type: PublishedGrantType::AuthorizationCodeGrantType,
        request_uri_parameter: PublishedParameter::ParameterUnsupported,
        request_parameter: PublishedParameter::ParameterUnsupported,
        claims_parameter: PublishedParameter::ParameterUnsupported,
        offered_subject_type: PublishedSubjectType::PublicSubjectType,
        offered_signature: PublishedSignature::Rs256Signature,
        offered_challenge: PublishedChallengeMethod::S256ChallengeMethod,
        listed_claims: PublishedClaims {
            issuer_claim: ClaimName::ClaimIss,
            subject_claim: ClaimName::ClaimSub,
            audience_claim: ClaimName::ClaimAud,
            expiry_claim: ClaimName::ClaimExp,
            issue_time_claim: ClaimName::ClaimIat,
            authentication_time_claim: ClaimName::ClaimAuthTime,
            nonce_claim: ClaimName::ClaimNonce,
            session_claim: ClaimName::ClaimSid,
        },
    }
}

#[must_use]
pub fn metadata_of(
    basic_support: &BasicSupport,
    public_client_support: &PublicClientSupport,
) -> MetadataReply {
    match basic_support {
        BasicSupport::BasicAccepted => match public_client_support {
            PublicClientSupport::PublicClientsAccepted => {
                MetadataReply::MetadataPublished(document_of(&PublishedMethods::BasicAndNoneMethods))
            }
            PublicClientSupport::PublicClientsRefused => {
                MetadataReply::MetadataPublished(document_of(&PublishedMethods::BasicMethodOnly))
            }
        },
        BasicSupport::BasicRefused => match public_client_support {
            PublicClientSupport::PublicClientsAccepted => {
                MetadataReply::MetadataPublished(document_of(&PublishedMethods::NoneMethodOnly))
            }
            PublicClientSupport::PublicClientsRefused => MetadataReply::MetadataRejected,
        },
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
pub fn check_post_logout_scheme(
    application_type: &ApplicationType,
    uri_scheme: &UriScheme,
    uri_host: &UriHost,
) -> UriCheck {
    match uri_scheme {
        UriScheme::HttpsScheme => check_host(uri_host),
        UriScheme::HttpScheme => UriCheck::HttpRefused,
        UriScheme::SchemeWithPeriod => match application_type {
            ApplicationType::WebApplication => UriCheck::PrivateSchemeDiscouraged,
            ApplicationType::NativeApplication => UriCheck::UriAccepted,
        },
        UriScheme::SchemeWithoutPeriod => UriCheck::SchemeRefused,
    }
}

#[must_use]
pub fn check_post_logout_parts(
    application_type: &ApplicationType,
    uri_parts: &UriParts,
) -> UriCheck {
    match uri_parts.fragment {
        FragmentPresence::WithFragment => UriCheck::FragmentRefused,
        FragmentPresence::WithoutFragment => match uri_parts.wildcard {
            WildcardPresence::WithWildcard => UriCheck::WildcardRefused,
            WildcardPresence::WithoutWildcard => {
                check_post_logout_scheme(application_type, &uri_parts.scheme, &uri_parts.host)
            }
        },
    }
}

#[must_use]
pub fn check_post_logout_uri(
    application_type: &ApplicationType,
    declared_uri: &DeclaredUri,
) -> UriCheck {
    match declared_uri {
        DeclaredUri::RelativeUri => UriCheck::UriNotAbsolute,
        DeclaredUri::AbsoluteUri(uri_parts) => check_post_logout_parts(application_type, uri_parts),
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
pub fn judge_post_logout_uri(
    severity: &Severity,
    application_type: &ApplicationType,
    declared_uri: &DeclaredUri,
) -> Severity {
    worse(severity, &uri_severity(&check_post_logout_uri(application_type, declared_uri)))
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

#[must_use]
pub fn userinfo_of(bearer: &Bearer) -> UserinfoReply {
    match bearer {
        Bearer::BearerRefused => UserinfoReply::UserinfoRefused,
        Bearer::BearerUser(user) => UserinfoReply::UserinfoClaims(user.clone()),
    }
}

#[must_use]
pub fn answer_userinfo(
    state: &State,
    access_state: &AccessState,
    login_state: &LoginState,
    token: &TokenId,
) -> UserinfoReply {
    userinfo_of(&judge_bearer(state, access_state, login_state, token))
}
