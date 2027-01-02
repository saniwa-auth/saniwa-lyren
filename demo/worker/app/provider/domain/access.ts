import { Code } from "./code.ts";
import {
  initial,
  initialAccess,
  initialLogin,
  judgeBearer,
  put,
  type AccessState,
  type LoginState,
  type State,
  type Time,
  type TokenId,
  type UserId,
} from "./rules.ts";
import { Session } from "./session.ts";
import { Token, type Recorded } from "./token.ts";

export type AccessRows = Readonly<{ token: unknown; session: unknown; code: unknown }>;

const stateOf = (key: TokenId, token: Recorded, now: Time): State => ({
  clock: now,
  codes: initial.codes,
  tokens: Token.held(initial.tokens, key, token, token.code, token.client),
});

const accessOf = (key: TokenId, { session, expiresAt }: Recorded): AccessState => ({
  terms: put(initialAccess.terms, key, { kind: "terms_of", value: { token: key, session, expiresAt } }),
  sessions: initialAccess.sessions,
});

const loginStateOf = (token: Recorded, rows: AccessRows): LoginState => {
  const code = Code.restore(token.code, rows.code);
  const session = Session.restore(token.session, rows.session);
  return {
    sessions: put(initialLogin.sessions, token.session, Session.slot(session)),
    logins: initialLogin.logins,
    bindings: put(initialLogin.bindings, token.code, Code.binding(code.kind === "ok" ? code.value : null)),
  };
};

export const bearerOf = (key: TokenId, rows: AccessRows, now: Time): UserId | null => {
  const token = Token.recorded(rows.token);
  if (token === null) return null;
  const bearer = judgeBearer(stateOf(key, token, now), accessOf(key, token), loginStateOf(token, rows), key);
  return bearer.kind === "bearer_user" ? bearer.value : null;
};
