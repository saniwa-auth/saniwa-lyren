import {
  matchClient,
  stateCodesAt,
  stateTokensAt,
  timelinessAt,
  type AuthorizationCode,
  type ClientId,
  type State,
  type Time,
  type TokenId,
} from "../generated/typescript/exchange.ts";

export const mixUps = (
  code: AuthorizationCode,
  client: ClientId,
  token: TokenId,
  time: Time,
  state: State,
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
};
