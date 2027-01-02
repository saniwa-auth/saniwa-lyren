// Generated from spec/ by codegen/lyren/main_typescript.lyr. Do not edit.

declare const brand: unique symbol;

export type AuthorizationCode = string & { readonly [brand]: "AuthorizationCode" };

export type ClientId = string & { readonly [brand]: "ClientId" };

export type TokenId = string & { readonly [brand]: "TokenId" };

export type SessionId = string & { readonly [brand]: "SessionId" };

export type Time = number & { readonly [brand]: "Time" };

export type Duration = number & { readonly [brand]: "Duration" };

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

const isSessionId = (value: string): value is SessionId =>
  value !== "";

export const sessionId = (value: string): Parsed<SessionId> =>
  isSessionId(value) ? { kind: "ok", value } : { kind: "rejected" };

const isTime = (value: number): value is Time =>
  Number.isSafeInteger(value) && value >= 0;

export const time = (value: number): Parsed<Time> =>
  isTime(value) ? { kind: "ok", value } : { kind: "rejected" };

const isDuration = (value: number): value is Duration =>
  Number.isSafeInteger(value) && value >= 0;

export const duration = (value: number): Parsed<Duration> =>
  isDuration(value) ? { kind: "ok", value } : { kind: "rejected" };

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
