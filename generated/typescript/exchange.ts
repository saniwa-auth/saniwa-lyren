// Generated from spec/ by codegen/lyren/main_typescript.lyr. Do not edit.

declare const brand: unique symbol;

export type AuthorizationCode = string & { readonly [brand]: "AuthorizationCode" };

export type ClientId = string & { readonly [brand]: "ClientId" };

export type TokenId = string & { readonly [brand]: "TokenId" };

export type NonceValue = string & { readonly [brand]: "NonceValue" };

export type SessionId = string & { readonly [brand]: "SessionId" };

export type UserId = string & { readonly [brand]: "UserId" };

export type LoginId = string & { readonly [brand]: "LoginId" };

export type LogoutId = string & { readonly [brand]: "LogoutId" };

export type BrowserId = string & { readonly [brand]: "BrowserId" };

export type AttemptSource = string & { readonly [brand]: "AttemptSource" };

export type AttemptPair = string & { readonly [brand]: "AttemptPair" };

export type Time = number & { readonly [brand]: "Time" };

export type Duration = number & { readonly [brand]: "Duration" };

export type Count = number & { readonly [brand]: "Count" };

export type Round = number & { readonly [brand]: "Round" };

export type Parsed<Value> =
  | { readonly kind: "ok"; readonly value: Value }
  | { readonly kind: "rejected" };

const isAuthorizationCode = (value: string): value is AuthorizationCode =>
  value !== "";

export const authorizationCode = (value: string): Parsed<AuthorizationCode> =>
  isAuthorizationCode(value) ? { kind: "ok", value } : { kind: "rejected" };

const isClientId = (value: string): value is ClientId =>
  value !== "";

export const clientId = (value: string): Parsed<ClientId> =>
  isClientId(value) ? { kind: "ok", value } : { kind: "rejected" };

const isTokenId = (value: string): value is TokenId =>
  value !== "";

export const tokenId = (value: string): Parsed<TokenId> =>
  isTokenId(value) ? { kind: "ok", value } : { kind: "rejected" };

const isNonceValue = (value: string): value is NonceValue =>
  value !== "";

export const nonceValue = (value: string): Parsed<NonceValue> =>
  isNonceValue(value) ? { kind: "ok", value } : { kind: "rejected" };

const isSessionId = (value: string): value is SessionId =>
  value !== "";

export const sessionId = (value: string): Parsed<SessionId> =>
  isSessionId(value) ? { kind: "ok", value } : { kind: "rejected" };

const isUserId = (value: string): value is UserId =>
  value !== "";

export const userId = (value: string): Parsed<UserId> =>
  isUserId(value) ? { kind: "ok", value } : { kind: "rejected" };

const isLoginId = (value: string): value is LoginId =>
  value !== "";

export const loginId = (value: string): Parsed<LoginId> =>
  isLoginId(value) ? { kind: "ok", value } : { kind: "rejected" };

const isLogoutId = (value: string): value is LogoutId =>
  value !== "";

export const logoutId = (value: string): Parsed<LogoutId> =>
  isLogoutId(value) ? { kind: "ok", value } : { kind: "rejected" };

const isBrowserId = (value: string): value is BrowserId =>
  value !== "";

export const browserId = (value: string): Parsed<BrowserId> =>
  isBrowserId(value) ? { kind: "ok", value } : { kind: "rejected" };

const isAttemptSource = (value: string): value is AttemptSource =>
  value !== "";

export const attemptSource = (value: string): Parsed<AttemptSource> =>
  isAttemptSource(value) ? { kind: "ok", value } : { kind: "rejected" };

const isAttemptPair = (value: string): value is AttemptPair =>
  value !== "";

export const attemptPair = (value: string): Parsed<AttemptPair> =>
  isAttemptPair(value) ? { kind: "ok", value } : { kind: "rejected" };

const isTime = (value: number): value is Time =>
  Number.isSafeInteger(value) && value >= 0;

export const time = (value: number): Parsed<Time> =>
  isTime(value) ? { kind: "ok", value } : { kind: "rejected" };

const isDuration = (value: number): value is Duration =>
  Number.isSafeInteger(value) && value >= 0;

export const duration = (value: number): Parsed<Duration> =>
  isDuration(value) ? { kind: "ok", value } : { kind: "rejected" };

const isCount = (value: number): value is Count =>
  Number.isSafeInteger(value) && value >= 0;

export const count = (value: number): Parsed<Count> =>
  isCount(value) ? { kind: "ok", value } : { kind: "rejected" };

const isRound = (value: number): value is Round =>
  Number.isSafeInteger(value) && value >= 0;

export const round = (value: number): Parsed<Round> =>
  isRound(value) ? { kind: "ok", value } : { kind: "rejected" };

export type ClientKind = "confidential" | "public";

export type ClientAuthentication = "authenticated" | "no_credentials" | "unauthenticated";

export type ClientMatch = "same_client" | "different_client";

export type ClientCheck = "client_accepted" | "client_rejected";

export type CodeStatus = "code_unused" | "code_redeemed";

export type OauthVersion = "oauth_2_0" | "oauth_2_1";

export type RedirectMatch = "same_redirect_uri" | "different_redirect_uri" | "no_redirect_uri";

export type RedirectCheck = "redirect_allowed" | "redirect_mismatch" | "redirect_missing";

export type CodeChallenge = "with_challenge" | "without_challenge";

export type VerifierMatch = "verifier_matches" | "verifier_differs" | "no_verifier";

export type VerifierCheck = "verifier_allowed" | "verifier_mismatch" | "verifier_unpaired";

export type Timeliness = "in_time" | "expired";

export type Redemption = "redeem" | "report_replay" | "reject_client" | "reject_grant" | "reject_request";

export type NoncePresence = "with_nonce" | "without_nonce";

export type IssueCheck = "issue_allowed" | "challenge_missing";

export type Grant = {
  readonly client: ClientId;
  readonly expiresAt: Time;
  readonly version: OauthVersion;
  readonly challenge: CodeChallenge;
  readonly kind: ClientKind;
};

export type Spent = {
  readonly granted: Grant;
  readonly token: TokenId;
};

export type CodeState =
  | { readonly kind: "absent" }
  | { readonly kind: "unused"; readonly value: Grant }
  | { readonly kind: "used"; readonly value: Spent };

export type TokenStatus = "active" | "revoked";

export type IssuedToken = {
  readonly code: AuthorizationCode;
  readonly client: ClientId;
  readonly status: TokenStatus;
};

export type TokenSlot =
  | { readonly kind: "no_token" }
  | { readonly kind: "token_of"; readonly value: IssuedToken };

export type State = {
  readonly clock: Time;
  readonly codes: ReadonlyMap<AuthorizationCode, CodeState>;
  readonly tokens: ReadonlyMap<TokenId, TokenSlot>;
};

export type Issuance = {
  readonly code: AuthorizationCode;
  readonly client: ClientId;
  readonly expiresAt: Time;
  readonly version: OauthVersion;
  readonly challenge: CodeChallenge;
  readonly kind: ClientKind;
  readonly nonce: NoncePresence;
};

export type Presentation = {
  readonly code: AuthorizationCode;
  readonly client: ClientId;
  readonly token: TokenId;
  readonly authentication: ClientAuthentication;
  readonly redirect: RedirectMatch;
  readonly verifier: VerifierMatch;
};

export type Command =
  | { readonly kind: "issue_code"; readonly value: Issuance }
  | { readonly kind: "exchange_code"; readonly value: Presentation }
  | { readonly kind: "pass_time" };

export type ExchangeRecord = {
  readonly code: AuthorizationCode;
  readonly granted: Grant;
  readonly token: TokenId;
};

export type ReplayRecord = {
  readonly code: AuthorizationCode;
  readonly token: TokenId;
};

export type Event =
  | { readonly kind: "code_issued"; readonly value: Issuance }
  | { readonly kind: "code_exchanged"; readonly value: ExchangeRecord }
  | { readonly kind: "replay_detected"; readonly value: ReplayRecord }
  | { readonly kind: "time_passed" };

export type Outcome =
  | { readonly kind: "no_event" }
  | { readonly kind: "happened"; readonly value: Event };

export type Reply = "accepted" | "invalid_client" | "invalid_grant" | "host_reused_number" | "invalid_request";

export type Verdict = {
  readonly reply: Reply;
  readonly outcome: Outcome;
};

export type AccessGrant = {
  readonly token: TokenId;
  readonly session: SessionId;
  readonly expiresAt: Time;
  readonly longest: Duration;
};

export type TokenTerms = {
  readonly token: TokenId;
  readonly session: SessionId;
  readonly expiresAt: Time;
};

export type TermsSlot =
  | { readonly kind: "no_terms" }
  | { readonly kind: "terms_of"; readonly value: TokenTerms };

export type SessionStatus = "unknown_session" | "session_ongoing" | "session_ended";

export type AccessState = {
  readonly terms: ReadonlyMap<TokenId, TermsSlot>;
  readonly sessions: ReadonlyMap<SessionId, SessionStatus>;
};

export type LifetimeCheck = "lifetime_allowed" | "lifetime_empty" | "lifetime_too_long";

export type GrantOutcome =
  | { readonly kind: "nothing_granted" }
  | { readonly kind: "access_granted"; readonly value: TokenTerms };

export type AccessReply = "access_accepted" | "invalid_token";

export type NumberMatch = "numbers_match" | "numbers_differ";

export type SessionProof = "session_proven" | "session_unproven";

export type ConsentMark = "not_consented" | "consented";

export type SessionLimits = {
  readonly idle: Duration;
  readonly longest: Duration;
  readonly loginLifetime: Duration;
};

export type SessionRecord = {
  readonly user: UserId;
  readonly signedInAt: Time;
  readonly idleUntil: Time;
  readonly expiresAt: Time;
  readonly consents: ReadonlyMap<ClientId, ConsentMark>;
};

export type SessionSlot =
  | { readonly kind: "no_session" }
  | { readonly kind: "session_running"; readonly value: SessionRecord }
  | { readonly kind: "session_finished" };

export type Presence =
  | { readonly kind: "nobody" }
  | { readonly kind: "signed_in"; readonly value: SessionRecord };

export type StoredSession = {
  readonly session: SessionId;
  readonly record: SessionRecord;
};

export type SessionChange =
  | { readonly kind: "session_unchanged" }
  | { readonly kind: "session_stored"; readonly value: StoredSession };

export type Closing =
  | { readonly kind: "closes_nothing" }
  | { readonly kind: "closes_session"; readonly value: SessionId };

export type AttemptLimits = {
  readonly window: Duration;
  readonly sourceLimit: Count;
  readonly pairLimit: Count;
};

export type AttemptTally = {
  readonly made: Count;
  readonly until: Time;
  readonly round: Round;
};

export type TallySlot =
  | { readonly kind: "no_tally" }
  | { readonly kind: "tally_held"; readonly value: AttemptTally };

export type AttemptState = {
  readonly sources: ReadonlyMap<AttemptSource, TallySlot>;
  readonly pairs: ReadonlyMap<AttemptPair, TallySlot>;
};

export type AttemptRequest = {
  readonly source: AttemptSource;
  readonly pair: AttemptPair;
};

export type AttemptReturn = {
  readonly pair: AttemptPair;
  readonly until: Time;
  readonly round: Round;
};

export type AttemptCommand =
  | { readonly kind: "reserve_attempt"; readonly value: AttemptRequest }
  | { readonly kind: "clear_failures"; readonly value: AttemptPair }
  | { readonly kind: "return_attempt"; readonly value: AttemptReturn };

export type AttemptReply =
  | { readonly kind: "attempt_admitted" }
  | { readonly kind: "attempt_limited"; readonly value: Time }
  | { readonly kind: "failures_cleared" }
  | { readonly kind: "attempt_returned" }
  | { readonly kind: "nothing_returned" };

export type StoredSource = {
  readonly source: AttemptSource;
  readonly record: AttemptTally;
};

export type SourceChange =
  | { readonly kind: "source_unchanged" }
  | { readonly kind: "source_stored"; readonly value: StoredSource };

export type StoredPair = {
  readonly pair: AttemptPair;
  readonly record: AttemptTally;
};

export type PairChange =
  | { readonly kind: "pair_unchanged" }
  | { readonly kind: "pair_stored"; readonly value: StoredPair };

export type AttemptVerdict = {
  readonly reply: AttemptReply;
  readonly fromSource: SourceChange;
  readonly fromPair: PairChange;
};

export type RoomCheck = "room_left" | "no_room";

export type HintSignature = "signature_verified" | "signature_unverified";

export type AlgorithmMatch = "expected_algorithm" | "other_algorithm";

export type KeyMatch = "own_key" | "other_key";

export type IssuerMatch = "own_issuer" | "other_issuer";

export type SubjectPresence = "with_subject" | "without_subject";

export type HintAudience =
  | { readonly kind: "single_audience"; readonly value: ClientId }
  | { readonly kind: "unusable_audience" };

export type HintClaims = {
  readonly signature: HintSignature;
  readonly algorithm: AlgorithmMatch;
  readonly key: KeyMatch;
  readonly issuer: IssuerMatch;
  readonly subject: SubjectPresence;
  readonly audience: HintAudience;
};

export type LogoutHint =
  | { readonly kind: "no_hint" }
  | { readonly kind: "unreadable_hint" }
  | { readonly kind: "readable_hint"; readonly value: HintClaims };

export type HintTrust =
  | { readonly kind: "names_nobody" }
  | { readonly kind: "names_client"; readonly value: ClientId }
  | { readonly kind: "untrusted" };

export type AskedClient =
  | { readonly kind: "client_omitted" }
  | { readonly kind: "client_asked"; readonly value: ClientId };

export type ReturnUri = "return_uri_absent" | "return_uri_registered" | "return_uri_unregistered";

export type DepartureRequest = {
  readonly hint: LogoutHint;
  readonly asked: AskedClient;
  readonly registered: ClientId;
  readonly uri: ReturnUri;
};

export type Departure =
  | { readonly kind: "stays" }
  | { readonly kind: "returns_to"; readonly value: ClientId };

export type DepartureCheck =
  | { readonly kind: "departure_refused" }
  | { readonly kind: "departure_allowed"; readonly value: Departure };

export type Demand = "demanded" | "undemanded";

export type Prompt = "silent" | "ask_sign_in" | "ask_consent" | "ask_nothing";

export type PromptReading =
  | { readonly kind: "prompt_conflict" }
  | { readonly kind: "prompt_read"; readonly value: Prompt };

export type ExpectedUser =
  | { readonly kind: "anyone" }
  | { readonly kind: "only_user"; readonly value: UserId };

export type AgeLimit =
  | { readonly kind: "any_age" }
  | { readonly kind: "at_most"; readonly value: Duration };

export type Reuse =
  | { readonly kind: "not_reusable" }
  | { readonly kind: "reusable"; readonly value: SessionRecord };

export type Step =
  | { readonly kind: "demand_sign_in" }
  | { readonly kind: "demand_consent"; readonly value: SessionRecord }
  | { readonly kind: "proceed"; readonly value: SessionRecord }
  | { readonly kind: "sign_in_required" }
  | { readonly kind: "consent_required" };

export type SignInMark = {
  readonly user: UserId;
  readonly at: Time;
};

export type LoginProgress =
  | { readonly kind: "awaiting_user" }
  | { readonly kind: "awaiting_consent"; readonly value: SignInMark }
  | { readonly kind: "login_done" };

export type OpenedSession =
  | { readonly kind: "none_opened" }
  | { readonly kind: "opened_as"; readonly value: SessionId };

export type LoginRecord = {
  readonly browser: BrowserId;
  readonly client: ClientId;
  readonly expiresAt: Time;
  readonly expected: ExpectedUser;
  readonly opened: OpenedSession;
  readonly progress: LoginProgress;
};

export type LoginSlot =
  | { readonly kind: "no_login" }
  | { readonly kind: "login_of"; readonly value: LoginRecord };

export type CodeBinding = {
  readonly client: ClientId;
  readonly user: UserId;
  readonly session: SessionId;
  readonly signedInAt: Time;
};

export type BindingSlot =
  | { readonly kind: "no_binding" }
  | { readonly kind: "bound_to"; readonly value: CodeBinding };

export type LoginState = {
  readonly sessions: ReadonlyMap<SessionId, SessionSlot>;
  readonly logins: ReadonlyMap<LoginId, LoginSlot>;
  readonly bindings: ReadonlyMap<AuthorizationCode, BindingSlot>;
};

export type PasswordResult =
  | { readonly kind: "password_wrong" }
  | { readonly kind: "password_of"; readonly value: UserId };

export type ConsentDecision = "consent_allowed" | "consent_denied";

export type LoginRequest = {
  readonly session: SessionId;
  readonly proof: SessionProof;
  readonly client: ClientId;
  readonly prompt: Prompt;
  readonly age: AgeLimit;
  readonly expected: ExpectedUser;
  readonly login: LoginId;
  readonly browser: BrowserId;
  readonly code: AuthorizationCode;
};

export type SignInRequest = {
  readonly login: LoginId;
  readonly browser: BrowserId;
  readonly password: PasswordResult;
  readonly session: SessionId;
  readonly proof: SessionProof;
  readonly candidate: SessionId;
  readonly spare: SessionId;
};

export type ConsentRequest = {
  readonly login: LoginId;
  readonly browser: BrowserId;
  readonly decision: ConsentDecision;
  readonly session: SessionId;
  readonly proof: SessionProof;
  readonly code: AuthorizationCode;
};

export type LoginCommand =
  | { readonly kind: "request_login"; readonly value: LoginRequest }
  | { readonly kind: "sign_in"; readonly value: SignInRequest }
  | { readonly kind: "answer_consent"; readonly value: ConsentRequest }
  | { readonly kind: "sign_out"; readonly value: SessionId };

export type StoredLogin = {
  readonly login: LoginId;
  readonly record: LoginRecord;
};

export type LoginChange =
  | { readonly kind: "login_unchanged" }
  | { readonly kind: "login_stored"; readonly value: StoredLogin };

export type StoredBinding = {
  readonly code: AuthorizationCode;
  readonly record: CodeBinding;
};

export type BindingChange =
  | { readonly kind: "code_unbound" }
  | { readonly kind: "code_bound"; readonly value: StoredBinding };

export type LoginEffect = {
  readonly session: SessionChange;
  readonly first: Closing;
  readonly second: Closing;
  readonly login: LoginChange;
  readonly binding: BindingChange;
};

export type LoginReply = "sign_in_page" | "consent_page" | "code_allowed" | "login_required" | "consent_needed" | "access_denied" | "wrong_password" | "stale_login" | "number_in_use" | "signed_out" | "not_signed_in";

export type LoginVerdict = {
  readonly reply: LoginReply;
  readonly effect: LoginEffect;
};

export type FlowStanding = "flow_open" | "flow_over";

export type Placing = {
  readonly before: LoginState;
  readonly current: SessionSlot;
  readonly cookie: SessionId;
  readonly candidate: SessionId;
  readonly spare: SessionId;
  readonly opening: SessionRecord;
  readonly earlier: OpenedSession;
  readonly now: Time;
};

export type Targeted = {
  readonly number: SessionId;
  readonly session: SessionChange;
};

export type Target =
  | { readonly kind: "no_target" }
  | { readonly kind: "target_at"; readonly value: Targeted };

export type PlacedSession = {
  readonly number: SessionId;
  readonly session: SessionChange;
  readonly first: Closing;
  readonly second: Closing;
};

export type Placement =
  | { readonly kind: "not_placed" }
  | { readonly kind: "placed"; readonly value: PlacedSession };

export type Backing = "backed" | "unbacked";

export type Bearer =
  | { readonly kind: "bearer_refused" }
  | { readonly kind: "bearer_user"; readonly value: UserId };

export type NonceSlot =
  | { readonly kind: "no_nonce" }
  | { readonly kind: "nonce_of"; readonly value: NonceValue };

export type IdentityState = {
  readonly current: State;
  readonly nonces: ReadonlyMap<AuthorizationCode, NonceSlot>;
};

export type NotedIssuance = {
  readonly issuance: Issuance;
  readonly nonce: NonceSlot;
};

export type NotedVerdict = {
  readonly verdict: Verdict;
  readonly nonce: NonceSlot;
};

export type IdentityRequest = {
  readonly presentation: Presentation;
  readonly expiresAt: Time;
  readonly longest: Duration;
};

export type IdentityClaims = {
  readonly subject: UserId;
  readonly audience: ClientId;
  readonly nonce: NonceSlot;
  readonly issuedAt: Time;
  readonly expiresAt: Time;
  readonly authenticatedAt: Time;
  readonly session: SessionId;
};

export type IssuedResponse = {
  readonly verdict: Verdict;
  readonly claims: IdentityClaims;
};

export type TokenResponse =
  | { readonly kind: "response_withheld" }
  | { readonly kind: "response_refused"; readonly value: Verdict }
  | { readonly kind: "response_issued"; readonly value: IssuedResponse };

export type LogoutProgress = "awaiting_answer" | "logout_done" | "kept_signed_in";

export type LogoutRecord = {
  readonly browser: BrowserId;
  readonly target: SessionId;
  readonly leaving: Departure;
  readonly expiresAt: Time;
  readonly progress: LogoutProgress;
};

export type LogoutSlot =
  | { readonly kind: "no_logout" }
  | { readonly kind: "logout_of"; readonly value: LogoutRecord };

export type LogoutState = {
  readonly login: LoginState;
  readonly logouts: ReadonlyMap<LogoutId, LogoutSlot>;
};

export type LogoutRequest = {
  readonly departure: DepartureRequest;
  readonly session: SessionId;
  readonly proof: SessionProof;
  readonly logout: LogoutId;
  readonly browser: BrowserId;
};

export type LogoutDecision = "logout_confirmed" | "logout_canceled";

export type LogoutAnswer = {
  readonly logout: LogoutId;
  readonly browser: BrowserId;
  readonly shown: SessionId;
  readonly decision: LogoutDecision;
  readonly session: SessionId;
  readonly proof: SessionProof;
};

export type LogoutCommand =
  | { readonly kind: "request_logout"; readonly value: LogoutRequest }
  | { readonly kind: "answer_logout"; readonly value: LogoutAnswer };

export type LogoutReply =
  | { readonly kind: "logout_refused" }
  | { readonly kind: "logout_complete"; readonly value: Departure }
  | { readonly kind: "confirmation_page"; readonly value: SessionId }
  | { readonly kind: "cancel_page" }
  | { readonly kind: "stale_logout" }
  | { readonly kind: "logout_number_in_use" };

export type StoredLogout = {
  readonly logout: LogoutId;
  readonly record: LogoutRecord;
};

export type LogoutChange =
  | { readonly kind: "logout_unchanged" }
  | { readonly kind: "logout_stored"; readonly value: StoredLogout };

export type LogoutVerdict = {
  readonly reply: LogoutReply;
  readonly closing: Closing;
  readonly change: LogoutChange;
};

export type BasicSupport = "basic_accepted" | "basic_refused";

export type PublicClientSupport = "public_clients_accepted" | "public_clients_refused";

export type PublishedMethods = "basic_method_only" | "none_method_only" | "basic_and_none_methods";

export type PublishedScope = "openid_scope";

export type PublishedResponseType = "code_response_type";

export type PublishedResponseMode = "query_response_mode";

export type PublishedGrantType = "authorization_code_grant_type";

export type PublishedSubjectType = "public_subject_type";

export type PublishedSignature = "rs256_signature";

export type PublishedChallengeMethod = "s256_challenge_method";

export type PublishedParameter = "parameter_unsupported";

export type ClaimName = "claim_iss" | "claim_sub" | "claim_aud" | "claim_exp" | "claim_iat" | "claim_auth_time" | "claim_nonce" | "claim_sid";

export type PublishedClaims = {
  readonly issuerClaim: ClaimName;
  readonly subjectClaim: ClaimName;
  readonly audienceClaim: ClaimName;
  readonly expiryClaim: ClaimName;
  readonly issueTimeClaim: ClaimName;
  readonly authenticationTimeClaim: ClaimName;
  readonly nonceClaim: ClaimName;
  readonly sessionClaim: ClaimName;
};

export type MetadataDocument = {
  readonly authenticationMethods: PublishedMethods;
  readonly offeredScope: PublishedScope;
  readonly offeredResponseType: PublishedResponseType;
  readonly offeredResponseMode: PublishedResponseMode;
  readonly offeredGrantType: PublishedGrantType;
  readonly requestUriParameter: PublishedParameter;
  readonly requestParameter: PublishedParameter;
  readonly claimsParameter: PublishedParameter;
  readonly offeredSubjectType: PublishedSubjectType;
  readonly offeredSignature: PublishedSignature;
  readonly offeredChallenge: PublishedChallengeMethod;
  readonly listedClaims: PublishedClaims;
};

export type MetadataReply =
  | { readonly kind: "metadata_rejected" }
  | { readonly kind: "metadata_published"; readonly value: MetadataDocument };

export type ApplicationType = "web_application" | "native_application";

export type UriScheme = "https_scheme" | "http_scheme" | "scheme_with_period" | "scheme_without_period";

export type UriHost = "loopback_address" | "localhost_name" | "other_host";

export type FragmentPresence = "with_fragment" | "without_fragment";

export type WildcardPresence = "with_wildcard" | "without_wildcard";

