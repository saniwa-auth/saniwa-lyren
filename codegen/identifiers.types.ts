import {
  accessStateSessionsAt,
  accessStateTermsAt,
  checkLifetime,
  matchClient,
  stateCodesAt,
  stateTokensAt,
  timelinessAt,
  type AccessState,
  type AuthorizationCode,
  type ClientId,
  type Duration,
  type SessionId,
  type State,
  type Time,
  type TokenId,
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
