import {
  accessStateSessionsAt,
  accessStateTermsAt,
  attemptStatePairsAt,
  attemptStateSourcesAt,
  checkLifetime,
  identityStateNoncesAt,
  loginStateLoginsAt,
  loginStateSessionsAt,
  logoutStateLogoutsAt,
  matchClient,
  matchNumber,
  roomUnder,
  sessionRecordConsentsAt,
  stateCodesAt,
  stateTokensAt,
  timelinessAt,
  type AccessState,
  type AttemptPair,
  type AttemptSource,
  type AttemptState,
  type AuthorizationCode,
  type BrowserId,
  type ClientId,
  type Count,
  type Duration,
  type IdentityState,
  type LoginId,
  type LoginState,
  type LogoutId,
  type LogoutState,
  type NonceValue,
  type Round,
  type SessionRecord,
  type SessionId,
  type State,
  type Time,
  type TokenId,
  type UserId,
} from "../generated/typescript/exchange.ts";

export const mixUps = (
  code: AuthorizationCode,
  client: ClientId,
  token: TokenId,
  session: SessionId,
  time: Time,
  duration: Duration,
  state: State,
  access: AccessState,
): void => {
  // @ts-expect-error
  matchClient(code, client);
  // @ts-expect-error
  matchClient(client, token);
  // @ts-expect-error
  stateCodesAt(state.codes, token);
  // @ts-expect-error
  stateTokensAt(state.tokens, code);
  // @ts-expect-error
  timelinessAt(time, code);
  // @ts-expect-error
  matchClient("client", client);
  // @ts-expect-error
  timelinessAt(1, time);
  // @ts-expect-error
  accessStateSessionsAt(access.sessions, token);
  // @ts-expect-error
  accessStateTermsAt(access.terms, session);
  // @ts-expect-error
  timelinessAt(time, duration);
  // @ts-expect-error
  checkLifetime(time, time, time);
};

export const numberMixUps = (
  user: UserId,
  login: LoginId,
  browser: BrowserId,
  session: SessionId,
  time: Time,
  duration: Duration,
  either: UserId | SessionId,
  record: SessionRecord,
  state: LoginState,
): void => {
  matchNumber(user, user);
  matchNumber(login, login);
  matchNumber(browser, browser);
  // @ts-expect-error
  matchNumber(user, session);
  // @ts-expect-error
  matchNumber(login, browser);
  // @ts-expect-error
  matchNumber(time, time);
  // @ts-expect-error
  matchNumber(duration, duration);
  // @ts-expect-error
  matchNumber(either, either);
  // @ts-expect-error
  sessionRecordConsentsAt(record.consents, user);
  // @ts-expect-error
  loginStateSessionsAt(state.sessions, login);
  // @ts-expect-error
  loginStateLoginsAt(state.logins, browser);
};

export const nonceMixUps = (nonce: NonceValue, state: IdentityState): void => {
  // @ts-expect-error
  identityStateNoncesAt(state.nonces, nonce);
};

export const attemptMixUps = (
  state: AttemptState,
  source: AttemptSource,
  pair: AttemptPair,
  code: AuthorizationCode,
  made: Count,
  round: Round,
  time: Time,
): void => {
  matchNumber(source, source);
  matchNumber(pair, pair);
  matchNumber(round, round);
  roomUnder(made, made);
  attemptStateSourcesAt(state.sources, source);
  attemptStatePairsAt(state.pairs, pair);
  // @ts-expect-error
  timelinessAt(made, time);
  // @ts-expect-error
  roomUnder(time, made);
  // @ts-expect-error
  roomUnder(1, made);
  // @ts-expect-error
  roomUnder(round, made);
  // @ts-expect-error
  matchNumber(made, made);
  // @ts-expect-error
  matchNumber(source, pair);
  // @ts-expect-error
  attemptStatePairsAt(state.pairs, source);
  // @ts-expect-error
  attemptStateSourcesAt(state.sources, code);
};

export const logoutMixUps = (state: LogoutState, login: LoginId, logout: LogoutId): void => {
  matchNumber(logout, logout);
  logoutStateLogoutsAt(state.logouts, logout);
  // @ts-expect-error
  logoutStateLogoutsAt(state.logouts, login);
  // @ts-expect-error
  matchNumber(logout, login);
};