export type UriParts = {
  readonly scheme: UriScheme;
  readonly host: UriHost;
  readonly fragment: FragmentPresence;
  readonly wildcard: WildcardPresence;
};

export type DeclaredUri =
  | { readonly kind: "relative_uri" }
  | { readonly kind: "absolute_uri"; readonly value: UriParts };

export type UriCheck = "uri_accepted" | "localhost_discouraged" | "private_scheme_discouraged" | "uri_not_absolute" | "fragment_refused" | "wildcard_refused" | "http_refused" | "scheme_refused";

export type PkcePolicy = "pkce_required" | "pkce_optional";

export type PkceCheck = "pkce_accepted" | "omission_discouraged" | "omission_refused";

export type AuthenticationMethod = "client_secret" | "client_key" | "no_client_authentication";

export type MethodCheck = "method_accepted" | "native_credentials_discouraged" | "secret_of_public_client" | "key_of_public_client" | "method_missing";

export type RedirectCount = "no_redirect_uris" | "some_redirect_uris";

export type Severity = "nothing_found" | "warned" | "refused";

export type ClientDeclaration = {
  readonly kind: ClientKind;
  readonly application: ApplicationType;
  readonly version: OauthVersion;
  readonly pkce: PkcePolicy;
  readonly method: AuthenticationMethod;
  readonly redirects: RedirectCount;
};

export type UriDifference = "same_uri" | "only_port_differs" | "uri_differs";

export type UriComparison = {
  readonly difference: UriDifference;
  readonly scheme: UriScheme;
  readonly host: UriHost;
};

export type RequestedClient =
  | { readonly kind: "no_client_id" }
  | { readonly kind: "repeated_client_id" }
  | { readonly kind: "unknown_client_id" }
  | { readonly kind: "known_client_id"; readonly value: ApplicationType };

export type RequestedRedirect =
  | { readonly kind: "redirect_uri_absent" }
  | { readonly kind: "redirect_uri_repeated" }
  | { readonly kind: "redirect_uri_sent"; readonly value: UriComparison };

export type AuthorizationRequest = {
  readonly client: RequestedClient;
  readonly redirect: RequestedRedirect;
};

export type RequestCheck = "may_redirect" | "client_refused" | "redirect_refused";

export type UserinfoReply =
  | { readonly kind: "userinfo_refused" }
  | { readonly kind: "userinfo_claims"; readonly value: UserId };

const unexpected = (_value: never, type: string): never => {
  throw new TypeError(`unexpected ${type}`);
};

const requireTime = (value: number): Time => {
  if (!isTime(value)) throw new RangeError("not a time");
  return value;
};

const nextTime = (previous: Time): Time => requireTime(previous + 1);

const timeAfter = (start: Time, duration: Duration): Time =>
  requireTime(start + duration);

const requireCount = (value: number): Count => {
  if (!isCount(value)) throw new RangeError("not a count");
  return value;
};

const nextCount = (previous: Count): Count => requireCount(previous + 1);

const requireRound = (value: number): Round => {
  if (!isRound(value)) throw new RangeError("not a round");
  return value;
};

const nextRound = (previous: Round): Round => requireRound(previous + 1);

export const stateCodesAt = (
  table: ReadonlyMap<AuthorizationCode, CodeState>,
  key: AuthorizationCode,
): CodeState => table.get(key) ?? { kind: "absent" };

export const stateTokensAt = (
  table: ReadonlyMap<TokenId, TokenSlot>,
  key: TokenId,
): TokenSlot => table.get(key) ?? { kind: "no_token" };

export const accessStateTermsAt = (
  table: ReadonlyMap<TokenId, TermsSlot>,
  key: TokenId,
): TermsSlot => table.get(key) ?? { kind: "no_terms" };

export const accessStateSessionsAt = (
  table: ReadonlyMap<SessionId, SessionStatus>,
  key: SessionId,
): SessionStatus => table.get(key) ?? "unknown_session";

export const sessionRecordConsentsAt = (
  table: ReadonlyMap<ClientId, ConsentMark>,
  key: ClientId,
): ConsentMark => table.get(key) ?? "not_consented";

export const attemptStateSourcesAt = (
  table: ReadonlyMap<AttemptSource, TallySlot>,
  key: AttemptSource,
): TallySlot => table.get(key) ?? { kind: "no_tally" };

export const attemptStatePairsAt = (
  table: ReadonlyMap<AttemptPair, TallySlot>,
  key: AttemptPair,
): TallySlot => table.get(key) ?? { kind: "no_tally" };

export const loginStateSessionsAt = (
  table: ReadonlyMap<SessionId, SessionSlot>,
  key: SessionId,
): SessionSlot => table.get(key) ?? { kind: "no_session" };

export const loginStateLoginsAt = (
  table: ReadonlyMap<LoginId, LoginSlot>,
  key: LoginId,
): LoginSlot => table.get(key) ?? { kind: "no_login" };

export const loginStateBindingsAt = (
  table: ReadonlyMap<AuthorizationCode, BindingSlot>,
  key: AuthorizationCode,
): BindingSlot => table.get(key) ?? { kind: "no_binding" };

export const identityStateNoncesAt = (
  table: ReadonlyMap<AuthorizationCode, NonceSlot>,
  key: AuthorizationCode,
): NonceSlot => table.get(key) ?? { kind: "no_nonce" };

export const logoutStateLogoutsAt = (
  table: ReadonlyMap<LogoutId, LogoutSlot>,
  key: LogoutId,
): LogoutSlot => table.get(key) ?? { kind: "no_logout" };

export const checkRedirect = (
  oauthVersion: OauthVersion,
  redirectMatch: RedirectMatch,
): RedirectCheck => {
  switch (redirectMatch) {
    case "same_redirect_uri":
      return "redirect_allowed";
    case "different_redirect_uri":
      return "redirect_mismatch";
    case "no_redirect_uri":
      switch (oauthVersion) {
        case "oauth_2_0":
          return "redirect_missing";
        case "oauth_2_1":
          return "redirect_allowed";
        default:
          return unexpected(oauthVersion, "OauthVersion");
      }
    default:
      return unexpected(redirectMatch, "RedirectMatch");
  }
};

export const checkClient = (
  clientMatch: ClientMatch,
  clientKind: ClientKind,
  clientAuthentication: ClientAuthentication,
): ClientCheck => {
  switch (clientAuthentication) {
    case "authenticated":
      return "client_accepted";
    case "no_credentials":
      switch (clientMatch) {
        case "same_client":
          switch (clientKind) {
            case "confidential":
              return "client_rejected";
            case "public":
              return "client_accepted";
            default:
              return unexpected(clientKind, "ClientKind");
          }
        case "different_client":
          return "client_accepted";
        default:
          return unexpected(clientMatch, "ClientMatch");
      }
    case "unauthenticated":
      return "client_rejected";
    default:
      return unexpected(clientAuthentication, "ClientAuthentication");
  }
};

export const checkAbsentPair = (
  oauthVersion: OauthVersion,
  clientKind: ClientKind,
): VerifierCheck => {
  switch (oauthVersion) {
    case "oauth_2_0":
      switch (clientKind) {
        case "confidential":
          return "verifier_allowed";
        case "public":
          return "verifier_unpaired";
        default:
          return unexpected(clientKind, "ClientKind");
      }
    case "oauth_2_1":
      return "verifier_unpaired";
    default:
      return unexpected(oauthVersion, "OauthVersion");
  }
};

export const checkVerifier = (
  oauthVersion: OauthVersion,
  clientKind: ClientKind,
  codeChallenge: CodeChallenge,
  verifierMatch: VerifierMatch,
): VerifierCheck => {
  switch (codeChallenge) {
    case "with_challenge":
      switch (verifierMatch) {
        case "verifier_matches":
          return "verifier_allowed";
        case "verifier_differs":
          return "verifier_mismatch";
        case "no_verifier":
          return "verifier_mismatch";
        default:
          return unexpected(verifierMatch, "VerifierMatch");
      }
    case "without_challenge":
      switch (verifierMatch) {
        case "verifier_matches":
          return "verifier_unpaired";
        case "verifier_differs":
          return "verifier_unpaired";
        case "no_verifier":
          return checkAbsentPair(oauthVersion, clientKind);
        default:
          return unexpected(verifierMatch, "VerifierMatch");
      }
    default:
      return unexpected(codeChallenge, "CodeChallenge");
  }
};

export const decide = (
  clientCheck: ClientCheck,
  clientMatch: ClientMatch,
  codeStatus: CodeStatus,
  redirectCheck: RedirectCheck,
  verifierCheck: VerifierCheck,
  timeliness: Timeliness,
): Redemption => {
  switch (clientCheck) {
    case "client_accepted":
      switch (clientMatch) {
        case "same_client":
          switch (redirectCheck) {
            case "redirect_allowed":
              switch (verifierCheck) {
                case "verifier_allowed":
                  switch (codeStatus) {
                    case "code_unused":
                      switch (timeliness) {
                        case "in_time":
                          return "redeem";
                        case "expired":
                          return "reject_grant";
                        default:
                          return unexpected(timeliness, "Timeliness");
                      }
                    case "code_redeemed":
                      return "report_replay";
                    default:
                      return unexpected(codeStatus, "CodeStatus");
                  }
                case "verifier_mismatch":
                  return "reject_grant";
                case "verifier_unpaired":
                  return "reject_request";
                default:
                  return unexpected(verifierCheck, "VerifierCheck");
              }
            case "redirect_mismatch":
              switch (verifierCheck) {
                case "verifier_allowed":
                  return "reject_grant";
                case "verifier_mismatch":
                  return "reject_grant";
                case "verifier_unpaired":
                  return "reject_request";
                default:
                  return unexpected(verifierCheck, "VerifierCheck");
              }
            case "redirect_missing":
              return "reject_request";
            default:
              return unexpected(redirectCheck, "RedirectCheck");
          }
        case "different_client":
          return "reject_grant";
        default:
          return unexpected(clientMatch, "ClientMatch");
      }
    case "client_rejected":
      return "reject_client";
    default:
      return unexpected(clientCheck, "ClientCheck");
  }
};

export const checkIssue = (
  oauthVersion: OauthVersion,
  clientKind: ClientKind,
  codeChallenge: CodeChallenge,
  noncePresence: NoncePresence,
): IssueCheck => {
  switch (codeChallenge) {
    case "with_challenge":
      return "issue_allowed";
    case "without_challenge":
      switch (oauthVersion) {
        case "oauth_2_0":
          switch (clientKind) {
            case "confidential":
              switch (noncePresence) {
                case "with_nonce":
                  return "issue_allowed";
                case "without_nonce":
                  return "challenge_missing";
                default:
                  return unexpected(noncePresence, "NoncePresence");
              }
            case "public":
              return "challenge_missing";
            default:
              return unexpected(clientKind, "ClientKind");
          }
        case "oauth_2_1":
          return "challenge_missing";
        default:
          return unexpected(oauthVersion, "OauthVersion");
      }
    default:
      return unexpected(codeChallenge, "CodeChallenge");
  }
};

export const initial: State = { clock: requireTime(0), codes: new Map(), tokens: new Map() };

export const matchClient = (client1: ClientId, client2: ClientId): ClientMatch =>
  client1 === client2 ? "same_client" : "different_client";

export const timelinessAt = (currentTime: Time, limit: Time): Timeliness =>
  currentTime < limit ? "in_time" : "expired";

export const exchangeWith = (
  state: State,
  presentation: Presentation,
  grant: Grant,
): Outcome => {
  const tokenSlot = stateTokensAt(state.tokens, presentation.token);
  switch (tokenSlot.kind) {
    case "no_token":
      return {
        kind: "happened",
        value: {
          kind: "code_exchanged",
          value: { code: presentation.code, granted: grant, token: presentation.token },
        },
      };
    case "token_of":
      return { kind: "no_event" };
    default:
      return unexpected(tokenSlot, "TokenSlot");
  }
};

export const replayOf = (
  presentation: Presentation,
  codeState: CodeState,
): Outcome => {
  switch (codeState.kind) {
    case "absent":
      return { kind: "no_event" };
    case "unused":
      return { kind: "no_event" };
    case "used": {
      const spent = codeState.value;
      return {
        kind: "happened",
        value: { kind: "replay_detected", value: { code: presentation.code, token: spent.token } },
      };
    }
    default:
      return unexpected(codeState, "CodeState");
  }
};

export const answer = (
  redemption: Redemption,
  state: State,
  presentation: Presentation,
  grant: Grant,
  codeState: CodeState,
): Outcome => {
  switch (redemption) {
    case "redeem":
      return exchangeWith(state, presentation, grant);
    case "report_replay":
      return replayOf(presentation, codeState);
    case "reject_client":
      return { kind: "no_event" };
    case "reject_grant":
      return { kind: "no_event" };
    case "reject_request":
      return { kind: "no_event" };
    default:
      return unexpected(redemption, "Redemption");
  }
};

export const numberedReply = (
  outcome: Outcome,
): Reply => {
  switch (outcome.kind) {
    case "no_event":
      return "host_reused_number";
    case "happened":
      return "accepted";
    default:
      return unexpected(outcome, "Outcome");
  }
};

export const numbered = (
  outcome: Outcome,
): Verdict => {
  return { reply: numberedReply(outcome), outcome };
};

export const replyFor = (
  redemption: Redemption,
  outcome: Outcome,
): Reply => {
  switch (redemption) {
    case "redeem":
      return numberedReply(outcome);
    case "report_replay":
      return "invalid_grant";
    case "reject_client":
      return "invalid_client";
    case "reject_grant":
      return "invalid_grant";
    case "reject_request":
      return "invalid_request";
    default:
      return unexpected(redemption, "Redemption");
  }
};

export const ruled = (
  redemption: Redemption,
  state: State,
  presentation: Presentation,
  grant: Grant,
  codeState: CodeState,
): Verdict => {
  return {
    reply: replyFor(redemption, answer(redemption, state, presentation, grant, codeState)),
    outcome: answer(redemption, state, presentation, grant, codeState),
  };
};

export const unknownCodeReply = (
  clientAuthentication: ClientAuthentication,
): Reply => {
  switch (clientAuthentication) {
    case "authenticated":
      return "invalid_grant";
    case "no_credentials":
      return "invalid_grant";
    case "unauthenticated":
      return "invalid_client";
    default:
      return unexpected(clientAuthentication, "ClientAuthentication");
  }
};

export const presentAt = (
  state: State,
  presentation: Presentation,
  codeState: CodeState,
): Verdict => {
  switch (codeState.kind) {
    case "absent":
      return { reply: unknownCodeReply(presentation.authentication), outcome: { kind: "no_event" } };
    case "unused": {
      const grant = codeState.value;
      const redemption = ((): Redemption => {
        const clientCheck = checkClient(
          matchClient(presentation.client, grant.client),
          grant.kind,
          presentation.authentication,
        );
        switch (clientCheck) {
          case "client_accepted": {
            const clientMatch = matchClient(presentation.client, grant.client);
            switch (clientMatch) {
              case "same_client": {
                const redirectCheck = checkRedirect(grant.version, presentation.redirect);
                switch (redirectCheck) {
                  case "redirect_allowed": {
                    const verifierCheck = checkVerifier(grant.version, grant.kind, grant.challenge, presentation.verifier);
                    switch (verifierCheck) {
                      case "verifier_allowed": {
                        const timeliness = timelinessAt(state.clock, grant.expiresAt);
                        switch (timeliness) {
                          case "in_time":
                            return "redeem";
                          case "expired":
                            return "reject_grant";
                          default:
                            return unexpected(timeliness, "Timeliness");
                        }
                      }
                      case "verifier_mismatch":
                        return "reject_grant";
                      case "verifier_unpaired":
                        return "reject_request";
                      default:
                        return unexpected(verifierCheck, "VerifierCheck");
                    }
                  }
                  case "redirect_mismatch": {
                    const verifierCheck2 = checkVerifier(grant.version, grant.kind, grant.challenge, presentation.verifier);
                    switch (verifierCheck2) {
                      case "verifier_allowed":
                        return "reject_grant";
                      case "verifier_mismatch":
                        return "reject_grant";
                      case "verifier_unpaired":
                        return "reject_request";
                      default:
                        return unexpected(verifierCheck2, "VerifierCheck");
                    }
                  }
                  case "redirect_missing":
                    return "reject_request";
                  default:
                    return unexpected(redirectCheck, "RedirectCheck");
                }
              }
              case "different_client":
                return "reject_grant";
              default:
                return unexpected(clientMatch, "ClientMatch");
            }
          }
          case "client_rejected":
            return "reject_client";
          default:
            return unexpected(clientCheck, "ClientCheck");
        }
      })();
      return ruled(redemption, state, presentation, grant, codeState);
    }
    case "used": {
      const spent = codeState.value;
      const redemption2 = ((): Redemption => {
        const clientCheck2 = checkClient(
          matchClient(presentation.client, spent.granted.client),
          spent.granted.kind,
          presentation.authentication,
        );
        switch (clientCheck2) {
          case "client_accepted": {
            const clientMatch2 = matchClient(presentation.client, spent.granted.client);
            switch (clientMatch2) {
              case "same_client": {
                const redirectCheck2 = checkRedirect(spent.granted.version, presentation.redirect);
                switch (redirectCheck2) {
                  case "redirect_allowed": {
                    const verifierCheck3 = checkVerifier(
                      spent.granted.version,
                      spent.granted.kind,
                      spent.granted.challenge,
                      presentation.verifier,
                    );
                    switch (verifierCheck3) {
                      case "verifier_allowed":
                        return "report_replay";
                      case "verifier_mismatch":
                        return "reject_grant";
                      case "verifier_unpaired":
                        return "reject_request";
                      default:
                        return unexpected(verifierCheck3, "VerifierCheck");
                    }
                  }
                  case "redirect_mismatch": {
                    const verifierCheck4 = checkVerifier(
                      spent.granted.version,
                      spent.granted.kind,
                      spent.granted.challenge,
                      presentation.verifier,
                    );
                    switch (verifierCheck4) {
                      case "verifier_allowed":
                        return "reject_grant";
                      case "verifier_mismatch":
                        return "reject_grant";
                      case "verifier_unpaired":
                        return "reject_request";
                      default:
                        return unexpected(verifierCheck4, "VerifierCheck");
                    }
                  }
                  case "redirect_missing":
                    return "reject_request";
                  default:
                    return unexpected(redirectCheck2, "RedirectCheck");
                }
              }
              case "different_client":
                return "reject_grant";
              default:
                return unexpected(clientMatch2, "ClientMatch");
            }
          }
          case "client_rejected":
            return "reject_client";
          default:
            return unexpected(clientCheck2, "ClientCheck");
        }
      })();
      return ruled(redemption2, state, presentation, spent.granted, codeState);
    }
    default:
      return unexpected(codeState, "CodeState");
  }
};

export const issueAt = (
  issuance: Issuance,
  codeState: CodeState,
): Outcome => {
  switch (codeState.kind) {
    case "absent":
      return { kind: "happened", value: { kind: "code_issued", value: issuance } };
    case "unused":
      return { kind: "no_event" };
    case "used":
      return { kind: "no_event" };
    default:
      return unexpected(codeState, "CodeState");
  }
};

export const issueChecked = (
  issueCheck: IssueCheck,
  verdict: Verdict,
): Verdict => {
  switch (issueCheck) {
    case "issue_allowed":
      return verdict;
    case "challenge_missing":
      return { reply: "invalid_request", outcome: { kind: "no_event" } };
    default:
      return unexpected(issueCheck, "IssueCheck");
  }
};

export const rule = (
  state: State,
  command: Command,
): Verdict => {
  switch (command.kind) {
    case "issue_code": {
      const issuance = command.value;
      return issueChecked(
        checkIssue(issuance.version, issuance.kind, issuance.challenge, issuance.nonce),
        numbered(issueAt(issuance, stateCodesAt(state.codes, issuance.code))),
      );
    }
    case "exchange_code": {
      const presentation = command.value;
      return presentAt(state, presentation, stateCodesAt(state.codes, presentation.code));
    }
    case "pass_time":
      return { reply: "accepted", outcome: { kind: "happened", value: { kind: "time_passed" } } };
    default:
      return unexpected(command, "Command");
  }
};

export const put = <Key, Value>(
  table: ReadonlyMap<Key, Value>,
  key: NoInfer<Key>,
  value: NoInfer<Value>,
): ReadonlyMap<Key, Value> => {
  try {
    return new Map(table).set(key, value);
  } catch {
    throw new TypeError("unexpected table");
  }
};

export const initialAccess: AccessState = { terms: new Map(), sessions: new Map() };

export const lifetimeWithin = (
  timeliness: Timeliness,
): LifetimeCheck => {
  switch (timeliness) {
    case "in_time":
      return "lifetime_too_long";
    case "expired":
      return "lifetime_allowed";
    default:
      return unexpected(timeliness, "Timeliness");
  }
};

export const checkLifetime = (
  currentTime1: Time,
  currentTime2: Time,
  duration2: Duration,
): LifetimeCheck => {
  const timeliness = timelinessAt(currentTime1, currentTime2);
  switch (timeliness) {
    case "in_time":
      return lifetimeWithin(timelinessAt(timeAfter(currentTime1, duration2), currentTime2));
    case "expired":
      return "lifetime_empty";
    default:
      return unexpected(timeliness, "Timeliness");
  }
};

export const grantChecked = (
  accessGrant: AccessGrant,
  lifetimeCheck: LifetimeCheck,
): GrantOutcome => {
  switch (lifetimeCheck) {
    case "lifetime_allowed":
      return {
        kind: "access_granted",
        value: { token: accessGrant.token, session: accessGrant.session, expiresAt: accessGrant.expiresAt },
      };
    case "lifetime_empty":
      return { kind: "nothing_granted" };
    case "lifetime_too_long":
      return { kind: "nothing_granted" };
    default:
      return unexpected(lifetimeCheck, "LifetimeCheck");
  }
};

export const grantFor = (
  accessGrant: AccessGrant,
  sessionStatus: SessionStatus,
  lifetimeCheck: LifetimeCheck,
): GrantOutcome => {
  switch (sessionStatus) {
    case "unknown_session":
      return { kind: "nothing_granted" };
    case "session_ongoing":
      return grantChecked(accessGrant, lifetimeCheck);
    case "session_ended":
      return { kind: "nothing_granted" };
    default:
      return unexpected(sessionStatus, "SessionStatus");
  }
};

export const grantAt = (
  accessGrant: AccessGrant,
  sessionStatus: SessionStatus,
  lifetimeCheck: LifetimeCheck,
  termsSlot: TermsSlot,
): GrantOutcome => {
  switch (termsSlot.kind) {
    case "no_terms":
      return grantFor(accessGrant, sessionStatus, lifetimeCheck);
    case "terms_of":
      return { kind: "nothing_granted" };
    default:
      return unexpected(termsSlot, "TermsSlot");
  }
};

export const grantAccess = (
  state: State,
  accessState: AccessState,
  accessGrant: AccessGrant,
): GrantOutcome => {
  return grantAt(
    accessGrant,
    accessStateSessionsAt(accessState.sessions, accessGrant.session),
    checkLifetime(state.clock, accessGrant.expiresAt, accessGrant.longest),
    accessStateTermsAt(accessState.terms, accessGrant.token),
  );
};

export const applyGrant = (
  accessState: AccessState,
  grantOutcome: GrantOutcome,
): AccessState => {
  switch (grantOutcome.kind) {
    case "nothing_granted":
      return accessState;
    case "access_granted": {
      const tokenTerms = grantOutcome.value;
      return {
        terms: put(accessState.terms, tokenTerms.token, { kind: "terms_of", value: tokenTerms }),
        sessions: accessState.sessions,
      };
    }
    default:
      return unexpected(grantOutcome, "GrantOutcome");
  }
};

export const decideAccess = (
  tokenStatus: TokenStatus,
  timeliness: Timeliness,
  sessionStatus: SessionStatus,
): AccessReply => {
  switch (tokenStatus) {
    case "active":
      switch (timeliness) {
        case "in_time":
          switch (sessionStatus) {
            case "unknown_session":
              return "invalid_token";
            case "session_ongoing":
              return "access_accepted";
            case "session_ended":
              return "invalid_token";
            default:
              return unexpected(sessionStatus, "SessionStatus");
          }
        case "expired":
          return "invalid_token";
        default:
          return unexpected(timeliness, "Timeliness");
      }
    case "revoked":
      return "invalid_token";
    default:
      return unexpected(tokenStatus, "TokenStatus");
  }
};

export const judgeTerms = (
  state: State,
  accessState: AccessState,
  tokenStatus: TokenStatus,
  termsSlot: TermsSlot,
): AccessReply => {
  switch (termsSlot.kind) {
    case "no_terms":
      return "invalid_token";
    case "terms_of": {
      const tokenTerms = termsSlot.value;
      return decideAccess(
        tokenStatus,
        timelinessAt(state.clock, tokenTerms.expiresAt),
        accessStateSessionsAt(accessState.sessions, tokenTerms.session),
      );
    }
    default:
      return unexpected(termsSlot, "TermsSlot");
  }
};

