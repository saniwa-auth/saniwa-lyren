// Generated from spec/ by codegen/main.ts. Do not edit.

declare const brand: unique symbol;

export type AuthorizationCode = string & { readonly [brand]: "AuthorizationCode" };

export type ClientId = string & { readonly [brand]: "ClientId" };

export type TokenId = string & { readonly [brand]: "TokenId" };

export type Time = number & { readonly [brand]: "Time" };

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

const isTime = (value: number): value is Time =>
  Number.isSafeInteger(value) && value >= 0;

export const time = (value: number): Parsed<Time> =>
  isTime(value) ? { kind: "ok", value } : { kind: "rejected" };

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

const unexpected = (_value: never, type: string): never => {
  throw new TypeError(`unexpected ${type}`);
};

const requireTime = (value: number): Time => {
  if (!isTime(value)) throw new RangeError("not a time");
  return value;
};

const nextTime = (previous: Time): Time => requireTime(previous + 1);

export const stateCodesAt = (
  table: ReadonlyMap<AuthorizationCode, CodeState>,
  key: AuthorizationCode,
): CodeState => table.get(key) ?? { kind: "absent" };

export const stateTokensAt = (
  table: ReadonlyMap<TokenId, TokenSlot>,
  key: TokenId,
): TokenSlot => table.get(key) ?? { kind: "no_token" };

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
