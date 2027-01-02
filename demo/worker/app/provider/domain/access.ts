import { Code } from "./code.ts";
import { LoginSnapshot } from "./login-rule.ts";
import { answerUserinfo, initial, type Time, type TokenId, type UserId } from "./rules.ts";
import { Session } from "./session.ts";
import { Token, type Recorded } from "./token.ts";

type AccessRows = Readonly<{ token: unknown; session: unknown; code: unknown }>;

const snapshotOf = (token: Recorded, rows: AccessRows): LoginSnapshot => {
  const code = Code.restore(token.code, rows.code);
  return {
    sessions: new Map([[token.session, Session.restore(token.session, rows.session)]]),
    logins: new Map(),
    codes: new Map([[token.code, code.kind === "ok" ? code.value : null]]),
  };
};

export const bearerOf = (key: TokenId, rows: AccessRows, now: Time): UserId | null => {
  const token = Token.recorded(rows.token);
  if (token === null) return null;
  const tokens = Token.held(initial.tokens, key, token, token.code, token.client);
  const reply = answerUserinfo(
    Code.stateAt(null, tokens, now),
    Token.terms(key, token),
    LoginSnapshot.state(snapshotOf(token, rows)),
    key,
  );
  return reply.kind === "userinfo_claims" ? reply.value : null;
};