export const judgeToken = (
  state: State,
  accessState: AccessState,
  termsSlot: TermsSlot,
  tokenSlot: TokenSlot,
): AccessReply => {
  switch (tokenSlot.kind) {
    case "no_token":
      return "invalid_token";
    case "token_of": {
      const issuedToken = tokenSlot.value;
      return judgeTerms(state, accessState, issuedToken.status, termsSlot);
    }
    default:
      return unexpected(tokenSlot, "TokenSlot");
  }
};

export const judgeAccess = (
  state: State,
  accessState: AccessState,
  token: TokenId,
): AccessReply => {
  return judgeToken(
    state,
    accessState,
    accessStateTermsAt(accessState.terms, token),
    stateTokensAt(state.tokens, token),
  );
};

export const revoke = (
  tokenSlot: TokenSlot,
): TokenSlot => {
  switch (tokenSlot.kind) {
    case "no_token":
      return { kind: "no_token" };
    case "token_of": {
      const issuedToken = tokenSlot.value;
      return {
        kind: "token_of",
        value: { code: issuedToken.code, client: issuedToken.client, status: "revoked" },
      };
    }
    default:
      return unexpected(tokenSlot, "TokenSlot");
  }
};

export const apply = (
  state: State,
  event: Event,
): State => {
  switch (event.kind) {
    case "code_issued": {
      const issuance = event.value;
      return {
        clock: state.clock,
        codes: put(
          state.codes,
          issuance.code,
          {
            kind: "unused",
            value: {
              client: issuance.client,
              expiresAt: issuance.expiresAt,
              version: issuance.version,
              challenge: issuance.challenge,
              kind: issuance.kind,
            },
          },
        ),
        tokens: state.tokens,
      };
    }
    case "code_exchanged": {
      const exchangeRecord = event.value;
      return {
        clock: state.clock,
        codes: put(
          state.codes,
          exchangeRecord.code,
          { kind: "used", value: { granted: exchangeRecord.granted, token: exchangeRecord.token } },
        ),
        tokens: put(
          state.tokens,
          exchangeRecord.token,
          {
            kind: "token_of",
            value: { code: exchangeRecord.code, client: exchangeRecord.granted.client, status: "active" },
          },
        ),
      };
    }
    case "replay_detected": {
      const replayRecord = event.value;
      return {
        clock: state.clock,
        codes: state.codes,
        tokens: put(
          state.tokens,
          replayRecord.token,
          revoke(stateTokensAt(state.tokens, replayRecord.token)),
        ),
      };
    }
    case "time_passed":
      return { clock: nextTime(state.clock), codes: state.codes, tokens: state.tokens };
    default:
      return unexpected(event, "Event");
  }
};

export const matchNumber: {
  (identifier1: AuthorizationCode, identifier2: AuthorizationCode): NumberMatch;
  (identifier1: ClientId, identifier2: ClientId): NumberMatch;
  (identifier1: TokenId, identifier2: TokenId): NumberMatch;
  (identifier1: NonceValue, identifier2: NonceValue): NumberMatch;
  (identifier1: SessionId, identifier2: SessionId): NumberMatch;
  (identifier1: UserId, identifier2: UserId): NumberMatch;
  (identifier1: LoginId, identifier2: LoginId): NumberMatch;
  (identifier1: LogoutId, identifier2: LogoutId): NumberMatch;
  (identifier1: BrowserId, identifier2: BrowserId): NumberMatch;
  (identifier1: AttemptSource, identifier2: AttemptSource): NumberMatch;
  (identifier1: AttemptPair, identifier2: AttemptPair): NumberMatch;
  (identifier1: Round, identifier2: Round): NumberMatch;
} = (identifier1: string | number, identifier2: string | number): NumberMatch =>
  identifier1 === identifier2 ? "numbers_match" : "numbers_differ";

export const statusOf = (
  sessionSlot: SessionSlot,
): SessionStatus => {
  switch (sessionSlot.kind) {
    case "no_session":
      return "unknown_session";
    case "session_running":
      return "session_ongoing";
    case "session_finished":
      return "session_ended";
    default:
      return unexpected(sessionSlot, "SessionSlot");
  }
};

export const startSession = (
  currentTime: Time,
  sessionLimits: SessionLimits,
  user: UserId,
): SessionRecord => {
  return {
    user,
    signedInAt: currentTime,
    idleUntil: timeAfter(currentTime, sessionLimits.idle),
    expiresAt: timeAfter(currentTime, sessionLimits.longest),
    consents: new Map(),
  };
};

export const touchSession = (
  currentTime: Time,
  sessionLimits: SessionLimits,
  sessionRecord: SessionRecord,
): SessionRecord => {
  return {
    user: sessionRecord.user,
    signedInAt: sessionRecord.signedInAt,
    idleUntil: timeAfter(currentTime, sessionLimits.idle),
    expiresAt: sessionRecord.expiresAt,
    consents: sessionRecord.consents,
  };
};

export const addConsent = (
  sessionRecord: SessionRecord,
  client: ClientId,
): SessionRecord => {
  return {
    user: sessionRecord.user,
    signedInAt: sessionRecord.signedInAt,
    idleUntil: sessionRecord.idleUntil,
    expiresAt: sessionRecord.expiresAt,
    consents: put(sessionRecord.consents, client, "consented"),
  };
};

export const bothInTime = (
  timeliness1: Timeliness,
  timeliness2: Timeliness,
): Timeliness => {
  switch (timeliness1) {
    case "in_time":
      return timeliness2;
    case "expired":
      return "expired";
    default:
      return unexpected(timeliness1, "Timeliness");
  }
};

export const sessionStanding = (
  currentTime: Time,
  sessionRecord: SessionRecord,
): Timeliness => {
  return bothInTime(
    timelinessAt(currentTime, sessionRecord.idleUntil),
    timelinessAt(currentTime, sessionRecord.expiresAt),
  );
};

export const presentedSlot = (
  sessionProof: SessionProof,
  sessionSlot: SessionSlot,
): SessionSlot => {
  switch (sessionProof) {
    case "session_proven":
      return sessionSlot;
    case "session_unproven":
      return { kind: "no_session" };
    default:
      return unexpected(sessionProof, "SessionProof");
  }
};

export const presenceWithin = (
  timeliness: Timeliness,
  sessionRecord: SessionRecord,
): Presence => {
  switch (timeliness) {
    case "in_time":
      return { kind: "signed_in", value: sessionRecord };
    case "expired":
      return { kind: "nobody" };
    default:
      return unexpected(timeliness, "Timeliness");
  }
};

export const presenceOf = (
  currentTime: Time,
  sessionSlot: SessionSlot,
): Presence => {
  switch (sessionSlot.kind) {
    case "no_session":
      return { kind: "nobody" };
    case "session_running": {
      const sessionRecord = sessionSlot.value;
      return presenceWithin(sessionStanding(currentTime, sessionRecord), sessionRecord);
    }
    case "session_finished":
      return { kind: "nobody" };
    default:
      return unexpected(sessionSlot, "SessionSlot");
  }
};

export const presenceAt = (
  currentTime: Time,
  sessionProof: SessionProof,
  sessionSlot: SessionSlot,
): Presence => {
  return presenceOf(currentTime, presentedSlot(sessionProof, sessionSlot));
};

export const finishedSlot = (
  sessionSlot: SessionSlot,
): SessionSlot => {
  switch (sessionSlot.kind) {
    case "no_session":
      return { kind: "no_session" };
    case "session_running":
      return { kind: "session_finished" };
    case "session_finished":
      return { kind: "session_finished" };
    default:
      return unexpected(sessionSlot, "SessionSlot");
  }
};

export const initialAttempts: AttemptState = { sources: new Map(), pairs: new Map() };

export const roomUnder = (currentCount: Count, limit: Count): RoomCheck =>
  currentCount < limit ? "room_left" : "no_room";

export const oneFewer = (previous: Count): Count =>
  requireCount(previous === 0 ? 0 : previous - 1);

export const freshTally = (
  currentTime: Time,
  duration2: Duration,
  currentRound: Round,
): AttemptTally => {
  return { made: requireCount(0), until: timeAfter(currentTime, duration2), round: currentRound };
};

export const keptTally = (
  timeliness: Timeliness,
  roomCheck: RoomCheck,
  attemptTally1: AttemptTally,
  attemptTally2: AttemptTally,
): AttemptTally => {
  switch (timeliness) {
    case "in_time":
      switch (roomCheck) {
        case "room_left":
          return attemptTally1;
        case "no_room":
          return attemptTally2;
        default:
          return unexpected(roomCheck, "RoomCheck");
      }
    case "expired":
      return attemptTally2;
    default:
      return unexpected(timeliness, "Timeliness");
  }
};

export const runningTally = (
  currentTime: Time,
  duration2: Duration,
  tallySlot: TallySlot,
): AttemptTally => {
  switch (tallySlot.kind) {
    case "no_tally":
      return freshTally(currentTime, duration2, requireRound(0));
    case "tally_held": {
      const attemptTally = tallySlot.value;
      return keptTally(
        timelinessAt(currentTime, attemptTally.until),
        roomUnder(requireCount(0), attemptTally.made),
        attemptTally,
        freshTally(currentTime, duration2, attemptTally.round),
      );
    }
    default:
      return unexpected(tallySlot, "TallySlot");
  }
};

export const countedOnce = (
  attemptTally: AttemptTally,
): AttemptTally => {
  return { made: nextCount(attemptTally.made), until: attemptTally.until, round: attemptTally.round };
};

export const turnedDown = (
  currentTime: Time,
): AttemptVerdict => {
  return {
    reply: { kind: "attempt_limited", value: currentTime },
    fromSource: { kind: "source_unchanged" },
    fromPair: { kind: "pair_unchanged" },
  };
};

export const admitBoth = (
  attemptRequest: AttemptRequest,
  attemptTally1: AttemptTally,
  attemptTally2: AttemptTally,
): AttemptVerdict => {
  return {
    reply: { kind: "attempt_admitted" },
    fromSource: {
      kind: "source_stored",
      value: { source: attemptRequest.source, record: countedOnce(attemptTally1) },
    },
    fromPair: {
      kind: "pair_stored",
      value: { pair: attemptRequest.pair, record: countedOnce(attemptTally2) },
    },
  };
};

export const judgePairRoom = (
  roomCheck: RoomCheck,
  attemptRequest: AttemptRequest,
  attemptTally1: AttemptTally,
  attemptTally2: AttemptTally,
): AttemptVerdict => {
  switch (roomCheck) {
    case "room_left":
      return admitBoth(attemptRequest, attemptTally1, attemptTally2);
    case "no_room":
      return turnedDown(attemptTally2.until);
    default:
      return unexpected(roomCheck, "RoomCheck");
  }
};

export const judgeRooms = (
  roomCheck1: RoomCheck,
  roomCheck2: RoomCheck,
  attemptRequest: AttemptRequest,
  attemptTally1: AttemptTally,
  attemptTally2: AttemptTally,
): AttemptVerdict => {
  switch (roomCheck1) {
    case "room_left":
      return judgePairRoom(roomCheck2, attemptRequest, attemptTally1, attemptTally2);
    case "no_room":
      return turnedDown(attemptTally1.until);
    default:
      return unexpected(roomCheck1, "RoomCheck");
  }
};

export const judgeAttempt = (
  attemptLimits: AttemptLimits,
  attemptRequest: AttemptRequest,
  attemptTally1: AttemptTally,
  attemptTally2: AttemptTally,
): AttemptVerdict => {
  return judgeRooms(
    roomUnder(attemptTally1.made, attemptLimits.sourceLimit),
    roomUnder(attemptTally2.made, attemptLimits.pairLimit),
    attemptRequest,
    attemptTally1,
    attemptTally2,
  );
};

export const clearedTally = (
  currentTime: Time,
  tallySlot: TallySlot,
): AttemptTally => {
  switch (tallySlot.kind) {
    case "no_tally":
      return { made: requireCount(0), until: currentTime, round: requireRound(0) };
    case "tally_held": {
      const attemptTally = tallySlot.value;
      return { made: requireCount(0), until: attemptTally.until, round: nextRound(attemptTally.round) };
    }
    default:
      return unexpected(tallySlot, "TallySlot");
  }
};

export const clearPair = (
  currentTime: Time,
  pair: AttemptPair,
  tallySlot: TallySlot,
): AttemptVerdict => {
  return {
    reply: { kind: "failures_cleared" },
    fromSource: { kind: "source_unchanged" },
    fromPair: { kind: "pair_stored", value: { pair, record: clearedTally(currentTime, tallySlot) } },
  };
};

export const takenBack = (
  attemptTally: AttemptTally,
): AttemptTally => {
  return { made: oneFewer(attemptTally.made), until: attemptTally.until, round: attemptTally.round };
};

export const returnOne = (
  pair: AttemptPair,
  attemptTally: AttemptTally,
): AttemptVerdict => {
  return {
    reply: { kind: "attempt_returned" },
    fromSource: { kind: "source_unchanged" },
    fromPair: { kind: "pair_stored", value: { pair, record: takenBack(attemptTally) } },
  };
};

export const returnNone: AttemptVerdict = {
  reply: { kind: "nothing_returned" },
  fromSource: { kind: "source_unchanged" },
  fromPair: { kind: "pair_unchanged" },
};

export const returnMatching = (
  timeliness: Timeliness,
  numberMatch1: NumberMatch,
  numberMatch2: NumberMatch,
  roomCheck: RoomCheck,
  pair: AttemptPair,
  attemptTally: AttemptTally,
): AttemptVerdict => {
  switch (timeliness) {
    case "in_time":
      switch (numberMatch1) {
        case "numbers_match":
          switch (numberMatch2) {
            case "numbers_match":
              switch (roomCheck) {
                case "room_left":
                  return returnOne(pair, attemptTally);
                case "no_room":
                  return {
                    reply: { kind: "nothing_returned" },
                    fromSource: { kind: "source_unchanged" },
                    fromPair: { kind: "pair_unchanged" },
                  };
                default:
                  return unexpected(roomCheck, "RoomCheck");
              }
            case "numbers_differ":
              return {
                reply: { kind: "nothing_returned" },
                fromSource: { kind: "source_unchanged" },
                fromPair: { kind: "pair_unchanged" },
              };
            default:
              return unexpected(numberMatch2, "NumberMatch");
          }
        case "numbers_differ":
          return {
            reply: { kind: "nothing_returned" },
            fromSource: { kind: "source_unchanged" },
            fromPair: { kind: "pair_unchanged" },
          };
        default:
          return unexpected(numberMatch1, "NumberMatch");
      }
    case "expired":
      return {
        reply: { kind: "nothing_returned" },
        fromSource: { kind: "source_unchanged" },
        fromPair: { kind: "pair_unchanged" },
      };
    default:
      return unexpected(timeliness, "Timeliness");
  }
};

export const matchEnds = (
  timeliness1: Timeliness,
  timeliness2: Timeliness,
): NumberMatch => {
  switch (timeliness1) {
    case "in_time":
      return "numbers_differ";
    case "expired":
      switch (timeliness2) {
        case "in_time":
          return "numbers_differ";
        case "expired":
          return "numbers_match";
        default:
          return unexpected(timeliness2, "Timeliness");
      }
    default:
      return unexpected(timeliness1, "Timeliness");
  }
};

export const returnTo = (
  currentTime: Time,
  attemptReturn: AttemptReturn,
  tallySlot: TallySlot,
): AttemptVerdict => {
  switch (tallySlot.kind) {
    case "no_tally":
      return {
        reply: { kind: "nothing_returned" },
        fromSource: { kind: "source_unchanged" },
        fromPair: { kind: "pair_unchanged" },
      };
    case "tally_held": {
      const attemptTally = tallySlot.value;
      return returnMatching(
        timelinessAt(currentTime, attemptTally.until),
        matchEnds(
          timelinessAt(attemptTally.until, attemptReturn.until),
          timelinessAt(attemptReturn.until, attemptTally.until),
        ),
        matchNumber(attemptTally.round, attemptReturn.round),
        roomUnder(requireCount(0), attemptTally.made),
        attemptReturn.pair,
        attemptTally,
      );
    }
    default:
      return unexpected(tallySlot, "TallySlot");
  }
};

export const attemptRule = (
  state: State,
  attemptState: AttemptState,
  attemptLimits: AttemptLimits,
  attemptCommand: AttemptCommand,
): AttemptVerdict => {
  switch (attemptCommand.kind) {
    case "reserve_attempt": {
      const attemptRequest = attemptCommand.value;
      return judgeAttempt(
        attemptLimits,
        attemptRequest,
        runningTally(
          state.clock,
          attemptLimits.window,
          attemptStateSourcesAt(attemptState.sources, attemptRequest.source),
        ),
        runningTally(
          state.clock,
          attemptLimits.window,
          attemptStatePairsAt(attemptState.pairs, attemptRequest.pair),
        ),
      );
    }
    case "clear_failures": {
      const pair = attemptCommand.value;
      return clearPair(state.clock, pair, attemptStatePairsAt(attemptState.pairs, pair));
    }
    case "return_attempt": {
      const attemptReturn = attemptCommand.value;
      return returnTo(
        state.clock,
        attemptReturn,
        attemptStatePairsAt(attemptState.pairs, attemptReturn.pair),
      );
    }
    default:
      return unexpected(attemptCommand, "AttemptCommand");
  }
};

export const storeSource = (
  attemptState: AttemptState,
  sourceChange: SourceChange,
): AttemptState => {
  switch (sourceChange.kind) {
    case "source_unchanged":
      return attemptState;
    case "source_stored": {
      const storedSource = sourceChange.value;
      return {
        sources: put(
          attemptState.sources,
          storedSource.source,
          { kind: "tally_held", value: storedSource.record },
        ),
        pairs: attemptState.pairs,
      };
    }
    default:
      return unexpected(sourceChange, "SourceChange");
  }
};

export const storePair = (
  attemptState: AttemptState,
  pairChange: PairChange,
): AttemptState => {
  switch (pairChange.kind) {
    case "pair_unchanged":
      return attemptState;
    case "pair_stored": {
      const storedPair = pairChange.value;
      return {
        sources: attemptState.sources,
        pairs: put(attemptState.pairs, storedPair.pair, { kind: "tally_held", value: storedPair.record }),
      };
    }
    default:
      return unexpected(pairChange, "PairChange");
  }
};

export const applyAttempt = (
  attemptState: AttemptState,
  attemptVerdict: AttemptVerdict,
): AttemptState => {
  return storePair(storeSource(attemptState, attemptVerdict.fromSource), attemptVerdict.fromPair);
};

export const trustAudience = (
  hintAudience: HintAudience,
): HintTrust => {
  switch (hintAudience.kind) {
    case "single_audience": {
      const client = hintAudience.value;
      return { kind: "names_client", value: client };
    }
    case "unusable_audience":
      return { kind: "untrusted" };
    default:
      return unexpected(hintAudience, "HintAudience");
  }
};

export const trustParts = (
  hintSignature: HintSignature,
  algorithmMatch: AlgorithmMatch,
  keyMatch: KeyMatch,
  issuerMatch: IssuerMatch,
  subjectPresence: SubjectPresence,
  hintAudience: HintAudience,
): HintTrust => {
  switch (hintSignature) {
    case "signature_verified":
      switch (algorithmMatch) {
        case "expected_algorithm":
          switch (keyMatch) {
            case "own_key":
              switch (issuerMatch) {
                case "own_issuer":
                  switch (subjectPresence) {
                    case "with_subject":
                      return trustAudience(hintAudience);
                    case "without_subject":
                      return { kind: "untrusted" };
                    default:
                      return unexpected(subjectPresence, "SubjectPresence");
                  }
                case "other_issuer":
                  return { kind: "untrusted" };
                default:
                  return unexpected(issuerMatch, "IssuerMatch");
              }
            case "other_key":
              return { kind: "untrusted" };
            default:
              return unexpected(keyMatch, "KeyMatch");
          }
        case "other_algorithm":
          return { kind: "untrusted" };
        default:
          return unexpected(algorithmMatch, "AlgorithmMatch");
      }
    case "signature_unverified":
      return { kind: "untrusted" };
    default:
      return unexpected(hintSignature, "HintSignature");
  }
};

export const trustClaims = (
  hintClaims: HintClaims,
): HintTrust => {
  return trustParts(
    hintClaims.signature,
    hintClaims.algorithm,
    hintClaims.key,
    hintClaims.issuer,
    hintClaims.subject,
    hintClaims.audience,
  );
};

export const trustHint = (
  logoutHint: LogoutHint,
): HintTrust => {
  switch (logoutHint.kind) {
    case "no_hint":
      return { kind: "names_nobody" };
    case "unreadable_hint":
      return { kind: "untrusted" };
    case "readable_hint": {
      const hintClaims = logoutHint.value;
      return trustClaims(hintClaims);
    }
    default:
      return unexpected(logoutHint, "LogoutHint");
  }
};

export const matchAsked = (
  askedClient: AskedClient,
  client: ClientId,
): ClientMatch => {
  switch (askedClient.kind) {
    case "client_omitted":
      return "same_client";
    case "client_asked": {
      const client2 = askedClient.value;
      return matchClient(client2, client);
    }
    default:
      return unexpected(askedClient, "AskedClient");
  }
};

export const departUnnamed = (
  clientMatch: ClientMatch,
  returnUri: ReturnUri,
): DepartureCheck => {
  switch (clientMatch) {
    case "same_client":
      switch (returnUri) {
        case "return_uri_absent":
          return { kind: "departure_allowed", value: { kind: "stays" } };
        case "return_uri_registered":
          return { kind: "departure_allowed", value: { kind: "stays" } };
        case "return_uri_unregistered":
          return { kind: "departure_refused" };
        default:
          return unexpected(returnUri, "ReturnUri");
      }
    case "different_client":
      return { kind: "departure_refused" };
    default:
      return unexpected(clientMatch, "ClientMatch");
  }
};

export const departRegistered = (
  clientMatch: ClientMatch,
  client: ClientId,
): DepartureCheck => {
  switch (clientMatch) {
    case "same_client":
      return { kind: "departure_allowed", value: { kind: "returns_to", value: client } };
    case "different_client":
      return { kind: "departure_refused" };
    default:
      return unexpected(clientMatch, "ClientMatch");
  }
};

export const departNamed = (
  clientMatch1: ClientMatch,
  clientMatch2: ClientMatch,
  client: ClientId,
  returnUri: ReturnUri,
): DepartureCheck => {
  switch (clientMatch1) {
    case "same_client":
      switch (returnUri) {
        case "return_uri_absent":
          return { kind: "departure_allowed", value: { kind: "stays" } };
        case "return_uri_registered":
          return departRegistered(clientMatch2, client);
        case "return_uri_unregistered":
          return { kind: "departure_refused" };
        default:
          return unexpected(returnUri, "ReturnUri");
      }
    case "different_client":
      return { kind: "departure_refused" };
    default:
      return unexpected(clientMatch1, "ClientMatch");
  }
};

export const depart = (
  hintTrust: HintTrust,
  departureRequest: DepartureRequest,
): DepartureCheck => {
  switch (hintTrust.kind) {
    case "names_nobody":
      return departUnnamed(
        matchAsked(departureRequest.asked, departureRequest.registered),
        departureRequest.uri,
      );
    case "names_client": {
      const client = hintTrust.value;
      return departNamed(
        matchAsked(departureRequest.asked, client),
        matchClient(client, departureRequest.registered),
        client,
        departureRequest.uri,
      );
    }
    case "untrusted":
      return { kind: "departure_refused" };
    default:
      return unexpected(hintTrust, "HintTrust");
  }
};

export const chooseDeparture = (
  departureRequest: DepartureRequest,
): DepartureCheck => {
  return depart(trustHint(departureRequest.hint), departureRequest);
};

export const promptAsked = (
  demand1: Demand,
  demand2: Demand,
): Prompt => {
  switch (demand1) {
    case "demanded":
      return "ask_sign_in";
    case "undemanded":
      switch (demand2) {
        case "demanded":
          return "ask_consent";
        case "undemanded":
          return "ask_nothing";
        default:
          return unexpected(demand2, "Demand");
      }
    default:
      return unexpected(demand1, "Demand");
  }
};

export const readAlone = (
  demand1: Demand,
  demand2: Demand,
  demand3: Demand,
): PromptReading => {
  switch (demand1) {
    case "demanded":
      return { kind: "prompt_conflict" };
    case "undemanded":
      switch (demand2) {
        case "demanded":
          return { kind: "prompt_conflict" };
        case "undemanded":
          switch (demand3) {
            case "demanded":
              return { kind: "prompt_conflict" };
            case "undemanded":
              return { kind: "prompt_read", value: "silent" };
            default:
              return unexpected(demand3, "Demand");
          }
        default:
          return unexpected(demand2, "Demand");
      }
    default:
      return unexpected(demand1, "Demand");
  }
};

export const readPrompt = (
  demand1: Demand,
  demand2: Demand,
  demand3: Demand,
  demand4: Demand,
): PromptReading => {
  switch (demand1) {
    case "demanded":
      return readAlone(demand2, demand3, demand4);
    case "undemanded":
      return { kind: "prompt_read", value: promptAsked(demand3, demand4) };
    default:
      return unexpected(demand1, "Demand");
  }
};

export const matchExpected = (
  expectedUser: ExpectedUser,
  user: UserId,
): NumberMatch => {
  switch (expectedUser.kind) {
    case "anyone":
      return "numbers_match";
    case "only_user": {
      const user2 = expectedUser.value;
      return matchNumber(user2, user);
    }
    default:
      return unexpected(expectedUser, "ExpectedUser");
  }
};

export const withinAge = (
  timeliness: Timeliness,
  currentTime1: Time,
  currentTime2: Time,
  duration2: Duration,
): Timeliness => {
  return bothInTime(timeliness, timelinessAt(currentTime1, nextTime(timeAfter(currentTime2, duration2))));
};

export const recency = (
  currentTime1: Time,
  currentTime2: Time,
  ageLimit: AgeLimit,
): Timeliness => {
  switch (ageLimit.kind) {
    case "any_age":
      return "in_time";
    case "at_most": {
      const duration2 = ageLimit.value;
      return withinAge(
        timelinessAt(currentTime2, timeAfter(currentTime2, duration2)),
        currentTime1,
        currentTime2,
        duration2,
      );
    }
    default:
      return unexpected(ageLimit, "AgeLimit");
  }
};

export const reuseMatching = (
  numberMatch: NumberMatch,
  sessionRecord: SessionRecord,
): Reuse => {
  switch (numberMatch) {
    case "numbers_match":
      return { kind: "reusable", value: sessionRecord };
    case "numbers_differ":
      return { kind: "not_reusable" };
    default:
      return unexpected(numberMatch, "NumberMatch");
  }
};

export const reuseRecent = (
  timeliness: Timeliness,
  expectedUser: ExpectedUser,
  sessionRecord: SessionRecord,
): Reuse => {
  switch (timeliness) {
    case "in_time":
      return reuseMatching(matchExpected(expectedUser, sessionRecord.user), sessionRecord);
    case "expired":
      return { kind: "not_reusable" };
    default:
      return unexpected(timeliness, "Timeliness");
  }
};

export const reuseOf = (
  currentTime: Time,
  presence: Presence,
  ageLimit: AgeLimit,
  expectedUser: ExpectedUser,
): Reuse => {
  switch (presence.kind) {
    case "nobody":
      return { kind: "not_reusable" };
    case "signed_in": {
      const sessionRecord = presence.value;
      return reuseRecent(
        recency(currentTime, sessionRecord.signedInAt, ageLimit),
        expectedUser,
        sessionRecord,
      );
    }
    default:
      return unexpected(presence, "Presence");
  }
};

export const silentConsented = (
  consentMark: ConsentMark,
  sessionRecord: SessionRecord,
): Step => {
  switch (consentMark) {
    case "not_consented":
      return { kind: "consent_required" };
    case "consented":
      return { kind: "proceed", value: sessionRecord };
    default:
      return unexpected(consentMark, "ConsentMark");
  }
};

export const silentStep = (
  reuse: Reuse,
  client: ClientId,
): Step => {
  switch (reuse.kind) {
    case "not_reusable":
      return { kind: "sign_in_required" };
    case "reusable": {
      const sessionRecord = reuse.value;
      return silentConsented(sessionRecordConsentsAt(sessionRecord.consents, client), sessionRecord);
    }
    default:
      return unexpected(reuse, "Reuse");
  }
};

export const consentStep = (
  reuse: Reuse,
): Step => {
  switch (reuse.kind) {
    case "not_reusable":
      return { kind: "demand_sign_in" };
    case "reusable": {
      const sessionRecord = reuse.value;
      return { kind: "demand_consent", value: sessionRecord };
    }
    default:
      return unexpected(reuse, "Reuse");
  }
};

export const nothingConsented = (
  consentMark: ConsentMark,
  sessionRecord: SessionRecord,
): Step => {
  switch (consentMark) {
    case "not_consented":
      return { kind: "demand_consent", value: sessionRecord };
    case "consented":
      return { kind: "proceed", value: sessionRecord };
    default:
      return unexpected(consentMark, "ConsentMark");
  }
};

export const nothingStep = (
  reuse: Reuse,
  client: ClientId,
): Step => {
  switch (reuse.kind) {
    case "not_reusable":
      return { kind: "demand_sign_in" };
    case "reusable": {
      const sessionRecord = reuse.value;
      return nothingConsented(sessionRecordConsentsAt(sessionRecord.consents, client), sessionRecord);
    }
    default:
      return unexpected(reuse, "Reuse");
  }
};

export const chooseStep = (
  prompt: Prompt,
  reuse: Reuse,
  client: ClientId,
): Step => {
  switch (prompt) {
    case "silent":
      return silentStep(reuse, client);
    case "ask_sign_in":
      return { kind: "demand_sign_in" };
    case "ask_consent":
      return consentStep(reuse);
    case "ask_nothing":
      return nothingStep(reuse, client);
    default:
      return unexpected(prompt, "Prompt");
  }
};

export const initialLogin: LoginState = { sessions: new Map(), logins: new Map(), bindings: new Map() };

export const noEffect: LoginEffect = {
  session: { kind: "session_unchanged" },
  first: { kind: "closes_nothing" },
  second: { kind: "closes_nothing" },
  login: { kind: "login_unchanged" },
  binding: { kind: "code_unbound" },
};

export const unchangedWith = (
  loginReply: LoginReply,
): LoginVerdict => {
  return {
    reply: loginReply,
    effect: {
      session: { kind: "session_unchanged" },
      first: { kind: "closes_nothing" },
      second: { kind: "closes_nothing" },
      login: { kind: "login_unchanged" },
      binding: { kind: "code_unbound" },
    },
  };
};

export const whenLoginFree = (
  loginSlot: LoginSlot,
  loginVerdict: LoginVerdict,
): LoginVerdict => {
  switch (loginSlot.kind) {
    case "no_login":
      return loginVerdict;
    case "login_of":
      return unchangedWith("number_in_use");
    default:
      return unexpected(loginSlot, "LoginSlot");
  }
};

export const whenCodeFree = (
  bindingSlot: BindingSlot,
  loginVerdict: LoginVerdict,
): LoginVerdict => {
  switch (bindingSlot.kind) {
    case "no_binding":
      return loginVerdict;
    case "bound_to":
      return unchangedWith("number_in_use");
    default:
      return unexpected(bindingSlot, "BindingSlot");
  }
};

export const newLogin = (
  currentTime: Time,
  sessionLimits: SessionLimits,
  loginRequest: LoginRequest,
  loginProgress: LoginProgress,
): LoginRecord => {
  return {
    browser: loginRequest.browser,
    client: loginRequest.client,
    expiresAt: timeAfter(currentTime, sessionLimits.loginLifetime),
    expected: loginRequest.expected,
    opened: { kind: "none_opened" },
    progress: loginProgress,
  };
};

export const askUser = (
  currentTime: Time,
  sessionLimits: SessionLimits,
  loginRequest: LoginRequest,
): LoginVerdict => {
  return {
    reply: "sign_in_page",
    effect: {
      session: { kind: "session_unchanged" },
      first: { kind: "closes_nothing" },
      second: { kind: "closes_nothing" },
      login: {
        kind: "login_stored",
        value: {
          login: loginRequest.login,
          record: newLogin(currentTime, sessionLimits, loginRequest, { kind: "awaiting_user" }),
        },
      },
      binding: { kind: "code_unbound" },
    },
  };
};

export const askAgreement = (
  currentTime: Time,
  sessionLimits: SessionLimits,
  loginRequest: LoginRequest,
  sessionRecord: SessionRecord,
): LoginVerdict => {
  return {
    reply: "consent_page",
    effect: {
      session: {
        kind: "session_stored",
        value: {
          session: loginRequest.session,
          record: touchSession(currentTime, sessionLimits, sessionRecord),
        },
      },
      first: { kind: "closes_nothing" },
      second: { kind: "closes_nothing" },
      login: {
        kind: "login_stored",
        value: {
          login: loginRequest.login,
          record: newLogin(
            currentTime,
            sessionLimits,
            loginRequest,
            {
              kind: "awaiting_consent",
              value: { user: sessionRecord.user, at: sessionRecord.signedInAt },
            },
          ),
        },
      },
      binding: { kind: "code_unbound" },
    },
  };
};

export const issueDirectly = (
  currentTime: Time,
  sessionLimits: SessionLimits,
  loginRequest: LoginRequest,
  sessionRecord: SessionRecord,
): LoginVerdict => {
  return {
    reply: "code_allowed",
    effect: {
      session: {
        kind: "session_stored",
        value: {
          session: loginRequest.session,
          record: touchSession(currentTime, sessionLimits, sessionRecord),
        },
      },
      first: { kind: "closes_nothing" },
      second: { kind: "closes_nothing" },
      login: { kind: "login_unchanged" },
      binding: {
        kind: "code_bound",
        value: {
          code: loginRequest.code,
          record: {
            client: loginRequest.client,
            user: sessionRecord.user,
            session: loginRequest.session,
            signedInAt: sessionRecord.signedInAt,
          },
        },
      },
    },
  };
};

export const decideRequest = (
  step: Step,
  currentTime: Time,
  sessionLimits: SessionLimits,
  loginRequest: LoginRequest,
  loginSlot: LoginSlot,
  bindingSlot: BindingSlot,
): LoginVerdict => {
  switch (step.kind) {
    case "demand_sign_in":
      return whenLoginFree(loginSlot, askUser(currentTime, sessionLimits, loginRequest));
    case "demand_consent": {
      const sessionRecord = step.value;
      return whenLoginFree(
        loginSlot,
        askAgreement(currentTime, sessionLimits, loginRequest, sessionRecord),
      );
    }
    case "proceed": {
      const sessionRecord2 = step.value;
      return whenCodeFree(
        bindingSlot,
        issueDirectly(currentTime, sessionLimits, loginRequest, sessionRecord2),
      );
    }
    case "sign_in_required":
      return unchangedWith("login_required");
    case "consent_required":
      return unchangedWith("consent_needed");
    default:
      return unexpected(step, "Step");
  }
};

export const requestAt = (
  currentTime: Time,
  loginState: LoginState,
  sessionLimits: SessionLimits,
  loginRequest: LoginRequest,
): LoginVerdict => {
  return decideRequest(
    chooseStep(
      loginRequest.prompt,
      reuseOf(
        currentTime,
        presenceAt(
          currentTime,
          loginRequest.proof,
          loginStateSessionsAt(loginState.sessions, loginRequest.session),
        ),
        loginRequest.age,
        loginRequest.expected,
      ),
      loginRequest.client,
    ),
    currentTime,
    sessionLimits,
    loginRequest,
    loginStateLoginsAt(loginState.logins, loginRequest.login),
    loginStateBindingsAt(loginState.bindings, loginRequest.code),
  );
};

export const movedLogin = (
  loginRecord: LoginRecord,
  openedSession: OpenedSession,
  loginProgress: LoginProgress,
): LoginRecord => {
  return {
    browser: loginRecord.browser,
    client: loginRecord.client,
    expiresAt: loginRecord.expiresAt,
    expected: loginRecord.expected,
    opened: openedSession,
    progress: loginProgress,
  };
};

export const guardedLogin = (
  numberMatch: NumberMatch,
  timeliness: Timeliness,
  loginVerdict: LoginVerdict,
): LoginVerdict => {
  switch (numberMatch) {
    case "numbers_match":
      switch (timeliness) {
        case "in_time":
          return loginVerdict;
        case "expired":
          return unchangedWith("stale_login");
        default:
          return unexpected(timeliness, "Timeliness");
      }
    case "numbers_differ":
      return unchangedWith("stale_login");
    default:
      return unexpected(numberMatch, "NumberMatch");
  }
};

export const slotStanding = (
  sessionSlot: SessionSlot,
): FlowStanding => {
  switch (sessionSlot.kind) {
    case "no_session":
      return "flow_over";
    case "session_running":
      return "flow_open";
    case "session_finished":
      return "flow_over";
    default:
      return unexpected(sessionSlot, "SessionSlot");
  }
};

export const standingOf = (
  openedSession: OpenedSession,
  loginState: LoginState,
): FlowStanding => {
  switch (openedSession.kind) {
    case "none_opened":
      return "flow_open";
    case "opened_as": {
      const session = openedSession.value;
      return slotStanding(loginStateSessionsAt(loginState.sessions, session));
    }
    default:
      return unexpected(openedSession, "OpenedSession");
  }
};

export const unlessOver = (
  flowStanding: FlowStanding,
  loginVerdict: LoginVerdict,
): LoginVerdict => {
  switch (flowStanding) {
    case "flow_open":
      return loginVerdict;
    case "flow_over":
      return unchangedWith("stale_login");
    default:
      return unexpected(flowStanding, "FlowStanding");
  }
};

export const placingOf = (
  currentTime: Time,
  sessionLimits: SessionLimits,
  user: UserId,
  loginState: LoginState,
  openedSession: OpenedSession,
  signInRequest: SignInRequest,
): Placing => {
  return {
    before: loginState,
    current: presentedSlot(
      signInRequest.proof,
      loginStateSessionsAt(loginState.sessions, signInRequest.session),
    ),
    cookie: signInRequest.session,
    candidate: signInRequest.candidate,
    spare: signInRequest.spare,
    opening: startSession(currentTime, sessionLimits, user),
    earlier: openedSession,
    now: currentTime,
  };
};

export const storedAt = (
  session: SessionId,
  sessionRecord: SessionRecord,
): Target => {
  return {
    kind: "target_at",
    value: {
      number: session,
      session: { kind: "session_stored", value: { session, record: sessionRecord } },
    },
  };
};

export const openSpare = (
  sessionSlot: SessionSlot,
  placing: Placing,
): Target => {
  switch (sessionSlot.kind) {
    case "no_session":
      return storedAt(placing.spare, placing.opening);
    case "session_running":
      return { kind: "no_target" };
    case "session_finished":
      return { kind: "no_target" };
    default:
      return unexpected(sessionSlot, "SessionSlot");
  }
};

export const openCandidate = (
  sessionSlot: SessionSlot,
  placing: Placing,
): Target => {
  switch (sessionSlot.kind) {
    case "no_session":
      return storedAt(placing.candidate, placing.opening);
    case "session_running":
      return openSpare(loginStateSessionsAt(placing.before.sessions, placing.spare), placing);
    case "session_finished":
      return openSpare(loginStateSessionsAt(placing.before.sessions, placing.spare), placing);
    default:
      return unexpected(sessionSlot, "SessionSlot");
  }
};

export const openNew = (
  placing: Placing,
): Target => {
  return openCandidate(loginStateSessionsAt(placing.before.sessions, placing.candidate), placing);
};

export const enterLive = (
  timeliness: Timeliness,
  placing: Placing,
): Target => {
  switch (timeliness) {
    case "in_time":
      return storedAt(placing.cookie, placing.opening);
    case "expired":
      return openNew(placing);
    default:
      return unexpected(timeliness, "Timeliness");
  }
};

export const enterMatching = (
  numberMatch: NumberMatch,
  sessionRecord: SessionRecord,
  placing: Placing,
): Target => {
  switch (numberMatch) {
    case "numbers_match":
      return enterLive(sessionStanding(placing.now, sessionRecord), placing);
    case "numbers_differ":
      return openNew(placing);
    default:
      return unexpected(numberMatch, "NumberMatch");
  }
};

export const enterCurrent = (
  sessionSlot: SessionSlot,
  placing: Placing,
): Target => {
  switch (sessionSlot.kind) {
    case "no_session":
      return openNew(placing);
    case "session_running": {
      const sessionRecord = sessionSlot.value;
      return enterMatching(matchNumber(sessionRecord.user, placing.opening.user), sessionRecord, placing);
    }
    case "session_finished":
      return openNew(placing);
    default:
      return unexpected(sessionSlot, "SessionSlot");
  }
};

export const enterSession = (
  placing: Placing,
): Target => {
  return enterCurrent(placing.current, placing);
};

export const keptAt = (
  session: SessionId,
): Target => {
  return { kind: "target_at", value: { number: session, session: { kind: "session_unchanged" } } };
};

export const keepNumber = (
  numberMatch1: NumberMatch,
  numberMatch2: NumberMatch,
  numberMatch3: NumberMatch,
  session: SessionId,
  placing: Placing,
): Target => {
  switch (numberMatch1) {
    case "numbers_match":
      return keptAt(session);
    case "numbers_differ":
      switch (numberMatch2) {
        case "numbers_match":
          return keptAt(session);
        case "numbers_differ":
          switch (numberMatch3) {
            case "numbers_match":
              return keptAt(session);
            case "numbers_differ":
              return enterSession(placing);
            default:
              return unexpected(numberMatch3, "NumberMatch");
          }
        default:
          return unexpected(numberMatch2, "NumberMatch");
      }
    default:
      return unexpected(numberMatch1, "NumberMatch");
  }
};

export const keepLive = (
  timeliness: Timeliness,
  session: SessionId,
  placing: Placing,
): Target => {
  switch (timeliness) {
    case "in_time":
      return keepNumber(
        matchNumber(session, placing.cookie),
        matchNumber(session, placing.candidate),
        matchNumber(session, placing.spare),
        session,
        placing,
      );
    case "expired":
      return enterSession(placing);
    default:
      return unexpected(timeliness, "Timeliness");
  }
};

export const keepMatching = (
  numberMatch: NumberMatch,
  sessionRecord: SessionRecord,
  session: SessionId,
  placing: Placing,
): Target => {
  switch (numberMatch) {
    case "numbers_match":
      return keepLive(sessionStanding(placing.now, sessionRecord), session, placing);
    case "numbers_differ":
      return enterSession(placing);
    default:
      return unexpected(numberMatch, "NumberMatch");
  }
};

export const keepSlot = (
  sessionSlot: SessionSlot,
  session: SessionId,
  placing: Placing,
): Target => {
  switch (sessionSlot.kind) {
    case "no_session":
      return enterSession(placing);
    case "session_running": {
      const sessionRecord = sessionSlot.value;
      return keepMatching(
        matchNumber(sessionRecord.user, placing.opening.user),
        sessionRecord,
        session,
        placing,
      );
    }
    case "session_finished":
      return enterSession(placing);
    default:
      return unexpected(sessionSlot, "SessionSlot");
  }
};

export const keepOpened = (
  openedSession: OpenedSession,
  placing: Placing,
): Target => {
  switch (openedSession.kind) {
    case "none_opened":
      return enterSession(placing);
    case "opened_as": {
      const session = openedSession.value;
      return keepSlot(loginStateSessionsAt(placing.before.sessions, session), session, placing);
    }
    default:
      return unexpected(openedSession, "OpenedSession");
  }
};

export const keepSession = (
  placing: Placing,
): Target => {
  return keepOpened(placing.earlier, placing);
};

export const closingUnless = (
  numberMatch: NumberMatch,
  session: SessionId,
): Closing => {
  switch (numberMatch) {
    case "numbers_match":
      return { kind: "closes_nothing" };
    case "numbers_differ":
      return { kind: "closes_session", value: session };
    default:
      return unexpected(numberMatch, "NumberMatch");
  }
};

export const closeEarlier = (
  openedSession: OpenedSession,
  session: SessionId,
): Closing => {
  switch (openedSession.kind) {
    case "none_opened":
      return { kind: "closes_nothing" };
    case "opened_as": {
      const session2 = openedSession.value;
      return closingUnless(matchNumber(session2, session), session2);
    }
    default:
      return unexpected(openedSession, "OpenedSession");
  }
};

export const closeCookie = (
  sessionSlot: SessionSlot,
  session1: SessionId,
  session2: SessionId,
): Closing => {
  switch (sessionSlot.kind) {
    case "no_session":
      return { kind: "closes_nothing" };
    case "session_running":
      return closingUnless(matchNumber(session1, session2), session1);
    case "session_finished":
      return { kind: "closes_nothing" };
    default:
      return unexpected(sessionSlot, "SessionSlot");
  }
};

export const settle = (
  target: Target,
  placing: Placing,
): Placement => {
  switch (target.kind) {
    case "no_target":
      return { kind: "not_placed" };
    case "target_at": {
      const targeted = target.value;
      return {
        kind: "placed",
        value: {
          number: targeted.number,
          session: targeted.session,
          first: closeEarlier(placing.earlier, targeted.number),
          second: closeCookie(placing.current, placing.cookie, targeted.number),
        },
      };
    }
    default:
      return unexpected(target, "Target");
  }
};

export const admitted = (
  placement: Placement,
  login: LoginId,
  loginRecord: LoginRecord,
  loginProgress: LoginProgress,
): LoginVerdict => {
  switch (placement.kind) {
    case "not_placed":
      return unchangedWith("number_in_use");
    case "placed": {
      const placedSession = placement.value;
      return {
        reply: "consent_page",
        effect: {
          session: placedSession.session,
          first: placedSession.first,
          second: placedSession.second,
          login: {
            kind: "login_stored",
            value: {
              login,
              record: movedLogin(
                loginRecord,
                { kind: "opened_as", value: placedSession.number },
                loginProgress,
              ),
            },
          },
          binding: { kind: "code_unbound" },
        },
      };
    }
    default:
      return unexpected(placement, "Placement");
  }
};

export const turnedAway = (
  placement: Placement,
  login: LoginId,
  loginRecord: LoginRecord,
): LoginVerdict => {
  switch (placement.kind) {
    case "not_placed":
      return unchangedWith("number_in_use");
    case "placed": {
      const placedSession = placement.value;
      return {
        reply: "login_required",
        effect: {
          session: placedSession.session,
          first: placedSession.first,
          second: placedSession.second,
          login: {
            kind: "login_stored",
            value: {
              login,
              record: movedLogin(
                loginRecord,
                { kind: "opened_as", value: placedSession.number },
                { kind: "login_done" },
              ),
            },
          },
          binding: { kind: "code_unbound" },
        },
      };
    }
    default:
      return unexpected(placement, "Placement");
  }
};

export const expectedSignIn = (
  numberMatch: NumberMatch,
  placement: Placement,
  currentTime: Time,
  user: UserId,
  login: LoginId,
  loginRecord: LoginRecord,
): LoginVerdict => {
  switch (numberMatch) {
    case "numbers_match":
      return admitted(
        placement,
        login,
        loginRecord,
        { kind: "awaiting_consent", value: { user, at: currentTime } },
      );
    case "numbers_differ":
      return turnedAway(placement, login, loginRecord);
    default:
      return unexpected(numberMatch, "NumberMatch");
  }
};

export const firstSignIn = (
  passwordResult: PasswordResult,
  currentTime: Time,
  sessionLimits: SessionLimits,
  loginState: LoginState,
  signInRequest: SignInRequest,
  loginRecord: LoginRecord,
): LoginVerdict => {
  switch (passwordResult.kind) {
    case "password_wrong":
      return unchangedWith("wrong_password");
    case "password_of": {
      const user = passwordResult.value;
      const placement = ((): Placement => {
        const target = ((): Target => {
          const sessionSlot = presentedSlot(
            signInRequest.proof,
            loginStateSessionsAt(loginState.sessions, signInRequest.session),
          );
          switch (sessionSlot.kind) {
            case "no_session": {
              const sessionSlot2 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
              switch (sessionSlot2.kind) {
                case "no_session":
                  return storedAt(signInRequest.candidate, startSession(currentTime, sessionLimits, user));
                case "session_running": {
                  const sessionSlot3 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                  switch (sessionSlot3.kind) {
                    case "no_session":
                      return storedAt(signInRequest.spare, startSession(currentTime, sessionLimits, user));
                    case "session_running":
                      return { kind: "no_target" };
                    case "session_finished":
                      return { kind: "no_target" };
                    default:
                      return unexpected(sessionSlot3, "SessionSlot");
                  }
                }
                case "session_finished": {
                  const sessionSlot4 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                  switch (sessionSlot4.kind) {
                    case "no_session":
                      return storedAt(signInRequest.spare, startSession(currentTime, sessionLimits, user));
                    case "session_running":
                      return { kind: "no_target" };
                    case "session_finished":
                      return { kind: "no_target" };
                    default:
                      return unexpected(sessionSlot4, "SessionSlot");
                  }
                }
                default:
                  return unexpected(sessionSlot2, "SessionSlot");
              }
            }
            case "session_running": {
              const sessionRecord = sessionSlot.value;
              const numberMatch = matchNumber(sessionRecord.user, user);
              switch (numberMatch) {
                case "numbers_match": {
                  const timeliness = sessionStanding(currentTime, sessionRecord);
                  switch (timeliness) {
                    case "in_time":
                      return storedAt(
                        signInRequest.session,
                        startSession(currentTime, sessionLimits, user),
                      );
                    case "expired": {
                      const sessionSlot5 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                      switch (sessionSlot5.kind) {
                        case "no_session":
                          return storedAt(
                            signInRequest.candidate,
                            startSession(currentTime, sessionLimits, user),
                          );
                        case "session_running": {
                          const sessionSlot6 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                          switch (sessionSlot6.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.spare,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running":
                              return { kind: "no_target" };
                            case "session_finished":
                              return { kind: "no_target" };
                            default:
                              return unexpected(sessionSlot6, "SessionSlot");
                          }
                        }
                        case "session_finished": {
                          const sessionSlot7 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                          switch (sessionSlot7.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.spare,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running":
                              return { kind: "no_target" };
                            case "session_finished":
                              return { kind: "no_target" };
                            default:
                              return unexpected(sessionSlot7, "SessionSlot");
                          }
                        }
                        default:
                          return unexpected(sessionSlot5, "SessionSlot");
                      }
                    }
                    default:
                      return unexpected(timeliness, "Timeliness");
                  }
                }
                case "numbers_differ": {
                  const sessionSlot8 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                  switch (sessionSlot8.kind) {
                    case "no_session":
                      return storedAt(
                        signInRequest.candidate,
                        startSession(currentTime, sessionLimits, user),
                      );
                    case "session_running": {
                      const sessionSlot9 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                      switch (sessionSlot9.kind) {
                        case "no_session":
                          return storedAt(
                            signInRequest.spare,
                            startSession(currentTime, sessionLimits, user),
                          );
                        case "session_running":
                          return { kind: "no_target" };
                        case "session_finished":
                          return { kind: "no_target" };
                        default:
                          return unexpected(sessionSlot9, "SessionSlot");
                      }
                    }
                    case "session_finished": {
                      const sessionSlot10 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                      switch (sessionSlot10.kind) {
                        case "no_session":
                          return storedAt(
                            signInRequest.spare,
                            startSession(currentTime, sessionLimits, user),
                          );
                        case "session_running":
                          return { kind: "no_target" };
                        case "session_finished":
                          return { kind: "no_target" };
                        default:
                          return unexpected(sessionSlot10, "SessionSlot");
                      }
                    }
                    default:
                      return unexpected(sessionSlot8, "SessionSlot");
                  }
                }
                default:
                  return unexpected(numberMatch, "NumberMatch");
              }
            }
            case "session_finished": {
              const sessionSlot11 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
              switch (sessionSlot11.kind) {
                case "no_session":
                  return storedAt(signInRequest.candidate, startSession(currentTime, sessionLimits, user));
                case "session_running": {
                  const sessionSlot12 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                  switch (sessionSlot12.kind) {
                    case "no_session":
                      return storedAt(signInRequest.spare, startSession(currentTime, sessionLimits, user));
                    case "session_running":
                      return { kind: "no_target" };
                    case "session_finished":
                      return { kind: "no_target" };
                    default:
                      return unexpected(sessionSlot12, "SessionSlot");
                  }
                }
                case "session_finished": {
                  const sessionSlot13 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                  switch (sessionSlot13.kind) {
                    case "no_session":
                      return storedAt(signInRequest.spare, startSession(currentTime, sessionLimits, user));
                    case "session_running":
                      return { kind: "no_target" };
                    case "session_finished":
                      return { kind: "no_target" };
                    default:
                      return unexpected(sessionSlot13, "SessionSlot");
                  }
                }
                default:
                  return unexpected(sessionSlot11, "SessionSlot");
              }
            }
            default:
              return unexpected(sessionSlot, "SessionSlot");
          }
        })();
        switch (target.kind) {
          case "no_target":
            return { kind: "not_placed" };
          case "target_at": {
            const targeted = target.value;
            return {
              kind: "placed",
              value: {
                number: targeted.number,
                session: targeted.session,
                first: closeEarlier(loginRecord.opened, targeted.number),
                second: closeCookie(
                  presentedSlot(
                    signInRequest.proof,
                    loginStateSessionsAt(loginState.sessions, signInRequest.session),
                  ),
                  signInRequest.session,
                  targeted.number,
                ),
              },
            };
          }
          default:
            return unexpected(target, "Target");
        }
      })();
      return expectedSignIn(
        matchExpected(loginRecord.expected, user),
        placement,
        currentTime,
        user,
        signInRequest.login,
        loginRecord,
      );
    }
    default:
      return unexpected(passwordResult, "PasswordResult");
  }
};

export const sameUserSignIn = (
  numberMatch: NumberMatch,
  placement: Placement,
  login: LoginId,
  loginRecord: LoginRecord,
  signInMark: SignInMark,
): LoginVerdict => {
  switch (numberMatch) {
    case "numbers_match":
      return admitted(placement, login, loginRecord, { kind: "awaiting_consent", value: signInMark });
    case "numbers_differ":
      return unchangedWith("stale_login");
    default:
      return unexpected(numberMatch, "NumberMatch");
  }
};

export const resentSignIn = (
  passwordResult: PasswordResult,
  currentTime: Time,
  sessionLimits: SessionLimits,
  loginState: LoginState,
  signInRequest: SignInRequest,
  loginRecord: LoginRecord,
  signInMark: SignInMark,
): LoginVerdict => {
  switch (passwordResult.kind) {
    case "password_wrong":
      return unchangedWith("stale_login");
    case "password_of": {
      const user = passwordResult.value;
      const placement = ((): Placement => {
        const target = ((): Target => {
          switch (loginRecord.opened.kind) {
            case "none_opened": {
              const sessionSlot = presentedSlot(
                signInRequest.proof,
                loginStateSessionsAt(loginState.sessions, signInRequest.session),
              );
              switch (sessionSlot.kind) {
                case "no_session": {
                  const sessionSlot2 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                  switch (sessionSlot2.kind) {
                    case "no_session":
                      return storedAt(
                        signInRequest.candidate,
                        startSession(currentTime, sessionLimits, user),
                      );
                    case "session_running": {
                      const sessionSlot3 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                      switch (sessionSlot3.kind) {
                        case "no_session":
                          return storedAt(
                            signInRequest.spare,
                            startSession(currentTime, sessionLimits, user),
                          );
                        case "session_running":
                          return { kind: "no_target" };
                        case "session_finished":
                          return { kind: "no_target" };
                        default:
                          return unexpected(sessionSlot3, "SessionSlot");
                      }
                    }
                    case "session_finished": {
                      const sessionSlot4 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                      switch (sessionSlot4.kind) {
                        case "no_session":
                          return storedAt(
                            signInRequest.spare,
                            startSession(currentTime, sessionLimits, user),
                          );
                        case "session_running":
                          return { kind: "no_target" };
                        case "session_finished":
                          return { kind: "no_target" };
                        default:
                          return unexpected(sessionSlot4, "SessionSlot");
                      }
                    }
                    default:
                      return unexpected(sessionSlot2, "SessionSlot");
                  }
                }
                case "session_running": {
                  const sessionRecord = sessionSlot.value;
                  const numberMatch = matchNumber(sessionRecord.user, user);
                  switch (numberMatch) {
                    case "numbers_match": {
                      const timeliness = sessionStanding(currentTime, sessionRecord);
                      switch (timeliness) {
                        case "in_time":
                          return storedAt(
                            signInRequest.session,
                            startSession(currentTime, sessionLimits, user),
                          );
                        case "expired": {
                          const sessionSlot5 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                          switch (sessionSlot5.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.candidate,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running": {
                              const sessionSlot6 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                              switch (sessionSlot6.kind) {
                                case "no_session":
                                  return storedAt(
                                    signInRequest.spare,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "session_running":
                                  return { kind: "no_target" };
                                case "session_finished":
                                  return { kind: "no_target" };
                                default:
                                  return unexpected(sessionSlot6, "SessionSlot");
                              }
                            }
                            case "session_finished": {
                              const sessionSlot7 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                              switch (sessionSlot7.kind) {
                                case "no_session":
                                  return storedAt(
                                    signInRequest.spare,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "session_running":
                                  return { kind: "no_target" };
                                case "session_finished":
                                  return { kind: "no_target" };
                                default:
                                  return unexpected(sessionSlot7, "SessionSlot");
                              }
                            }
                            default:
                              return unexpected(sessionSlot5, "SessionSlot");
                          }
                        }
                        default:
                          return unexpected(timeliness, "Timeliness");
                      }
                    }
                    case "numbers_differ": {
                      const sessionSlot8 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                      switch (sessionSlot8.kind) {
                        case "no_session":
                          return storedAt(
                            signInRequest.candidate,
                            startSession(currentTime, sessionLimits, user),
                          );
                        case "session_running": {
                          const sessionSlot9 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                          switch (sessionSlot9.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.spare,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running":
                              return { kind: "no_target" };
                            case "session_finished":
                              return { kind: "no_target" };
                            default:
                              return unexpected(sessionSlot9, "SessionSlot");
                          }
                        }
                        case "session_finished": {
                          const sessionSlot10 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                          switch (sessionSlot10.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.spare,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running":
                              return { kind: "no_target" };
                            case "session_finished":
                              return { kind: "no_target" };
                            default:
                              return unexpected(sessionSlot10, "SessionSlot");
                          }
                        }
                        default:
                          return unexpected(sessionSlot8, "SessionSlot");
                      }
                    }
                    default:
                      return unexpected(numberMatch, "NumberMatch");
                  }
                }
                case "session_finished": {
                  const sessionSlot11 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                  switch (sessionSlot11.kind) {
                    case "no_session":
                      return storedAt(
                        signInRequest.candidate,
                        startSession(currentTime, sessionLimits, user),
                      );
                    case "session_running": {
                      const sessionSlot12 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                      switch (sessionSlot12.kind) {
                        case "no_session":
                          return storedAt(
                            signInRequest.spare,
                            startSession(currentTime, sessionLimits, user),
                          );
                        case "session_running":
                          return { kind: "no_target" };
                        case "session_finished":
                          return { kind: "no_target" };
                        default:
                          return unexpected(sessionSlot12, "SessionSlot");
                      }
                    }
                    case "session_finished": {
                      const sessionSlot13 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                      switch (sessionSlot13.kind) {
                        case "no_session":
                          return storedAt(
                            signInRequest.spare,
                            startSession(currentTime, sessionLimits, user),
                          );
                        case "session_running":
                          return { kind: "no_target" };
                        case "session_finished":
                          return { kind: "no_target" };
                        default:
                          return unexpected(sessionSlot13, "SessionSlot");
                      }
                    }
                    default:
                      return unexpected(sessionSlot11, "SessionSlot");
                  }
                }
                default:
                  return unexpected(sessionSlot, "SessionSlot");
              }
            }
            case "opened_as": {
              const session = loginRecord.opened.value;
              const sessionSlot14 = loginStateSessionsAt(loginState.sessions, session);
              switch (sessionSlot14.kind) {
                case "no_session": {
                  const sessionSlot15 = presentedSlot(
                    signInRequest.proof,
                    loginStateSessionsAt(loginState.sessions, signInRequest.session),
                  );
                  switch (sessionSlot15.kind) {
                    case "no_session": {
                      const sessionSlot16 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                      switch (sessionSlot16.kind) {
                        case "no_session":
                          return storedAt(
                            signInRequest.candidate,
                            startSession(currentTime, sessionLimits, user),
                          );
                        case "session_running": {
                          const sessionSlot17 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                          switch (sessionSlot17.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.spare,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running":
                              return { kind: "no_target" };
                            case "session_finished":
                              return { kind: "no_target" };
                            default:
                              return unexpected(sessionSlot17, "SessionSlot");
                          }
                        }
                        case "session_finished": {
                          const sessionSlot18 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                          switch (sessionSlot18.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.spare,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running":
                              return { kind: "no_target" };
                            case "session_finished":
                              return { kind: "no_target" };
                            default:
                              return unexpected(sessionSlot18, "SessionSlot");
                          }
                        }
                        default:
                          return unexpected(sessionSlot16, "SessionSlot");
                      }
                    }
                    case "session_running": {
                      const sessionRecord2 = sessionSlot15.value;
                      const numberMatch2 = matchNumber(sessionRecord2.user, user);
                      switch (numberMatch2) {
                        case "numbers_match": {
                          const timeliness2 = sessionStanding(currentTime, sessionRecord2);
                          switch (timeliness2) {
                            case "in_time":
                              return storedAt(
                                signInRequest.session,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "expired": {
                              const sessionSlot19 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                              switch (sessionSlot19.kind) {
                                case "no_session":
                                  return storedAt(
                                    signInRequest.candidate,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "session_running": {
                                  const sessionSlot20 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                                  switch (sessionSlot20.kind) {
                                    case "no_session":
                                      return storedAt(
                                        signInRequest.spare,
                                        startSession(currentTime, sessionLimits, user),
                                      );
                                    case "session_running":
                                      return { kind: "no_target" };
                                    case "session_finished":
                                      return { kind: "no_target" };
                                    default:
                                      return unexpected(sessionSlot20, "SessionSlot");
                                  }
                                }
                                case "session_finished": {
                                  const sessionSlot21 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                                  switch (sessionSlot21.kind) {
                                    case "no_session":
                                      return storedAt(
                                        signInRequest.spare,
                                        startSession(currentTime, sessionLimits, user),
                                      );
                                    case "session_running":
                                      return { kind: "no_target" };
                                    case "session_finished":
                                      return { kind: "no_target" };
                                    default:
                                      return unexpected(sessionSlot21, "SessionSlot");
                                  }
                                }
                                default:
                                  return unexpected(sessionSlot19, "SessionSlot");
                              }
                            }
                            default:
                              return unexpected(timeliness2, "Timeliness");
                          }
                        }
                        case "numbers_differ": {
                          const sessionSlot22 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                          switch (sessionSlot22.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.candidate,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running": {
                              const sessionSlot23 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                              switch (sessionSlot23.kind) {
                                case "no_session":
                                  return storedAt(
                                    signInRequest.spare,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "session_running":
                                  return { kind: "no_target" };
                                case "session_finished":
                                  return { kind: "no_target" };
                                default:
                                  return unexpected(sessionSlot23, "SessionSlot");
                              }
                            }
                            case "session_finished": {
                              const sessionSlot24 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                              switch (sessionSlot24.kind) {
                                case "no_session":
                                  return storedAt(
                                    signInRequest.spare,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "session_running":
                                  return { kind: "no_target" };
                                case "session_finished":
                                  return { kind: "no_target" };
                                default:
                                  return unexpected(sessionSlot24, "SessionSlot");
                              }
                            }
                            default:
                              return unexpected(sessionSlot22, "SessionSlot");
                          }
                        }
                        default:
                          return unexpected(numberMatch2, "NumberMatch");
                      }
                    }
                    case "session_finished": {
                      const sessionSlot25 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                      switch (sessionSlot25.kind) {
                        case "no_session":
                          return storedAt(
                            signInRequest.candidate,
                            startSession(currentTime, sessionLimits, user),
                          );
                        case "session_running": {
                          const sessionSlot26 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                          switch (sessionSlot26.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.spare,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running":
                              return { kind: "no_target" };
                            case "session_finished":
                              return { kind: "no_target" };
                            default:
                              return unexpected(sessionSlot26, "SessionSlot");
                          }
                        }
                        case "session_finished": {
                          const sessionSlot27 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                          switch (sessionSlot27.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.spare,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running":
                              return { kind: "no_target" };
                            case "session_finished":
                              return { kind: "no_target" };
                            default:
                              return unexpected(sessionSlot27, "SessionSlot");
                          }
                        }
                        default:
                          return unexpected(sessionSlot25, "SessionSlot");
                      }
                    }
                    default:
                      return unexpected(sessionSlot15, "SessionSlot");
                  }
                }
                case "session_running": {
                  const sessionRecord3 = sessionSlot14.value;
                  const numberMatch3 = matchNumber(sessionRecord3.user, user);
                  switch (numberMatch3) {
                    case "numbers_match": {
                      const timeliness3 = sessionStanding(currentTime, sessionRecord3);
                      switch (timeliness3) {
                        case "in_time": {
                          const numberMatch4 = matchNumber(session, signInRequest.session);
                          switch (numberMatch4) {
                            case "numbers_match":
                              return keptAt(session);
                            case "numbers_differ": {
                              const numberMatch5 = matchNumber(session, signInRequest.candidate);
                              switch (numberMatch5) {
                                case "numbers_match":
                                  return keptAt(session);
                                case "numbers_differ": {
                                  const numberMatch6 = matchNumber(session, signInRequest.spare);
                                  switch (numberMatch6) {
                                    case "numbers_match":
                                      return keptAt(session);
                                    case "numbers_differ": {
                                      const sessionSlot28 = presentedSlot(
                                        signInRequest.proof,
                                        loginStateSessionsAt(
                                          loginState.sessions,
                                          signInRequest.session,
                                        ),
                                      );
                                      switch (sessionSlot28.kind) {
                                        case "no_session": {
                                          const sessionSlot29 = loginStateSessionsAt(
                                            loginState.sessions,
                                            signInRequest.candidate,
                                          );
                                          switch (sessionSlot29.kind) {
                                            case "no_session":
                                              return storedAt(
                                                signInRequest.candidate,
                                                startSession(currentTime, sessionLimits, user),
                                              );
                                            case "session_running": {
                                              const sessionSlot30 = loginStateSessionsAt(
                                                loginState.sessions,
                                                signInRequest.spare,
                                              );
                                              switch (sessionSlot30.kind) {
                                                case "no_session":
                                                  return storedAt(
                                                    signInRequest.spare,
                                                    startSession(currentTime, sessionLimits, user),
                                                  );
                                                case "session_running":
                                                  return { kind: "no_target" };
                                                case "session_finished":
                                                  return { kind: "no_target" };
                                                default:
                                                  return unexpected(sessionSlot30, "SessionSlot");
                                              }
                                            }
                                            case "session_finished": {
                                              const sessionSlot31 = loginStateSessionsAt(
                                                loginState.sessions,
                                                signInRequest.spare,
                                              );
                                              switch (sessionSlot31.kind) {
                                                case "no_session":
                                                  return storedAt(
                                                    signInRequest.spare,
                                                    startSession(currentTime, sessionLimits, user),
                                                  );
                                                case "session_running":
                                                  return { kind: "no_target" };
                                                case "session_finished":
                                                  return { kind: "no_target" };
                                                default:
                                                  return unexpected(sessionSlot31, "SessionSlot");
                                              }
                                            }
                                            default:
                                              return unexpected(sessionSlot29, "SessionSlot");
                                          }
                                        }
                                        case "session_running": {
                                          const sessionRecord4 = sessionSlot28.value;
                                          const numberMatch7 = matchNumber(sessionRecord4.user, user);
                                          switch (numberMatch7) {
                                            case "numbers_match": {
                                              const timeliness4 = sessionStanding(currentTime, sessionRecord4);
                                              switch (timeliness4) {
                                                case "in_time":
                                                  return storedAt(
                                                    signInRequest.session,
                                                    startSession(currentTime, sessionLimits, user),
                                                  );
                                                case "expired": {
                                                  const sessionSlot32 = loginStateSessionsAt(
                                                    loginState.sessions,
                                                    signInRequest.candidate,
                                                  );
                                                  switch (sessionSlot32.kind) {
                                                    case "no_session":
                                                      return storedAt(
                                                        signInRequest.candidate,
                                                        startSession(
                                                          currentTime,
                                                          sessionLimits,
                                                          user,
                                                        ),
                                                      );
                                                    case "session_running": {
                                                      const sessionSlot33 = loginStateSessionsAt(
                                                        loginState.sessions,
                                                        signInRequest.spare,
                                                      );
                                                      switch (sessionSlot33.kind) {
                                                        case "no_session":
                                                          return storedAt(
                                                            signInRequest.spare,
                                                            startSession(
                                                              currentTime,
                                                              sessionLimits,
                                                              user,
                                                            ),
                                                          );
                                                        case "session_running":
                                                          return { kind: "no_target" };
                                                        case "session_finished":
                                                          return { kind: "no_target" };
                                                        default:
                                                          return unexpected(sessionSlot33, "SessionSlot");
                                                      }
                                                    }
                                                    case "session_finished": {
                                                      const sessionSlot34 = loginStateSessionsAt(
                                                        loginState.sessions,
                                                        signInRequest.spare,
                                                      );
                                                      switch (sessionSlot34.kind) {
                                                        case "no_session":
                                                          return storedAt(
                                                            signInRequest.spare,
                                                            startSession(
                                                              currentTime,
                                                              sessionLimits,
                                                              user,
                                                            ),
                                                          );
                                                        case "session_running":
                                                          return { kind: "no_target" };
                                                        case "session_finished":
                                                          return { kind: "no_target" };
                                                        default:
                                                          return unexpected(sessionSlot34, "SessionSlot");
                                                      }
                                                    }
                                                    default:
                                                      return unexpected(sessionSlot32, "SessionSlot");
                                                  }
                                                }
                                                default:
                                                  return unexpected(timeliness4, "Timeliness");
                                              }
                                            }
                                            case "numbers_differ": {
                                              const sessionSlot35 = loginStateSessionsAt(
                                                loginState.sessions,
                                                signInRequest.candidate,
                                              );
                                              switch (sessionSlot35.kind) {
                                                case "no_session":
                                                  return storedAt(
                                                    signInRequest.candidate,
                                                    startSession(currentTime, sessionLimits, user),
                                                  );
                                                case "session_running": {
                                                  const sessionSlot36 = loginStateSessionsAt(
                                                    loginState.sessions,
                                                    signInRequest.spare,
                                                  );
                                                  switch (sessionSlot36.kind) {
                                                    case "no_session":
                                                      return storedAt(
                                                        signInRequest.spare,
                                                        startSession(
                                                          currentTime,
                                                          sessionLimits,
                                                          user,
                                                        ),
                                                      );
                                                    case "session_running":
                                                      return { kind: "no_target" };
                                                    case "session_finished":
                                                      return { kind: "no_target" };
                                                    default:
                                                      return unexpected(sessionSlot36, "SessionSlot");
                                                  }
                                                }
                                                case "session_finished": {
                                                  const sessionSlot37 = loginStateSessionsAt(
                                                    loginState.sessions,
                                                    signInRequest.spare,
                                                  );
                                                  switch (sessionSlot37.kind) {
                                                    case "no_session":
                                                      return storedAt(
                                                        signInRequest.spare,
                                                        startSession(
                                                          currentTime,
                                                          sessionLimits,
                                                          user,
                                                        ),
                                                      );
                                                    case "session_running":
                                                      return { kind: "no_target" };
                                                    case "session_finished":
                                                      return { kind: "no_target" };
                                                    default:
                                                      return unexpected(sessionSlot37, "SessionSlot");
                                                  }
                                                }
                                                default:
                                                  return unexpected(sessionSlot35, "SessionSlot");
                                              }
                                            }
                                            default:
                                              return unexpected(numberMatch7, "NumberMatch");
                                          }
                                        }
                                        case "session_finished": {
                                          const sessionSlot38 = loginStateSessionsAt(
                                            loginState.sessions,
                                            signInRequest.candidate,
                                          );
                                          switch (sessionSlot38.kind) {
                                            case "no_session":
                                              return storedAt(
                                                signInRequest.candidate,
                                                startSession(currentTime, sessionLimits, user),
                                              );
                                            case "session_running": {
                                              const sessionSlot39 = loginStateSessionsAt(
                                                loginState.sessions,
                                                signInRequest.spare,
                                              );
                                              switch (sessionSlot39.kind) {
                                                case "no_session":
                                                  return storedAt(
                                                    signInRequest.spare,
                                                    startSession(currentTime, sessionLimits, user),
                                                  );
                                                case "session_running":
                                                  return { kind: "no_target" };
                                                case "session_finished":
                                                  return { kind: "no_target" };
                                                default:
                                                  return unexpected(sessionSlot39, "SessionSlot");
                                              }
                                            }
                                            case "session_finished": {
                                              const sessionSlot40 = loginStateSessionsAt(
                                                loginState.sessions,
                                                signInRequest.spare,
                                              );
                                              switch (sessionSlot40.kind) {
                                                case "no_session":
                                                  return storedAt(
                                                    signInRequest.spare,
                                                    startSession(currentTime, sessionLimits, user),
                                                  );
                                                case "session_running":
                                                  return { kind: "no_target" };
                                                case "session_finished":
                                                  return { kind: "no_target" };
                                                default:
                                                  return unexpected(sessionSlot40, "SessionSlot");
                                              }
                                            }
                                            default:
                                              return unexpected(sessionSlot38, "SessionSlot");
                                          }
                                        }
                                        default:
                                          return unexpected(sessionSlot28, "SessionSlot");
                                      }
                                    }
                                    default:
                                      return unexpected(numberMatch6, "NumberMatch");
                                  }
                                }
                                default:
                                  return unexpected(numberMatch5, "NumberMatch");
                              }
                            }
                            default:
                              return unexpected(numberMatch4, "NumberMatch");
                          }
                        }
                        case "expired": {
                          const sessionSlot41 = presentedSlot(
                            signInRequest.proof,
                            loginStateSessionsAt(loginState.sessions, signInRequest.session),
                          );
                          switch (sessionSlot41.kind) {
                            case "no_session": {
                              const sessionSlot42 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                              switch (sessionSlot42.kind) {
                                case "no_session":
                                  return storedAt(
                                    signInRequest.candidate,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "session_running": {
                                  const sessionSlot43 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                                  switch (sessionSlot43.kind) {
                                    case "no_session":
                                      return storedAt(
                                        signInRequest.spare,
                                        startSession(currentTime, sessionLimits, user),
                                      );
                                    case "session_running":
                                      return { kind: "no_target" };
                                    case "session_finished":
                                      return { kind: "no_target" };
                                    default:
                                      return unexpected(sessionSlot43, "SessionSlot");
                                  }
                                }
                                case "session_finished": {
                                  const sessionSlot44 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                                  switch (sessionSlot44.kind) {
                                    case "no_session":
                                      return storedAt(
                                        signInRequest.spare,
                                        startSession(currentTime, sessionLimits, user),
                                      );
                                    case "session_running":
                                      return { kind: "no_target" };
                                    case "session_finished":
                                      return { kind: "no_target" };
                                    default:
                                      return unexpected(sessionSlot44, "SessionSlot");
                                  }
                                }
                                default:
                                  return unexpected(sessionSlot42, "SessionSlot");
                              }
                            }
                            case "session_running": {
                              const sessionRecord5 = sessionSlot41.value;
                              const numberMatch8 = matchNumber(sessionRecord5.user, user);
                              switch (numberMatch8) {
                                case "numbers_match": {
                                  const timeliness5 = sessionStanding(currentTime, sessionRecord5);
                                  switch (timeliness5) {
                                    case "in_time":
                                      return storedAt(
                                        signInRequest.session,
                                        startSession(currentTime, sessionLimits, user),
                                      );
                                    case "expired": {
                                      const sessionSlot45 = loginStateSessionsAt(
                                        loginState.sessions,
                                        signInRequest.candidate,
                                      );
                                      switch (sessionSlot45.kind) {
                                        case "no_session":
                                          return storedAt(
                                            signInRequest.candidate,
                                            startSession(currentTime, sessionLimits, user),
                                          );
                                        case "session_running": {
                                          const sessionSlot46 = loginStateSessionsAt(
                                            loginState.sessions,
                                            signInRequest.spare,
                                          );
                                          switch (sessionSlot46.kind) {
                                            case "no_session":
                                              return storedAt(
                                                signInRequest.spare,
                                                startSession(currentTime, sessionLimits, user),
                                              );
                                            case "session_running":
                                              return { kind: "no_target" };
                                            case "session_finished":
                                              return { kind: "no_target" };
                                            default:
                                              return unexpected(sessionSlot46, "SessionSlot");
                                          }
                                        }
                                        case "session_finished": {
                                          const sessionSlot47 = loginStateSessionsAt(
                                            loginState.sessions,
                                            signInRequest.spare,
                                          );
                                          switch (sessionSlot47.kind) {
                                            case "no_session":
                                              return storedAt(
                                                signInRequest.spare,
                                                startSession(currentTime, sessionLimits, user),
                                              );
                                            case "session_running":
                                              return { kind: "no_target" };
                                            case "session_finished":
                                              return { kind: "no_target" };
                                            default:
                                              return unexpected(sessionSlot47, "SessionSlot");
                                          }
                                        }
                                        default:
                                          return unexpected(sessionSlot45, "SessionSlot");
                                      }
                                    }
                                    default:
                                      return unexpected(timeliness5, "Timeliness");
                                  }
                                }
                                case "numbers_differ": {
                                  const sessionSlot48 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                                  switch (sessionSlot48.kind) {
                                    case "no_session":
                                      return storedAt(
                                        signInRequest.candidate,
                                        startSession(currentTime, sessionLimits, user),
                                      );
                                    case "session_running": {
                                      const sessionSlot49 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                                      switch (sessionSlot49.kind) {
                                        case "no_session":
                                          return storedAt(
                                            signInRequest.spare,
                                            startSession(currentTime, sessionLimits, user),
                                          );
                                        case "session_running":
                                          return { kind: "no_target" };
                                        case "session_finished":
                                          return { kind: "no_target" };
                                        default:
                                          return unexpected(sessionSlot49, "SessionSlot");
                                      }
                                    }
                                    case "session_finished": {
                                      const sessionSlot50 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                                      switch (sessionSlot50.kind) {
                                        case "no_session":
                                          return storedAt(
                                            signInRequest.spare,
                                            startSession(currentTime, sessionLimits, user),
                                          );
                                        case "session_running":
                                          return { kind: "no_target" };
                                        case "session_finished":
                                          return { kind: "no_target" };
                                        default:
                                          return unexpected(sessionSlot50, "SessionSlot");
                                      }
                                    }
                                    default:
                                      return unexpected(sessionSlot48, "SessionSlot");
                                  }
                                }
                                default:
                                  return unexpected(numberMatch8, "NumberMatch");
                              }
                            }
                            case "session_finished": {
                              const sessionSlot51 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                              switch (sessionSlot51.kind) {
                                case "no_session":
                                  return storedAt(
                                    signInRequest.candidate,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "session_running": {
                                  const sessionSlot52 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                                  switch (sessionSlot52.kind) {
                                    case "no_session":
                                      return storedAt(
                                        signInRequest.spare,
                                        startSession(currentTime, sessionLimits, user),
                                      );
                                    case "session_running":
                                      return { kind: "no_target" };
                                    case "session_finished":
                                      return { kind: "no_target" };
                                    default:
                                      return unexpected(sessionSlot52, "SessionSlot");
                                  }
                                }
                                case "session_finished": {
                                  const sessionSlot53 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                                  switch (sessionSlot53.kind) {
                                    case "no_session":
                                      return storedAt(
                                        signInRequest.spare,
                                        startSession(currentTime, sessionLimits, user),
                                      );
                                    case "session_running":
                                      return { kind: "no_target" };
                                    case "session_finished":
                                      return { kind: "no_target" };
                                    default:
                                      return unexpected(sessionSlot53, "SessionSlot");
                                  }
                                }
                                default:
                                  return unexpected(sessionSlot51, "SessionSlot");
                              }
                            }
                            default:
                              return unexpected(sessionSlot41, "SessionSlot");
                          }
                        }
                        default:
                          return unexpected(timeliness3, "Timeliness");
                      }
                    }
                    case "numbers_differ": {
                      const sessionSlot54 = presentedSlot(
                        signInRequest.proof,
                        loginStateSessionsAt(loginState.sessions, signInRequest.session),
                      );
                      switch (sessionSlot54.kind) {
                        case "no_session": {
                          const sessionSlot55 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                          switch (sessionSlot55.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.candidate,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running": {
                              const sessionSlot56 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                              switch (sessionSlot56.kind) {
                                case "no_session":
                                  return storedAt(
                                    signInRequest.spare,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "session_running":
                                  return { kind: "no_target" };
                                case "session_finished":
                                  return { kind: "no_target" };
                                default:
                                  return unexpected(sessionSlot56, "SessionSlot");
                              }
                            }
                            case "session_finished": {
                              const sessionSlot57 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                              switch (sessionSlot57.kind) {
                                case "no_session":
                                  return storedAt(
                                    signInRequest.spare,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "session_running":
                                  return { kind: "no_target" };
                                case "session_finished":
                                  return { kind: "no_target" };
                                default:
                                  return unexpected(sessionSlot57, "SessionSlot");
                              }
                            }
                            default:
                              return unexpected(sessionSlot55, "SessionSlot");
                          }
                        }
                        case "session_running": {
                          const sessionRecord6 = sessionSlot54.value;
                          const numberMatch9 = matchNumber(sessionRecord6.user, user);
                          switch (numberMatch9) {
                            case "numbers_match": {
                              const timeliness6 = sessionStanding(currentTime, sessionRecord6);
                              switch (timeliness6) {
                                case "in_time":
                                  return storedAt(
                                    signInRequest.session,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "expired": {
                                  const sessionSlot58 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                                  switch (sessionSlot58.kind) {
                                    case "no_session":
                                      return storedAt(
                                        signInRequest.candidate,
                                        startSession(currentTime, sessionLimits, user),
                                      );
                                    case "session_running": {
                                      const sessionSlot59 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                                      switch (sessionSlot59.kind) {
                                        case "no_session":
                                          return storedAt(
                                            signInRequest.spare,
                                            startSession(currentTime, sessionLimits, user),
                                          );
                                        case "session_running":
                                          return { kind: "no_target" };
                                        case "session_finished":
                                          return { kind: "no_target" };
                                        default:
                                          return unexpected(sessionSlot59, "SessionSlot");
                                      }
                                    }
                                    case "session_finished": {
                                      const sessionSlot60 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                                      switch (sessionSlot60.kind) {
                                        case "no_session":
                                          return storedAt(
                                            signInRequest.spare,
                                            startSession(currentTime, sessionLimits, user),
                                          );
                                        case "session_running":
                                          return { kind: "no_target" };
                                        case "session_finished":
                                          return { kind: "no_target" };
                                        default:
                                          return unexpected(sessionSlot60, "SessionSlot");
                                      }
                                    }
                                    default:
                                      return unexpected(sessionSlot58, "SessionSlot");
                                  }
                                }
                                default:
                                  return unexpected(timeliness6, "Timeliness");
                              }
                            }
                            case "numbers_differ": {
                              const sessionSlot61 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                              switch (sessionSlot61.kind) {
                                case "no_session":
                                  return storedAt(
                                    signInRequest.candidate,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "session_running": {
                                  const sessionSlot62 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                                  switch (sessionSlot62.kind) {
                                    case "no_session":
                                      return storedAt(
                                        signInRequest.spare,
                                        startSession(currentTime, sessionLimits, user),
                                      );
                                    case "session_running":
                                      return { kind: "no_target" };
                                    case "session_finished":
                                      return { kind: "no_target" };
                                    default:
                                      return unexpected(sessionSlot62, "SessionSlot");
                                  }
                                }
                                case "session_finished": {
                                  const sessionSlot63 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                                  switch (sessionSlot63.kind) {
                                    case "no_session":
                                      return storedAt(
                                        signInRequest.spare,
                                        startSession(currentTime, sessionLimits, user),
                                      );
                                    case "session_running":
                                      return { kind: "no_target" };
                                    case "session_finished":
                                      return { kind: "no_target" };
                                    default:
                                      return unexpected(sessionSlot63, "SessionSlot");
                                  }
                                }
                                default:
                                  return unexpected(sessionSlot61, "SessionSlot");
                              }
                            }
                            default:
                              return unexpected(numberMatch9, "NumberMatch");
                          }
                        }
                        case "session_finished": {
                          const sessionSlot64 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                          switch (sessionSlot64.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.candidate,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running": {
                              const sessionSlot65 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                              switch (sessionSlot65.kind) {
                                case "no_session":
                                  return storedAt(
                                    signInRequest.spare,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "session_running":
                                  return { kind: "no_target" };
                                case "session_finished":
                                  return { kind: "no_target" };
                                default:
                                  return unexpected(sessionSlot65, "SessionSlot");
                              }
                            }
                            case "session_finished": {
                              const sessionSlot66 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                              switch (sessionSlot66.kind) {
                                case "no_session":
                                  return storedAt(
                                    signInRequest.spare,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "session_running":
                                  return { kind: "no_target" };
                                case "session_finished":
                                  return { kind: "no_target" };
                                default:
                                  return unexpected(sessionSlot66, "SessionSlot");
                              }
                            }
                            default:
                              return unexpected(sessionSlot64, "SessionSlot");
                          }
                        }
                        default:
                          return unexpected(sessionSlot54, "SessionSlot");
                      }
                    }
                    default:
                      return unexpected(numberMatch3, "NumberMatch");
                  }
                }
                case "session_finished": {
                  const sessionSlot67 = presentedSlot(
                    signInRequest.proof,
                    loginStateSessionsAt(loginState.sessions, signInRequest.session),
                  );
                  switch (sessionSlot67.kind) {
                    case "no_session": {
                      const sessionSlot68 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                      switch (sessionSlot68.kind) {
                        case "no_session":
                          return storedAt(
                            signInRequest.candidate,
                            startSession(currentTime, sessionLimits, user),
                          );
                        case "session_running": {
                          const sessionSlot69 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                          switch (sessionSlot69.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.spare,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running":
                              return { kind: "no_target" };
                            case "session_finished":
                              return { kind: "no_target" };
                            default:
                              return unexpected(sessionSlot69, "SessionSlot");
                          }
                        }
                        case "session_finished": {
                          const sessionSlot70 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                          switch (sessionSlot70.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.spare,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running":
                              return { kind: "no_target" };
                            case "session_finished":
                              return { kind: "no_target" };
                            default:
                              return unexpected(sessionSlot70, "SessionSlot");
                          }
                        }
                        default:
                          return unexpected(sessionSlot68, "SessionSlot");
                      }
                    }
                    case "session_running": {
                      const sessionRecord7 = sessionSlot67.value;
                      const numberMatch10 = matchNumber(sessionRecord7.user, user);
                      switch (numberMatch10) {
                        case "numbers_match": {
                          const timeliness7 = sessionStanding(currentTime, sessionRecord7);
                          switch (timeliness7) {
                            case "in_time":
                              return storedAt(
                                signInRequest.session,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "expired": {
                              const sessionSlot71 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                              switch (sessionSlot71.kind) {
                                case "no_session":
                                  return storedAt(
                                    signInRequest.candidate,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "session_running": {
                                  const sessionSlot72 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                                  switch (sessionSlot72.kind) {
                                    case "no_session":
                                      return storedAt(
                                        signInRequest.spare,
                                        startSession(currentTime, sessionLimits, user),
                                      );
                                    case "session_running":
                                      return { kind: "no_target" };
                                    case "session_finished":
                                      return { kind: "no_target" };
                                    default:
                                      return unexpected(sessionSlot72, "SessionSlot");
                                  }
                                }
                                case "session_finished": {
                                  const sessionSlot73 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                                  switch (sessionSlot73.kind) {
                                    case "no_session":
                                      return storedAt(
                                        signInRequest.spare,
                                        startSession(currentTime, sessionLimits, user),
                                      );
                                    case "session_running":
                                      return { kind: "no_target" };
                                    case "session_finished":
                                      return { kind: "no_target" };
                                    default:
                                      return unexpected(sessionSlot73, "SessionSlot");
                                  }
                                }
                                default:
                                  return unexpected(sessionSlot71, "SessionSlot");
                              }
                            }
                            default:
                              return unexpected(timeliness7, "Timeliness");
                          }
                        }
                        case "numbers_differ": {
                          const sessionSlot74 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                          switch (sessionSlot74.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.candidate,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running": {
                              const sessionSlot75 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                              switch (sessionSlot75.kind) {
                                case "no_session":
                                  return storedAt(
                                    signInRequest.spare,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "session_running":
                                  return { kind: "no_target" };
                                case "session_finished":
                                  return { kind: "no_target" };
                                default:
                                  return unexpected(sessionSlot75, "SessionSlot");
                              }
                            }
                            case "session_finished": {
                              const sessionSlot76 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                              switch (sessionSlot76.kind) {
                                case "no_session":
                                  return storedAt(
                                    signInRequest.spare,
                                    startSession(currentTime, sessionLimits, user),
                                  );
                                case "session_running":
                                  return { kind: "no_target" };
                                case "session_finished":
                                  return { kind: "no_target" };
                                default:
                                  return unexpected(sessionSlot76, "SessionSlot");
                              }
                            }
                            default:
                              return unexpected(sessionSlot74, "SessionSlot");
                          }
                        }
                        default:
                          return unexpected(numberMatch10, "NumberMatch");
                      }
                    }
                    case "session_finished": {
                      const sessionSlot77 = loginStateSessionsAt(loginState.sessions, signInRequest.candidate);
                      switch (sessionSlot77.kind) {
                        case "no_session":
                          return storedAt(
                            signInRequest.candidate,
                            startSession(currentTime, sessionLimits, user),
                          );
                        case "session_running": {
                          const sessionSlot78 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                          switch (sessionSlot78.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.spare,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running":
                              return { kind: "no_target" };
                            case "session_finished":
                              return { kind: "no_target" };
                            default:
                              return unexpected(sessionSlot78, "SessionSlot");
                          }
                        }
                        case "session_finished": {
                          const sessionSlot79 = loginStateSessionsAt(loginState.sessions, signInRequest.spare);
                          switch (sessionSlot79.kind) {
                            case "no_session":
                              return storedAt(
                                signInRequest.spare,
                                startSession(currentTime, sessionLimits, user),
                              );
                            case "session_running":
                              return { kind: "no_target" };
                            case "session_finished":
                              return { kind: "no_target" };
                            default:
                              return unexpected(sessionSlot79, "SessionSlot");
                          }
                        }
                        default:
                          return unexpected(sessionSlot77, "SessionSlot");
                      }
                    }
                    default:
                      return unexpected(sessionSlot67, "SessionSlot");
                  }
                }
                default:
                  return unexpected(sessionSlot14, "SessionSlot");
              }
            }
            default:
              return unexpected(loginRecord.opened, "OpenedSession");
          }
        })();
        switch (target.kind) {
          case "no_target":
            return { kind: "not_placed" };
          case "target_at": {
            const targeted = target.value;
            return {
              kind: "placed",
              value: {
                number: targeted.number,
                session: targeted.session,
                first: closeEarlier(loginRecord.opened, targeted.number),
                second: closeCookie(
                  presentedSlot(
                    signInRequest.proof,
                    loginStateSessionsAt(loginState.sessions, signInRequest.session),
                  ),
                  signInRequest.session,
                  targeted.number,
                ),
              },
            };
          }
          default:
            return unexpected(target, "Target");
        }
      })();
      return sameUserSignIn(
        matchNumber(signInMark.user, user),
        placement,
        signInRequest.login,
        loginRecord,
        signInMark,
      );
    }
    default:
      return unexpected(passwordResult, "PasswordResult");
  }
};

export const progressSignIn = (
  loginProgress: LoginProgress,
  currentTime: Time,
  sessionLimits: SessionLimits,
  loginState: LoginState,
  signInRequest: SignInRequest,
  loginRecord: LoginRecord,
): LoginVerdict => {
  switch (loginProgress.kind) {
    case "awaiting_user":
      return firstSignIn(
        signInRequest.password,
        currentTime,
        sessionLimits,
        loginState,
        signInRequest,
        loginRecord,
      );
    case "awaiting_consent": {
      const signInMark = loginProgress.value;
      return resentSignIn(
        signInRequest.password,
        currentTime,
        sessionLimits,
        loginState,
        signInRequest,
        loginRecord,
        signInMark,
      );
    }
    case "login_done":
      return unchangedWith("stale_login");
    default:
      return unexpected(loginProgress, "LoginProgress");
  }
};

export const signInTo = (
  loginSlot: LoginSlot,
  currentTime: Time,
  sessionLimits: SessionLimits,
  loginState: LoginState,
  signInRequest: SignInRequest,
): LoginVerdict => {
  switch (loginSlot.kind) {
    case "no_login":
      return unchangedWith("stale_login");
    case "login_of": {
      const loginRecord = loginSlot.value;
      return guardedLogin(
        matchNumber(loginRecord.browser, signInRequest.browser),
        timelinessAt(currentTime, loginRecord.expiresAt),
        unlessOver(
          standingOf(loginRecord.opened, loginState),
          progressSignIn(
            loginRecord.progress,
            currentTime,
            sessionLimits,
            loginState,
            signInRequest,
            loginRecord,
          ),
        ),
      );
    }
    default:
      return unexpected(loginSlot, "LoginSlot");
  }
};

export const closeBeside = (
  sessionSlot: SessionSlot,
  openedSession: OpenedSession,
  session: SessionId,
): Closing => {
  switch (sessionSlot.kind) {
    case "no_session":
      return { kind: "closes_nothing" };
    case "session_running":
      return closeEarlier(openedSession, session);
    case "session_finished":
      return { kind: "closes_nothing" };
    default:
      return unexpected(sessionSlot, "SessionSlot");
  }
};

export const denyConsent = (
  sessionSlot: SessionSlot,
  consentRequest: ConsentRequest,
  loginRecord: LoginRecord,
): LoginVerdict => {
  return {
    reply: "access_denied",
    effect: {
      session: { kind: "session_unchanged" },
      first: closeBeside(sessionSlot, loginRecord.opened, consentRequest.session),
      second: { kind: "closes_nothing" },
      login: {
        kind: "login_stored",
        value: {
          login: consentRequest.login,
          record: movedLogin(loginRecord, loginRecord.opened, { kind: "login_done" }),
        },
      },
      binding: { kind: "code_unbound" },
    },
  };
};

export const signInAgain = (
  login: LoginId,
  loginRecord: LoginRecord,
): LoginVerdict => {
  return {
    reply: "sign_in_page",
    effect: {
      session: { kind: "session_unchanged" },
      first: { kind: "closes_nothing" },
      second: { kind: "closes_nothing" },
      login: {
        kind: "login_stored",
        value: { login, record: movedLogin(loginRecord, loginRecord.opened, { kind: "awaiting_user" }) },
      },
      binding: { kind: "code_unbound" },
    },
  };
};

export const issueConsented = (
  currentTime: Time,
  sessionLimits: SessionLimits,
  consentRequest: ConsentRequest,
  loginRecord: LoginRecord,
  sessionRecord: SessionRecord,
): LoginVerdict => {
  return {
    reply: "code_allowed",
    effect: {
      session: {
        kind: "session_stored",
        value: {
          session: consentRequest.session,
          record: {
            user: sessionRecord.user,
            signedInAt: sessionRecord.signedInAt,
            idleUntil: timeAfter(currentTime, sessionLimits.idle),
            expiresAt: sessionRecord.expiresAt,
            consents: put(sessionRecord.consents, loginRecord.client, "consented"),
          },
        },
      },
      first: closeEarlier(loginRecord.opened, consentRequest.session),
      second: { kind: "closes_nothing" },
      login: {
        kind: "login_stored",
        value: {
          login: consentRequest.login,
          record: movedLogin(loginRecord, loginRecord.opened, { kind: "login_done" }),
        },
      },
      binding: {
        kind: "code_bound",
        value: {
          code: consentRequest.code,
          record: {
            client: loginRecord.client,
            user: sessionRecord.user,
            session: consentRequest.session,
            signedInAt: sessionRecord.signedInAt,
          },
        },
      },
    },
  };
};

export const consentingUser = (
  numberMatch: NumberMatch,
  loginVerdict1: LoginVerdict,
  loginVerdict2: LoginVerdict,
): LoginVerdict => {
  switch (numberMatch) {
    case "numbers_match":
      return loginVerdict1;
    case "numbers_differ":
      return loginVerdict2;
    default:
      return unexpected(numberMatch, "NumberMatch");
  }
};

export const allowConsent = (
  presence: Presence,
  currentTime: Time,
  sessionLimits: SessionLimits,
  consentRequest: ConsentRequest,
  loginRecord: LoginRecord,
  signInMark: SignInMark,
  bindingSlot: BindingSlot,
): LoginVerdict => {
  switch (presence.kind) {
    case "nobody":
      return signInAgain(consentRequest.login, loginRecord);
    case "signed_in": {
      const sessionRecord = presence.value;
      return consentingUser(
        matchNumber(sessionRecord.user, signInMark.user),
        whenCodeFree(
          bindingSlot,
          issueConsented(currentTime, sessionLimits, consentRequest, loginRecord, sessionRecord),
        ),
        signInAgain(consentRequest.login, loginRecord),
      );
    }
    default:
      return unexpected(presence, "Presence");
  }
};

export const decidedConsent = (
  consentDecision: ConsentDecision,
  loginVerdict1: LoginVerdict,
  loginVerdict2: LoginVerdict,
): LoginVerdict => {
  switch (consentDecision) {
    case "consent_allowed":
      return loginVerdict1;
    case "consent_denied":
      return loginVerdict2;
    default:
      return unexpected(consentDecision, "ConsentDecision");
  }
};

export const progressConsent = (
  loginProgress: LoginProgress,
  currentTime: Time,
  loginState: LoginState,
  sessionLimits: SessionLimits,
  consentRequest: ConsentRequest,
  loginRecord: LoginRecord,
): LoginVerdict => {
  switch (loginProgress.kind) {
    case "awaiting_user":
      return unchangedWith("stale_login");
    case "awaiting_consent": {
      const signInMark = loginProgress.value;
      return decidedConsent(
        consentRequest.decision,
        allowConsent(
          presenceAt(
            currentTime,
            consentRequest.proof,
            loginStateSessionsAt(loginState.sessions, consentRequest.session),
          ),
          currentTime,
          sessionLimits,
          consentRequest,
          loginRecord,
          signInMark,
          loginStateBindingsAt(loginState.bindings, consentRequest.code),
        ),
        denyConsent(
          presentedSlot(
            consentRequest.proof,
            loginStateSessionsAt(loginState.sessions, consentRequest.session),
          ),
          consentRequest,
          loginRecord,
        ),
      );
    }
    case "login_done":
      return unchangedWith("stale_login");
    default:
      return unexpected(loginProgress, "LoginProgress");
  }
};

export const consentTo = (
  loginSlot: LoginSlot,
  currentTime: Time,
  loginState: LoginState,
  sessionLimits: SessionLimits,
  consentRequest: ConsentRequest,
): LoginVerdict => {
  switch (loginSlot.kind) {
    case "no_login":
      return unchangedWith("stale_login");
    case "login_of": {
      const loginRecord = loginSlot.value;
      return guardedLogin(
        matchNumber(loginRecord.browser, consentRequest.browser),
        timelinessAt(currentTime, loginRecord.expiresAt),
        unlessOver(
          standingOf(loginRecord.opened, loginState),
          progressConsent(
            loginRecord.progress,
            currentTime,
            loginState,
            sessionLimits,
            consentRequest,
            loginRecord,
          ),
        ),
      );
    }
    default:
      return unexpected(loginSlot, "LoginSlot");
  }
};

export const signOutOf = (
  sessionSlot: SessionSlot,
  session: SessionId,
): LoginVerdict => {
  switch (sessionSlot.kind) {
    case "no_session":
      return unchangedWith("not_signed_in");
    case "session_running":
      return {
        reply: "signed_out",
        effect: {
          session: { kind: "session_unchanged" },
          first: { kind: "closes_session", value: session },
          second: { kind: "closes_nothing" },
          login: { kind: "login_unchanged" },
          binding: { kind: "code_unbound" },
        },
      };
    case "session_finished":
      return unchangedWith("not_signed_in");
    default:
      return unexpected(sessionSlot, "SessionSlot");
  }
};

export const loginRule = (
  state: State,
  loginState: LoginState,
  sessionLimits: SessionLimits,
  loginCommand: LoginCommand,
): LoginVerdict => {
  switch (loginCommand.kind) {
    case "request_login": {
      const loginRequest = loginCommand.value;
      return requestAt(state.clock, loginState, sessionLimits, loginRequest);
    }
    case "sign_in": {
      const signInRequest = loginCommand.value;
      return signInTo(
        loginStateLoginsAt(loginState.logins, signInRequest.login),
        state.clock,
        sessionLimits,
        loginState,
        signInRequest,
      );
    }
    case "answer_consent": {
      const consentRequest = loginCommand.value;
      return consentTo(
        loginStateLoginsAt(loginState.logins, consentRequest.login),
        state.clock,
        loginState,
        sessionLimits,
        consentRequest,
      );
    }
    case "sign_out": {
      const session = loginCommand.value;
      return signOutOf(loginStateSessionsAt(loginState.sessions, session), session);
    }
    default:
      return unexpected(loginCommand, "LoginCommand");
  }
};

export const storeSession = (
  loginState: LoginState,
  sessionChange: SessionChange,
): LoginState => {
  switch (sessionChange.kind) {
    case "session_unchanged":
      return loginState;
    case "session_stored": {
      const storedSession = sessionChange.value;
      return {
        sessions: put(
          loginState.sessions,
          storedSession.session,
          { kind: "session_running", value: storedSession.record },
        ),
        logins: loginState.logins,
        bindings: loginState.bindings,
      };
    }
    default:
      return unexpected(sessionChange, "SessionChange");
  }
};

export const closeSession = (
  loginState: LoginState,
  closing: Closing,
): LoginState => {
  switch (closing.kind) {
    case "closes_nothing":
      return loginState;
    case "closes_session": {
      const session = closing.value;
      return {
        sessions: put(
          loginState.sessions,
          session,
          finishedSlot(loginStateSessionsAt(loginState.sessions, session)),
        ),
        logins: loginState.logins,
        bindings: loginState.bindings,
      };
    }
    default:
      return unexpected(closing, "Closing");
  }
};

export const storeLogin = (
  loginState: LoginState,
  loginChange: LoginChange,
): LoginState => {
  switch (loginChange.kind) {
    case "login_unchanged":
      return loginState;
    case "login_stored": {
      const storedLogin = loginChange.value;
      return {
        sessions: loginState.sessions,
        logins: put(loginState.logins, storedLogin.login, { kind: "login_of", value: storedLogin.record }),
        bindings: loginState.bindings,
      };
    }
    default:
      return unexpected(loginChange, "LoginChange");
  }
};

export const storeBinding = (
  loginState: LoginState,
  bindingChange: BindingChange,
): LoginState => {
  switch (bindingChange.kind) {
    case "code_unbound":
      return loginState;
    case "code_bound": {
      const storedBinding = bindingChange.value;
      return {
        sessions: loginState.sessions,
        logins: loginState.logins,
        bindings: put(
          loginState.bindings,
          storedBinding.code,
          { kind: "bound_to", value: storedBinding.record },
        ),
      };
    }
    default:
      return unexpected(bindingChange, "BindingChange");
  }
};

export const writtenState = (
  loginState1: LoginState,
  loginState2: LoginState,
  loginState3: LoginState,
): LoginState => {
  return { sessions: loginState1.sessions, logins: loginState2.logins, bindings: loginState3.bindings };
};

export const applyLogin = (
  loginState: LoginState,
  loginEffect: LoginEffect,
): LoginState => {
  return writtenState(
    closeSession(
      closeSession(storeSession(loginState, loginEffect.session), loginEffect.first),
      loginEffect.second,
    ),
    storeLogin(loginState, loginEffect.login),
    storeBinding(loginState, loginEffect.binding),
  );
};

export const backingMatching = (
  numberMatch: NumberMatch,
  backing: Backing,
): Backing => {
  switch (numberMatch) {
    case "numbers_match":
      return backing;
    case "numbers_differ":
      return "unbacked";
    default:
      return unexpected(numberMatch, "NumberMatch");
  }
};

export const backingSession = (
  sessionSlot: SessionSlot,
  user: UserId,
): Backing => {
  switch (sessionSlot.kind) {
    case "no_session":
      return "unbacked";
    case "session_running": {
      const sessionRecord = sessionSlot.value;
      return backingMatching(matchNumber(sessionRecord.user, user), "backed");
    }
    case "session_finished":
      return "unbacked";
    default:
      return unexpected(sessionSlot, "SessionSlot");
  }
};

export const backingOf = (
  loginState: LoginState,
  client: ClientId,
  bindingSlot: BindingSlot,
): Backing => {
  switch (bindingSlot.kind) {
    case "no_binding":
      return "unbacked";
    case "bound_to": {
      const codeBinding = bindingSlot.value;
      return backingMatching(
        matchNumber(codeBinding.client, client),
        backingSession(
          loginStateSessionsAt(loginState.sessions, codeBinding.session),
          codeBinding.user,
        ),
      );
    }
    default:
      return unexpected(bindingSlot, "BindingSlot");
  }
};

export const backedVerdict = (
  backing: Backing,
  verdict: Verdict,
): Verdict => {
  switch (backing) {
    case "backed":
      return verdict;
    case "unbacked":
      return { reply: "invalid_grant", outcome: { kind: "no_event" } };
    default:
      return unexpected(backing, "Backing");
  }
};

export const checkedEvent = (
  event: Event,
  loginState: LoginState,
  code: AuthorizationCode,
  verdict: Verdict,
): Verdict => {
  switch (event.kind) {
    case "code_issued":
      return verdict;
    case "code_exchanged": {
      const exchangeRecord = event.value;
      return backedVerdict(
        backingOf(
          loginState,
          exchangeRecord.granted.client,
          loginStateBindingsAt(loginState.bindings, code),
        ),
        verdict,
      );
    }
    case "replay_detected":
      return verdict;
    case "time_passed":
      return verdict;
    default:
      return unexpected(event, "Event");
  }
};

export const checkedExchange = (
  outcome: Outcome,
  loginState: LoginState,
  code: AuthorizationCode,
  verdict: Verdict,
): Verdict => {
  switch (outcome.kind) {
    case "no_event":
      return verdict;
    case "happened": {
      const event = outcome.value;
      return checkedEvent(event, loginState, code, verdict);
    }
    default:
      return unexpected(outcome, "Outcome");
  }
};

export const checkedVerdict = (
  verdict: Verdict,
  loginState: LoginState,
  code: AuthorizationCode,
): Verdict => {
  return checkedExchange(verdict.outcome, loginState, code, verdict);
};

export const exchangeForUser = (
  state: State,
  loginState: LoginState,
  presentation: Presentation,
): Verdict => {
  return checkedVerdict(
    presentAt(state, presentation, stateCodesAt(state.codes, presentation.code)),
    loginState,
    presentation.code,
  );
};

export const accessView = (
  accessState: AccessState,
  loginState: LoginState,
  session: SessionId,
): AccessState => {
  return {
    terms: accessState.terms,
    sessions: put(accessState.sessions, session, statusOf(loginStateSessionsAt(loginState.sessions, session))),
  };
};

export const bearerBacked = (
  backing: Backing,
  user: UserId,
): Bearer => {
  switch (backing) {
    case "backed":
      return { kind: "bearer_user", value: user };
    case "unbacked":
      return { kind: "bearer_refused" };
    default:
      return unexpected(backing, "Backing");
  }
};

export const bearerSession = (
  numberMatch: NumberMatch,
  bearer: Bearer,
): Bearer => {
  switch (numberMatch) {
    case "numbers_match":
      return bearer;
    case "numbers_differ":
      return { kind: "bearer_refused" };
    default:
      return unexpected(numberMatch, "NumberMatch");
  }
};

export const bearerTerms = (
  termsSlot: TermsSlot,
  codeBinding: CodeBinding,
  backing: Backing,
): Bearer => {
  switch (termsSlot.kind) {
    case "no_terms":
      return { kind: "bearer_refused" };
    case "terms_of": {
      const tokenTerms = termsSlot.value;
      return bearerSession(
        matchNumber(tokenTerms.session, codeBinding.session),
        bearerBacked(backing, codeBinding.user),
      );
    }
    default:
      return unexpected(termsSlot, "TermsSlot");
  }
};

export const bearerBinding = (
  bindingSlot: BindingSlot,
  termsSlot: TermsSlot,
  backing: Backing,
): Bearer => {
  switch (bindingSlot.kind) {
    case "no_binding":
      return { kind: "bearer_refused" };
    case "bound_to": {
      const codeBinding = bindingSlot.value;
      return bearerTerms(termsSlot, codeBinding, backing);
    }
    default:
      return unexpected(bindingSlot, "BindingSlot");
  }
};

export const bearerToken = (
  tokenSlot: TokenSlot,
  termsSlot: TermsSlot,
  loginState: LoginState,
): Bearer => {
  switch (tokenSlot.kind) {
    case "no_token":
      return { kind: "bearer_refused" };
    case "token_of": {
      const issuedToken = tokenSlot.value;
      return bearerBinding(
        loginStateBindingsAt(loginState.bindings, issuedToken.code),
        termsSlot,
        backingOf(
          loginState,
          issuedToken.client,
          loginStateBindingsAt(loginState.bindings, issuedToken.code),
        ),
      );
    }
    default:
      return unexpected(tokenSlot, "TokenSlot");
  }
};

export const bearerChecked = (
  accessReply: AccessReply,
  bearer: Bearer,
): Bearer => {
  switch (accessReply) {
    case "access_accepted":
      return bearer;
    case "invalid_token":
      return { kind: "bearer_refused" };
    default:
      return unexpected(accessReply, "AccessReply");
  }
};

export const judgeRecorded = (
  termsSlot: TermsSlot,
  state: State,
  accessState: AccessState,
  loginState: LoginState,
  token: TokenId,
): Bearer => {
  switch (termsSlot.kind) {
    case "no_terms":
      return { kind: "bearer_refused" };
    case "terms_of": {
      const tokenTerms = termsSlot.value;
      const accessReply = ((): AccessReply => {
        const tokenSlot = stateTokensAt(state.tokens, token);
        switch (tokenSlot.kind) {
          case "no_token":
            return "invalid_token";
          case "token_of": {
            const issuedToken = tokenSlot.value;
            const termsSlot2 = accessStateTermsAt(accessState.terms, token);
            switch (termsSlot2.kind) {
              case "no_terms":
                return "invalid_token";
              case "terms_of": {
                const tokenTerms2 = termsSlot2.value;
                return decideAccess(
                  issuedToken.status,
                  timelinessAt(state.clock, tokenTerms2.expiresAt),
                  accessStateSessionsAt(
                    put(
                      accessState.sessions,
                      tokenTerms.session,
                      statusOf(loginStateSessionsAt(loginState.sessions, tokenTerms.session)),
                    ),
                    tokenTerms2.session,
                  ),
                );
              }
              default:
                return unexpected(termsSlot2, "TermsSlot");
            }
          }
          default:
            return unexpected(tokenSlot, "TokenSlot");
        }
      })();
      const bearer = ((): Bearer => {
        const tokenSlot2 = stateTokensAt(state.tokens, token);
        switch (tokenSlot2.kind) {
          case "no_token":
            return { kind: "bearer_refused" };
          case "token_of": {
            const issuedToken2 = tokenSlot2.value;
            const bindingSlot = loginStateBindingsAt(loginState.bindings, issuedToken2.code);
            switch (bindingSlot.kind) {
              case "no_binding":
                return { kind: "bearer_refused" };
              case "bound_to": {
                const codeBinding = bindingSlot.value;
                return bearerSession(
                  matchNumber(tokenTerms.session, codeBinding.session),
                  bearerBacked(
                    backingOf(
                      loginState,
                      issuedToken2.client,
                      loginStateBindingsAt(loginState.bindings, issuedToken2.code),
                    ),
                    codeBinding.user,
                  ),
                );
              }
              default:
                return unexpected(bindingSlot, "BindingSlot");
            }
          }
          default:
            return unexpected(tokenSlot2, "TokenSlot");
        }
      })();
      return bearerChecked(accessReply, bearer);
    }
    default:
      return unexpected(termsSlot, "TermsSlot");
  }
};

export const judgeBearer = (
  state: State,
  accessState: AccessState,
  loginState: LoginState,
  token: TokenId,
): Bearer => {
  return judgeRecorded(accessStateTermsAt(accessState.terms, token), state, accessState, loginState, token);
};

export const initialIdentity: IdentityState = { current: { clock: requireTime(0), codes: new Map(), tokens: new Map() }, nonces: new Map() };

export const presenceOfNonce = (
  nonceSlot: NonceSlot,
): NoncePresence => {
  switch (nonceSlot.kind) {
    case "no_nonce":
      return "without_nonce";
    case "nonce_of":
      return "with_nonce";
    default:
      return unexpected(nonceSlot, "NonceSlot");
  }
};

export const issuanceNoted = (
  notedIssuance: NotedIssuance,
): Issuance => {
  return {
    code: notedIssuance.issuance.code,
    client: notedIssuance.issuance.client,
    expiresAt: notedIssuance.issuance.expiresAt,
    version: notedIssuance.issuance.version,
    challenge: notedIssuance.issuance.challenge,
    kind: notedIssuance.issuance.kind,
    nonce: presenceOfNonce(notedIssuance.nonce),
  };
};

export const issueNoted = (
  state: State,
  notedIssuance: NotedIssuance,
): NotedVerdict => {
  return {
    verdict: issueChecked(
      checkIssue(
        notedIssuance.issuance.version,
        notedIssuance.issuance.kind,
        notedIssuance.issuance.challenge,
        presenceOfNonce(notedIssuance.nonce),
      ),
      numbered(
        issueAt(
          issuanceNoted(notedIssuance),
          stateCodesAt(state.codes, notedIssuance.issuance.code),
        ),
      ),
    ),
    nonce: notedIssuance.nonce,
  };
};

export const applyNotedEvent = (
  identityState: IdentityState,
  nonceSlot: NonceSlot,
  event: Event,
): IdentityState => {
  switch (event.kind) {
    case "code_issued": {
      const issuance = event.value;
      return {
        current: {
          clock: identityState.current.clock,
          codes: put(
            identityState.current.codes,
            issuance.code,
            {
              kind: "unused",
              value: {
                client: issuance.client,
                expiresAt: issuance.expiresAt,
                version: issuance.version,
                challenge: issuance.challenge,
                kind: issuance.kind,
              },
            },
          ),
          tokens: identityState.current.tokens,
        },
        nonces: put(identityState.nonces, issuance.code, nonceSlot),
      };
    }
    case "code_exchanged": {
      const exchangeRecord = event.value;
      return {
        current: {
          clock: identityState.current.clock,
          codes: put(
            identityState.current.codes,
            exchangeRecord.code,
            {
              kind: "used",
              value: { granted: exchangeRecord.granted, token: exchangeRecord.token },
            },
          ),
          tokens: put(
            identityState.current.tokens,
            exchangeRecord.token,
            {
              kind: "token_of",
              value: { code: exchangeRecord.code, client: exchangeRecord.granted.client, status: "active" },
            },
          ),
        },
        nonces: identityState.nonces,
      };
    }
    case "replay_detected": {
      const replayRecord = event.value;
      return {
        current: {
          clock: identityState.current.clock,
          codes: identityState.current.codes,
          tokens: put(
            identityState.current.tokens,
            replayRecord.token,
            revoke(stateTokensAt(identityState.current.tokens, replayRecord.token)),
          ),
        },
        nonces: identityState.nonces,
      };
    }
    case "time_passed":
      return {
        current: {
          clock: nextTime(identityState.current.clock),
          codes: identityState.current.codes,
          tokens: identityState.current.tokens,
        },
        nonces: identityState.nonces,
      };
    default:
      return unexpected(event, "Event");
  }
};

export const applyNoted = (
  identityState: IdentityState,
  notedVerdict: NotedVerdict,
): IdentityState => {
  switch (notedVerdict.verdict.outcome.kind) {
    case "no_event":
      return identityState;
    case "happened": {
      const event = notedVerdict.verdict.outcome.value;
      return applyNotedEvent(identityState, notedVerdict.nonce, event);
    }
    default:
      return unexpected(notedVerdict.verdict.outcome, "Outcome");
  }
};

export const claimsOf = (
  identityState: IdentityState,
  identityRequest: IdentityRequest,
  exchangeRecord: ExchangeRecord,
  codeBinding: CodeBinding,
): IdentityClaims => {
  return {
    subject: codeBinding.user,
    audience: exchangeRecord.granted.client,
    nonce: identityStateNoncesAt(identityState.nonces, exchangeRecord.code),
    issuedAt: identityState.current.clock,
    expiresAt: identityRequest.expiresAt,
    authenticatedAt: codeBinding.signedInAt,
    session: codeBinding.session,
  };
};

export const respondWithin = (
  lifetimeCheck: LifetimeCheck,
  verdict: Verdict,
  identityClaims: IdentityClaims,
): TokenResponse => {
  switch (lifetimeCheck) {
    case "lifetime_allowed":
      return { kind: "response_issued", value: { verdict, claims: identityClaims } };
    case "lifetime_empty":
      return { kind: "response_withheld" };
    case "lifetime_too_long":
      return { kind: "response_withheld" };
    default:
      return unexpected(lifetimeCheck, "LifetimeCheck");
  }
};

export const respondBound = (
  bindingSlot: BindingSlot,
  verdict: Verdict,
  identityState: IdentityState,
  identityRequest: IdentityRequest,
  exchangeRecord: ExchangeRecord,
): TokenResponse => {
  switch (bindingSlot.kind) {
    case "no_binding":
      return { kind: "response_refused", value: { reply: "invalid_grant", outcome: { kind: "no_event" } } };
    case "bound_to": {
      const codeBinding = bindingSlot.value;
      return respondWithin(
        checkLifetime(
          identityState.current.clock,
          identityRequest.expiresAt,
          identityRequest.longest,
        ),
        verdict,
        claimsOf(identityState, identityRequest, exchangeRecord, codeBinding),
      );
    }
    default:
      return unexpected(bindingSlot, "BindingSlot");
  }
};

export const respondEvent = (
  event: Event,
  verdict: Verdict,
  identityState: IdentityState,
  loginState: LoginState,
  identityRequest: IdentityRequest,
): TokenResponse => {
  switch (event.kind) {
    case "code_issued":
      return { kind: "response_refused", value: verdict };
    case "code_exchanged": {
      const exchangeRecord = event.value;
      return respondBound(
        loginStateBindingsAt(loginState.bindings, exchangeRecord.code),
        verdict,
        identityState,
        identityRequest,
        exchangeRecord,
      );
    }
    case "replay_detected":
      return { kind: "response_refused", value: verdict };
    case "time_passed":
      return { kind: "response_refused", value: verdict };
    default:
      return unexpected(event, "Event");
  }
};

export const respondOutcome = (
  outcome: Outcome,
  verdict: Verdict,
  identityState: IdentityState,
  loginState: LoginState,
  identityRequest: IdentityRequest,
): TokenResponse => {
  switch (outcome.kind) {
    case "no_event":
      return { kind: "response_refused", value: verdict };
    case "happened": {
      const event = outcome.value;
      return respondEvent(event, verdict, identityState, loginState, identityRequest);
    }
    default:
      return unexpected(outcome, "Outcome");
  }
};

export const respondReply = (
  reply: Reply,
  verdict: Verdict,
  identityState: IdentityState,
  loginState: LoginState,
  identityRequest: IdentityRequest,
): TokenResponse => {
  switch (reply) {
    case "accepted":
      return respondOutcome(verdict.outcome, verdict, identityState, loginState, identityRequest);
    case "invalid_client":
      return { kind: "response_refused", value: verdict };
    case "invalid_grant":
      return { kind: "response_refused", value: verdict };
    case "host_reused_number":
      return { kind: "response_refused", value: verdict };
    case "invalid_request":
      return { kind: "response_refused", value: verdict };
    default:
      return unexpected(reply, "Reply");
  }
};

export const respondVerdict = (
  verdict: Verdict,
  identityState: IdentityState,
  loginState: LoginState,
  identityRequest: IdentityRequest,
): TokenResponse => {
  return respondReply(verdict.reply, verdict, identityState, loginState, identityRequest);
};

export const respond = (
  identityState: IdentityState,
  loginState: LoginState,
  identityRequest: IdentityRequest,
): TokenResponse => {
  return respondVerdict(
    exchangeForUser(identityState.current, loginState, identityRequest.presentation),
    identityState,
    loginState,
    identityRequest,
  );
};

export const applyResponse = (
  identityState: IdentityState,
  tokenResponse: TokenResponse,
): IdentityState => {
  switch (tokenResponse.kind) {
    case "response_withheld":
      return identityState;
    case "response_refused": {
      const verdict = tokenResponse.value;
      switch (verdict.outcome.kind) {
        case "no_event":
          return identityState;
        case "happened": {
          const event = verdict.outcome.value;
          return applyNotedEvent(identityState, { kind: "no_nonce" }, event);
        }
        default:
          return unexpected(verdict.outcome, "Outcome");
      }
    }
    case "response_issued": {
      const issuedResponse = tokenResponse.value;
      switch (issuedResponse.verdict.outcome.kind) {
        case "no_event":
          return identityState;
        case "happened": {
          const event2 = issuedResponse.verdict.outcome.value;
          return applyNotedEvent(identityState, { kind: "no_nonce" }, event2);
        }
        default:
          return unexpected(issuedResponse.verdict.outcome, "Outcome");
      }
    }
    default:
      return unexpected(tokenResponse, "TokenResponse");
  }
};

export const initialLogout: LogoutState = { login: { sessions: new Map(), logins: new Map(), bindings: new Map() }, logouts: new Map() };

export const replyOnly = (
  logoutReply: LogoutReply,
): LogoutVerdict => {
  return { reply: logoutReply, closing: { kind: "closes_nothing" }, change: { kind: "logout_unchanged" } };
};

export const askLogout = (
  currentTime: Time,
  duration2: Duration,
  logoutRequest: LogoutRequest,
  departure: Departure,
): LogoutVerdict => {
  return {
    reply: { kind: "confirmation_page", value: logoutRequest.session },
    closing: { kind: "closes_nothing" },
    change: {
      kind: "logout_stored",
      value: {
        logout: logoutRequest.logout,
        record: {
          browser: logoutRequest.browser,
          target: logoutRequest.session,
          leaving: departure,
          expiresAt: timeAfter(currentTime, duration2),
          progress: "awaiting_answer",
        },
      },
    },
  };
};

export const whenLogoutFree = (
  logoutSlot: LogoutSlot,
  logoutVerdict: LogoutVerdict,
): LogoutVerdict => {
  switch (logoutSlot.kind) {
    case "no_logout":
      return logoutVerdict;
    case "logout_of":
      return replyOnly({ kind: "logout_number_in_use" });
    default:
      return unexpected(logoutSlot, "LogoutSlot");
  }
};

export const requestAs = (
  presence: Presence,
  departure: Departure,
  currentTime: Time,
  duration2: Duration,
  logoutRequest: LogoutRequest,
  logoutSlot: LogoutSlot,
): LogoutVerdict => {
  switch (presence.kind) {
    case "nobody":
      return replyOnly({ kind: "logout_complete", value: departure });
    case "signed_in":
      return whenLogoutFree(logoutSlot, askLogout(currentTime, duration2, logoutRequest, departure));
    default:
      return unexpected(presence, "Presence");
  }
};

export const requestChecked = (
  departureCheck: DepartureCheck,
  presence: Presence,
  currentTime: Time,
  duration2: Duration,
  logoutRequest: LogoutRequest,
  logoutSlot: LogoutSlot,
): LogoutVerdict => {
  switch (departureCheck.kind) {
    case "departure_refused":
      return replyOnly({ kind: "logout_refused" });
    case "departure_allowed": {
      const departure = departureCheck.value;
      return requestAs(presence, departure, currentTime, duration2, logoutRequest, logoutSlot);
    }
    default:
      return unexpected(departureCheck, "DepartureCheck");
  }
};

export const movedLogout = (
  logoutRecord: LogoutRecord,
  session: SessionId,
  departure: Departure,
  logoutProgress: LogoutProgress,
): LogoutRecord => {
  return {
    browser: logoutRecord.browser,
    target: session,
    leaving: departure,
    expiresAt: logoutRecord.expiresAt,
    progress: logoutProgress,
  };
};

export const answered = (
  logoutReply: LogoutReply,
  closing: Closing,
  logout: LogoutId,
  logoutRecord: LogoutRecord,
): LogoutVerdict => {
  return {
    reply: logoutReply,
    closing,
    change: { kind: "logout_stored", value: { logout, record: logoutRecord } },
  };
};

export const completeLogout = (
  closing: Closing,
  logout: LogoutId,
  logoutRecord: LogoutRecord,
): LogoutVerdict => {
  return answered(
    { kind: "logout_complete", value: logoutRecord.leaving },
    closing,
    logout,
    movedLogout(logoutRecord, logoutRecord.target, logoutRecord.leaving, "logout_done"),
  );
};

export const finishTarget = (
  sessionSlot: SessionSlot,
  logout: LogoutId,
  logoutRecord: LogoutRecord,
): LogoutVerdict => {
  switch (sessionSlot.kind) {
    case "no_session":
      return completeLogout({ kind: "closes_nothing" }, logout, logoutRecord);
    case "session_running":
      return completeLogout({ kind: "closes_session", value: logoutRecord.target }, logout, logoutRecord);
    case "session_finished":
      return completeLogout({ kind: "closes_nothing" }, logout, logoutRecord);
    default:
      return unexpected(sessionSlot, "SessionSlot");
  }
};

export const askAgain = (
  session: SessionId,
  logout: LogoutId,
  logoutRecord: LogoutRecord,
): LogoutVerdict => {
  return answered(
    { kind: "confirmation_page", value: session },
    { kind: "closes_nothing" },
    logout,
    movedLogout(logoutRecord, session, logoutRecord.leaving, "awaiting_answer"),
  );
};

export const finishMatching = (
  numberMatch: NumberMatch,
  sessionSlot: SessionSlot,
  logoutAnswer: LogoutAnswer,
  logoutRecord: LogoutRecord,
): LogoutVerdict => {
  switch (numberMatch) {
    case "numbers_match":
      return finishTarget(sessionSlot, logoutAnswer.logout, logoutRecord);
    case "numbers_differ":
      return askAgain(logoutAnswer.session, logoutAnswer.logout, logoutRecord);
    default:
      return unexpected(numberMatch, "NumberMatch");
  }
};

export const confirmShown = (
  presence: Presence,
  sessionSlot: SessionSlot,
  logoutAnswer: LogoutAnswer,
  logoutRecord: LogoutRecord,
): LogoutVerdict => {
  switch (presence.kind) {
    case "nobody":
      return finishTarget(sessionSlot, logoutAnswer.logout, logoutRecord);
    case "signed_in":
      return finishMatching(
        matchNumber(logoutAnswer.session, logoutRecord.target),
        sessionSlot,
        logoutAnswer,
        logoutRecord,
      );
    default:
      return unexpected(presence, "Presence");
  }
};

export const askUnshown = (
  presence: Presence,
  logoutAnswer: LogoutAnswer,
  logoutRecord: LogoutRecord,
): LogoutVerdict => {
  switch (presence.kind) {
    case "nobody":
      return askAgain(logoutRecord.target, logoutAnswer.logout, logoutRecord);
    case "signed_in":
      return askAgain(logoutAnswer.session, logoutAnswer.logout, logoutRecord);
    default:
      return unexpected(presence, "Presence");
  }
};

export const confirmChecked = (
  numberMatch: NumberMatch,
  presence: Presence,
  sessionSlot: SessionSlot,
  logoutAnswer: LogoutAnswer,
  logoutRecord: LogoutRecord,
): LogoutVerdict => {
  switch (numberMatch) {
    case "numbers_match":
      return confirmShown(presence, sessionSlot, logoutAnswer, logoutRecord);
    case "numbers_differ":
      return askUnshown(presence, logoutAnswer, logoutRecord);
    default:
      return unexpected(numberMatch, "NumberMatch");
  }
};

export const confirmLogout = (
  presence: Presence,
  sessionSlot: SessionSlot,
  logoutAnswer: LogoutAnswer,
  logoutRecord: LogoutRecord,
): LogoutVerdict => {
  return confirmChecked(
    matchNumber(logoutAnswer.shown, logoutRecord.target),
    presence,
    sessionSlot,
    logoutAnswer,
    logoutRecord,
  );
};

export const cancelLogout = (
  presence: Presence,
  logout: LogoutId,
  logoutRecord: LogoutRecord,
): LogoutVerdict => {
  switch (presence.kind) {
    case "nobody":
      return answered(
        { kind: "logout_complete", value: { kind: "stays" } },
        { kind: "closes_nothing" },
        logout,
        movedLogout(logoutRecord, logoutRecord.target, { kind: "stays" }, "kept_signed_in"),
      );
    case "signed_in":
      return answered(
        { kind: "cancel_page" },
        { kind: "closes_nothing" },
        logout,
        movedLogout(logoutRecord, logoutRecord.target, logoutRecord.leaving, "kept_signed_in"),
      );
    default:
      return unexpected(presence, "Presence");
  }
};

export const repeatLogout = (
  presence: Presence,
  logout: LogoutId,
  logoutRecord: LogoutRecord,
): LogoutVerdict => {
  switch (presence.kind) {
    case "nobody":
      return completeLogout({ kind: "closes_nothing" }, logout, logoutRecord);
    case "signed_in":
      return replyOnly({ kind: "stale_logout" });
    default:
      return unexpected(presence, "Presence");
  }
};

export const decideWaiting = (
  logoutDecision: LogoutDecision,
  presence: Presence,
  sessionSlot: SessionSlot,
  logoutAnswer: LogoutAnswer,
  logoutRecord: LogoutRecord,
): LogoutVerdict => {
  switch (logoutDecision) {
    case "logout_confirmed":
      return confirmLogout(presence, sessionSlot, logoutAnswer, logoutRecord);
    case "logout_canceled":
      return cancelLogout(presence, logoutAnswer.logout, logoutRecord);
    default:
      return unexpected(logoutDecision, "LogoutDecision");
  }
};

export const decideDone = (
  logoutDecision: LogoutDecision,
  presence: Presence,
  logout: LogoutId,
  logoutRecord: LogoutRecord,
): LogoutVerdict => {
  switch (logoutDecision) {
    case "logout_confirmed":
      return repeatLogout(presence, logout, logoutRecord);
    case "logout_canceled":
      return replyOnly({ kind: "stale_logout" });
    default:
      return unexpected(logoutDecision, "LogoutDecision");
  }
};

export const decideKept = (
  logoutDecision: LogoutDecision,
  presence: Presence,
  logout: LogoutId,
  logoutRecord: LogoutRecord,
): LogoutVerdict => {
  switch (logoutDecision) {
    case "logout_confirmed":
      return replyOnly({ kind: "stale_logout" });
    case "logout_canceled":
      return cancelLogout(presence, logout, logoutRecord);
    default:
      return unexpected(logoutDecision, "LogoutDecision");
  }
};

export const progressLogout = (
  logoutProgress: LogoutProgress,
  presence: Presence,
  sessionSlot: SessionSlot,
  logoutAnswer: LogoutAnswer,
  logoutRecord: LogoutRecord,
): LogoutVerdict => {
  switch (logoutProgress) {
    case "awaiting_answer":
      return decideWaiting(logoutAnswer.decision, presence, sessionSlot, logoutAnswer, logoutRecord);
    case "logout_done":
      return decideDone(logoutAnswer.decision, presence, logoutAnswer.logout, logoutRecord);
    case "kept_signed_in":
      return decideKept(logoutAnswer.decision, presence, logoutAnswer.logout, logoutRecord);
    default:
      return unexpected(logoutProgress, "LogoutProgress");
  }
};

export const guardedLogout = (
  numberMatch: NumberMatch,
  timeliness: Timeliness,
  logoutVerdict: LogoutVerdict,
): LogoutVerdict => {
  switch (numberMatch) {
    case "numbers_match":
      switch (timeliness) {
        case "in_time":
          return logoutVerdict;
        case "expired":
          return replyOnly({ kind: "stale_logout" });
        default:
          return unexpected(timeliness, "Timeliness");
      }
    case "numbers_differ":
      return replyOnly({ kind: "stale_logout" });
    default:
      return unexpected(numberMatch, "NumberMatch");
  }
};

export const answerTo = (
  logoutSlot: LogoutSlot,
  currentTime: Time,
  loginState: LoginState,
  logoutAnswer: LogoutAnswer,
): LogoutVerdict => {
  switch (logoutSlot.kind) {
    case "no_logout":
      return replyOnly({ kind: "stale_logout" });
    case "logout_of": {
      const logoutRecord = logoutSlot.value;
      return guardedLogout(
        matchNumber(logoutRecord.browser, logoutAnswer.browser),
        timelinessAt(currentTime, logoutRecord.expiresAt),
        progressLogout(
          logoutRecord.progress,
          presenceAt(
            currentTime,
            logoutAnswer.proof,
            loginStateSessionsAt(loginState.sessions, logoutAnswer.session),
          ),
          loginStateSessionsAt(loginState.sessions, logoutRecord.target),
          logoutAnswer,
          logoutRecord,
        ),
      );
    }
    default:
      return unexpected(logoutSlot, "LogoutSlot");
  }
};

export const logoutRule = (
  state: State,
  logoutState: LogoutState,
  duration2: Duration,
  logoutCommand: LogoutCommand,
): LogoutVerdict => {
  switch (logoutCommand.kind) {
    case "request_logout": {
      const logoutRequest = logoutCommand.value;
      return requestChecked(
        chooseDeparture(logoutRequest.departure),
        presenceAt(
          state.clock,
          logoutRequest.proof,
          loginStateSessionsAt(logoutState.login.sessions, logoutRequest.session),
        ),
        state.clock,
        duration2,
        logoutRequest,
        logoutStateLogoutsAt(logoutState.logouts, logoutRequest.logout),
      );
    }
    case "answer_logout": {
      const logoutAnswer = logoutCommand.value;
      return answerTo(
        logoutStateLogoutsAt(logoutState.logouts, logoutAnswer.logout),
        state.clock,
        logoutState.login,
        logoutAnswer,
      );
    }
    default:
      return unexpected(logoutCommand, "LogoutCommand");
  }
};

export const closeTarget = (
  logoutState: LogoutState,
  closing: Closing,
): LogoutState => {
  return { login: closeSession(logoutState.login, closing), logouts: logoutState.logouts };
};

export const storeLogout = (
  logoutState: LogoutState,
  logoutChange: LogoutChange,
): LogoutState => {
  switch (logoutChange.kind) {
    case "logout_unchanged":
      return logoutState;
    case "logout_stored": {
      const storedLogout = logoutChange.value;
      return {
        login: logoutState.login,
        logouts: put(
          logoutState.logouts,
          storedLogout.logout,
          { kind: "logout_of", value: storedLogout.record },
        ),
      };
    }
    default:
      return unexpected(logoutChange, "LogoutChange");
  }
};

export const applyLogout = (
  logoutState: LogoutState,
  logoutVerdict: LogoutVerdict,
): LogoutState => {
  switch (logoutVerdict.change.kind) {
    case "logout_unchanged":
      return closeTarget(logoutState, logoutVerdict.closing);
    case "logout_stored": {
      const storedLogout = logoutVerdict.change.value;
      return {
        login: closeSession(logoutState.login, logoutVerdict.closing),
        logouts: put(
          logoutState.logouts,
          storedLogout.logout,
          { kind: "logout_of", value: storedLogout.record },
        ),
      };
    }
    default:
      return unexpected(logoutVerdict.change, "LogoutChange");
  }
};

export const providerClaims: PublishedClaims = {
  issuerClaim: "claim_iss",
  subjectClaim: "claim_sub",
  audienceClaim: "claim_aud",
  expiryClaim: "claim_exp",
  issueTimeClaim: "claim_iat",
  authenticationTimeClaim: "claim_auth_time",
  nonceClaim: "claim_nonce",
  sessionClaim: "claim_sid",
};

export const documentOf = (
  publishedMethods: PublishedMethods,
): MetadataDocument => {
  return {
    authenticationMethods: publishedMethods,
    offeredScope: "openid_scope",
    offeredResponseType: "code_response_type",
    offeredResponseMode: "query_response_mode",
    offeredGrantType: "authorization_code_grant_type",
    requestUriParameter: "parameter_unsupported",
    requestParameter: "parameter_unsupported",
    claimsParameter: "parameter_unsupported",
    offeredSubjectType: "public_subject_type",
    offeredSignature: "rs256_signature",
    offeredChallenge: "s256_challenge_method",
    listedClaims: {
      issuerClaim: "claim_iss",
      subjectClaim: "claim_sub",
      audienceClaim: "claim_aud",
      expiryClaim: "claim_exp",
      issueTimeClaim: "claim_iat",
      authenticationTimeClaim: "claim_auth_time",
      nonceClaim: "claim_nonce",
      sessionClaim: "claim_sid",
    },
  };
};

export const metadataOf = (
  basicSupport: BasicSupport,
  publicClientSupport: PublicClientSupport,
): MetadataReply => {
  switch (basicSupport) {
    case "basic_accepted":
      switch (publicClientSupport) {
        case "public_clients_accepted":
          return { kind: "metadata_published", value: documentOf("basic_and_none_methods") };
        case "public_clients_refused":
          return { kind: "metadata_published", value: documentOf("basic_method_only") };
        default:
          return unexpected(publicClientSupport, "PublicClientSupport");
      }
    case "basic_refused":
      switch (publicClientSupport) {
        case "public_clients_accepted":
          return { kind: "metadata_published", value: documentOf("none_method_only") };
        case "public_clients_refused":
          return { kind: "metadata_rejected" };
        default:
          return unexpected(publicClientSupport, "PublicClientSupport");
      }
    default:
      return unexpected(basicSupport, "BasicSupport");
  }
};

export const checkHttp = (
  applicationType: ApplicationType,
  uriHost: UriHost,
): UriCheck => {
  switch (applicationType) {
    case "web_application":
      return "http_refused";
    case "native_application":
      switch (uriHost) {
        case "loopback_address":
          return "uri_accepted";
        case "localhost_name":
          return "localhost_discouraged";
        case "other_host":
          return "http_refused";
        default:
          return unexpected(uriHost, "UriHost");
      }
    default:
      return unexpected(applicationType, "ApplicationType");
  }
};

export const checkHost = (
  uriHost: UriHost,
): UriCheck => {
  switch (uriHost) {
    case "loopback_address":
      return "uri_accepted";
    case "localhost_name":
      return "localhost_discouraged";
    case "other_host":
      return "uri_accepted";
    default:
      return unexpected(uriHost, "UriHost");
  }
};

export const checkScheme = (
  applicationType: ApplicationType,
  uriScheme: UriScheme,
  uriHost: UriHost,
): UriCheck => {
  switch (uriScheme) {
    case "https_scheme":
      return checkHost(uriHost);
    case "http_scheme":
      return checkHttp(applicationType, uriHost);
    case "scheme_with_period":
      switch (applicationType) {
        case "web_application":
          return "private_scheme_discouraged";
        case "native_application":
          return "uri_accepted";
        default:
          return unexpected(applicationType, "ApplicationType");
      }
    case "scheme_without_period":
      return "scheme_refused";
    default:
      return unexpected(uriScheme, "UriScheme");
  }
};

export const checkParts = (
  applicationType: ApplicationType,
  uriParts: UriParts,
): UriCheck => {
  switch (uriParts.fragment) {
    case "with_fragment":
      return "fragment_refused";
    case "without_fragment":
      switch (uriParts.wildcard) {
        case "with_wildcard":
          return "wildcard_refused";
        case "without_wildcard":
          return checkScheme(applicationType, uriParts.scheme, uriParts.host);
        default:
          return unexpected(uriParts.wildcard, "WildcardPresence");
      }
    default:
      return unexpected(uriParts.fragment, "FragmentPresence");
  }
};

export const checkUri = (
  applicationType: ApplicationType,
  declaredUri: DeclaredUri,
): UriCheck => {
  switch (declaredUri.kind) {
    case "relative_uri":
      return "uri_not_absolute";
    case "absolute_uri": {
      const uriParts = declaredUri.value;
      return checkParts(applicationType, uriParts);
    }
    default:
      return unexpected(declaredUri, "DeclaredUri");
  }
};

export const checkPostLogoutScheme = (
  applicationType: ApplicationType,
  uriScheme: UriScheme,
  uriHost: UriHost,
): UriCheck => {
  switch (uriScheme) {
    case "https_scheme":
      return checkHost(uriHost);
    case "http_scheme":
      return "http_refused";
    case "scheme_with_period":
      switch (applicationType) {
        case "web_application":
          return "private_scheme_discouraged";
        case "native_application":
          return "uri_accepted";
        default:
          return unexpected(applicationType, "ApplicationType");
      }
    case "scheme_without_period":
      return "scheme_refused";
    default:
      return unexpected(uriScheme, "UriScheme");
  }
};

export const checkPostLogoutParts = (
  applicationType: ApplicationType,
  uriParts: UriParts,
): UriCheck => {
  switch (uriParts.fragment) {
    case "with_fragment":
      return "fragment_refused";
    case "without_fragment":
      switch (uriParts.wildcard) {
        case "with_wildcard":
          return "wildcard_refused";
        case "without_wildcard":
          return checkPostLogoutScheme(applicationType, uriParts.scheme, uriParts.host);
        default:
          return unexpected(uriParts.wildcard, "WildcardPresence");
      }
    default:
      return unexpected(uriParts.fragment, "FragmentPresence");
  }
};

export const checkPostLogoutUri = (
  applicationType: ApplicationType,
  declaredUri: DeclaredUri,
): UriCheck => {
  switch (declaredUri.kind) {
    case "relative_uri":
      return "uri_not_absolute";
    case "absolute_uri": {
      const uriParts = declaredUri.value;
      return checkPostLogoutParts(applicationType, uriParts);
    }
    default:
      return unexpected(declaredUri, "DeclaredUri");
  }
};

export const checkPkce = (
  oauthVersion: OauthVersion,
  clientKind: ClientKind,
  pkcePolicy: PkcePolicy,
): PkceCheck => {
  switch (pkcePolicy) {
    case "pkce_required":
      return "pkce_accepted";
    case "pkce_optional":
      switch (oauthVersion) {
        case "oauth_2_0":
          switch (clientKind) {
            case "confidential":
              return "omission_discouraged";
            case "public":
              return "omission_refused";
            default:
              return unexpected(clientKind, "ClientKind");
          }
        case "oauth_2_1":
          return "omission_refused";
        default:
          return unexpected(oauthVersion, "OauthVersion");
      }
    default:
      return unexpected(pkcePolicy, "PkcePolicy");
  }
};

export const checkCredentialsHolder = (
  applicationType: ApplicationType,
): MethodCheck => {
  switch (applicationType) {
    case "web_application":
      return "method_accepted";
    case "native_application":
      return "native_credentials_discouraged";
    default:
      return unexpected(applicationType, "ApplicationType");
  }
};

export const checkMethod = (
  clientKind: ClientKind,
  applicationType: ApplicationType,
  authenticationMethod: AuthenticationMethod,
): MethodCheck => {
  switch (authenticationMethod) {
    case "client_secret":
      switch (clientKind) {
        case "confidential":
          return checkCredentialsHolder(applicationType);
        case "public":
          return "secret_of_public_client";
        default:
          return unexpected(clientKind, "ClientKind");
      }
    case "client_key":
      switch (clientKind) {
        case "confidential":
          return checkCredentialsHolder(applicationType);
        case "public":
          return "key_of_public_client";
        default:
          return unexpected(clientKind, "ClientKind");
      }
    case "no_client_authentication":
      switch (clientKind) {
        case "confidential":
          return "method_missing";
        case "public":
          return "method_accepted";
        default:
          return unexpected(clientKind, "ClientKind");
      }
    default:
      return unexpected(authenticationMethod, "AuthenticationMethod");
  }
};

export const uriSeverity = (
  uriCheck: UriCheck,
): Severity => {
  switch (uriCheck) {
    case "uri_accepted":
      return "nothing_found";
    case "localhost_discouraged":
      return "warned";
    case "private_scheme_discouraged":
      return "warned";
    case "uri_not_absolute":
      return "refused";
    case "fragment_refused":
      return "refused";
    case "wildcard_refused":
      return "refused";
    case "http_refused":
      return "refused";
    case "scheme_refused":
      return "refused";
    default:
      return unexpected(uriCheck, "UriCheck");
  }
};

export const pkceSeverity = (
  pkceCheck: PkceCheck,
): Severity => {
  switch (pkceCheck) {
    case "pkce_accepted":
      return "nothing_found";
    case "omission_discouraged":
      return "warned";
    case "omission_refused":
      return "refused";
    default:
      return unexpected(pkceCheck, "PkceCheck");
  }
};

export const methodSeverity = (
  methodCheck: MethodCheck,
): Severity => {
  switch (methodCheck) {
    case "method_accepted":
      return "nothing_found";
    case "native_credentials_discouraged":
      return "warned";
    case "secret_of_public_client":
      return "refused";
    case "key_of_public_client":
      return "refused";
    case "method_missing":
      return "refused";
    default:
      return unexpected(methodCheck, "MethodCheck");
  }
};

export const countSeverity = (
  redirectCount: RedirectCount,
): Severity => {
  switch (redirectCount) {
    case "no_redirect_uris":
      return "refused";
    case "some_redirect_uris":
      return "nothing_found";
    default:
      return unexpected(redirectCount, "RedirectCount");
  }
};

export const worse = (
  severity1: Severity,
  severity2: Severity,
): Severity => {
  switch (severity1) {
    case "nothing_found":
      return severity2;
    case "warned":
      switch (severity2) {
        case "nothing_found":
          return "warned";
        case "warned":
          return "warned";
        case "refused":
          return "refused";
        default:
          return unexpected(severity2, "Severity");
      }
    case "refused":
      return "refused";
    default:
      return unexpected(severity1, "Severity");
  }
};

export const judgeClient = (
  clientDeclaration: ClientDeclaration,
): Severity => {
  return worse(
    pkceSeverity(
      checkPkce(clientDeclaration.version, clientDeclaration.kind, clientDeclaration.pkce),
    ),
    worse(
      methodSeverity(
        checkMethod(clientDeclaration.kind, clientDeclaration.application, clientDeclaration.method),
      ),
      countSeverity(clientDeclaration.redirects),
    ),
  );
};

export const judgeUri = (
  severity: Severity,
  applicationType: ApplicationType,
  declaredUri: DeclaredUri,
): Severity => {
  return worse(severity, uriSeverity(checkUri(applicationType, declaredUri)));
};

export const judgePostLogoutUri = (
  severity: Severity,
  applicationType: ApplicationType,
  declaredUri: DeclaredUri,
): Severity => {
  return worse(severity, uriSeverity(checkPostLogoutUri(applicationType, declaredUri)));
};

export const checkPort = (
  applicationType: ApplicationType,
  uriScheme: UriScheme,
  uriHost: UriHost,
): RequestCheck => {
  switch (applicationType) {
    case "web_application":
      return "redirect_refused";
    case "native_application":
      switch (uriScheme) {
        case "https_scheme":
          return "redirect_refused";
        case "http_scheme":
          switch (uriHost) {
            case "loopback_address":
              return "may_redirect";
            case "localhost_name":
              return "may_redirect";
            case "other_host":
              return "redirect_refused";
            default:
              return unexpected(uriHost, "UriHost");
          }
        case "scheme_with_period":
          return "redirect_refused";
        case "scheme_without_period":
          return "redirect_refused";
        default:
          return unexpected(uriScheme, "UriScheme");
      }
    default:
      return unexpected(applicationType, "ApplicationType");
  }
};

export const checkComparison = (
  applicationType: ApplicationType,
  uriComparison: UriComparison,
): RequestCheck => {
  switch (uriComparison.difference) {
    case "same_uri":
      return "may_redirect";
    case "only_port_differs":
      return checkPort(applicationType, uriComparison.scheme, uriComparison.host);
    case "uri_differs":
      return "redirect_refused";
    default:
      return unexpected(uriComparison.difference, "UriDifference");
  }
};

export const checkRequestedRedirect = (
  applicationType: ApplicationType,
  requestedRedirect: RequestedRedirect,
): RequestCheck => {
  switch (requestedRedirect.kind) {
    case "redirect_uri_absent":
      return "redirect_refused";
    case "redirect_uri_repeated":
      return "redirect_refused";
    case "redirect_uri_sent": {
      const uriComparison = requestedRedirect.value;
      return checkComparison(applicationType, uriComparison);
    }
    default:
      return unexpected(requestedRedirect, "RequestedRedirect");
  }
};

export const checkRequest = (
  authorizationRequest: AuthorizationRequest,
): RequestCheck => {
  switch (authorizationRequest.client.kind) {
    case "no_client_id":
      return "client_refused";
    case "repeated_client_id":
      return "client_refused";
    case "unknown_client_id":
      return "client_refused";
    case "known_client_id": {
      const applicationType = authorizationRequest.client.value;
      return checkRequestedRedirect(applicationType, authorizationRequest.redirect);
    }
    default:
      return unexpected(authorizationRequest.client, "RequestedClient");
  }
};

export const userinfoOf = (
  bearer: Bearer,
): UserinfoReply => {
  switch (bearer.kind) {
    case "bearer_refused":
      return { kind: "userinfo_refused" };
    case "bearer_user": {
      const user = bearer.value;
      return { kind: "userinfo_claims", value: user };
    }
    default:
      return unexpected(bearer, "Bearer");
  }
};

export const answerUserinfo = (
  state: State,
  accessState: AccessState,
  loginState: LoginState,
  token: TokenId,
): UserinfoReply => {
  return userinfoOf(judgeBearer(state, accessState, loginState, token));
};
