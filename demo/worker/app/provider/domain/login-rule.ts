import type { Language } from "../../language.ts";
import { err, ok, type Result } from "../../result.ts";
import type { SecretDigest } from "./brand.ts";
import { Code } from "./code.ts";
import { IssueRequest } from "./issuance.ts";
import { Login, type Asked, type LoginRow, type LoginRowWrite } from "./login.ts";
import {
  applyLogin,
  initial,
  initialLogin,
  loginRule,
  put,
  type AuthorizationCode,
  type LoginCommand,
  type LoginEffect,
  type LoginId,
  type LoginReply,
  type LoginState,
  type SessionId,
  type Time,
} from "./rules.ts";
import { Session, sessionLimits, type RowWrite } from "./session.ts";

// Every row that the command and its effect can name, with null where there is none.
export type LoginSnapshot = Readonly<{
  sessions: ReadonlyMap<SessionId, Session | null>;
  logins: ReadonlyMap<LoginId, LoginRow | null>;
  codes: ReadonlyMap<AuthorizationCode, Code | null>;
}>;

export type Decided = Readonly<{ reply: LoginReply; effect: LoginEffect; before: LoginState; next: LoginState }>;

export type Materials = Readonly<{ asked: Asked; language: Language; secret: SecretDigest }>;

export type LoginWrite = LoginRowWrite | RowWrite;

export type Issue = Readonly<{ key: AuthorizationCode; request: IssueRequest }>;

export type WriteFailure = "expiry_out_of_range" | "row_not_read";

const stateOf = ({ sessions, logins, codes }: LoginSnapshot): LoginState => ({
  sessions: [...sessions].reduce(
    (table, [id, session]) => put(table, id, Session.slot(session)),
    initialLogin.sessions,
  ),
  logins: [...logins].reduce((table, [id, held]) => put(table, id, Login.slot(held)), initialLogin.logins),
  bindings: [...codes].reduce((table, [key, code]) => put(table, key, Code.binding(code)), initialLogin.bindings),
});

export const decideLogin = (command: LoginCommand, snapshot: LoginSnapshot, now: Time): Decided => {
  const before = stateOf(snapshot);
  const { reply, effect } = loginRule(Code.stateAt(null, initial.tokens, now), before, sessionLimits, command);
  return { reply, effect, before, next: applyLogin(before, effect) };
};

// The closed sessions come first, so that a full table can drop them to make room.
const touched = ({ first, second, session }: LoginEffect): readonly SessionId[] => {
  const closed = [first, second].flatMap((closing) => (closing.kind === "closes_session" ? [closing.value] : []));
  const stored = session.kind === "session_stored" ? [session.value.session] : [];
  return [...new Set([...closed, ...stored])];
};

const sessionWrite = (
  id: SessionId,
  decided: Decided,
  snapshot: LoginSnapshot,
  materials: Materials,
  now: Time,
): Result<RowWrite | null, WriteFailure> => {
  const read = snapshot.sessions.get(id);
  if (read === undefined) return err("row_not_read");
  const after = decided.next.sessions.get(id) ?? { kind: "no_session" };
  switch (after.kind) {
    case "no_session":
      return ok(null);
    case "session_running":
      return ok(Session.row(Session.running(id, after.value, Session.secretOf(read) ?? materials.secret)));
    case "session_finished": {
      if (read?.kind !== "running") return ok(null);
      const ended = Session.ended(read, now);
      return ended.kind === "ok" ? ok(Session.row(ended.value)) : ended;
    }
    default:
      return after satisfies never;
  }
};

export const writesOf = (
  decided: Decided,
  snapshot: LoginSnapshot,
  materials: Materials,
  now: Time,
): Result<readonly LoginWrite[], WriteFailure> => {
  const { login } = decided.effect;
  const logins: readonly LoginWrite[] =
    login.kind === "login_stored"
      ? [Login.row(login.value.login, Login.held(login.value.record, materials.asked, materials.language))]
      : [];
  return touched(decided.effect).reduce<Result<readonly LoginWrite[], WriteFailure>>((writes, id) => {
    if (writes.kind === "err") return writes;
    const write = sessionWrite(id, decided, snapshot, materials, now);
    if (write.kind === "err") return write;
    return write.value === null ? writes : ok([...writes.value, write.value]);
  }, ok(logins));
};

export const issueOf = ({ binding }: LoginEffect, asked: Asked): Result<Issue | null, "malformed_request"> => {
  if (binding.kind === "code_unbound") return ok(null);
  const request = IssueRequest.of(binding.value.record, asked);
  return request.kind === "ok" ? ok({ key: binding.value.code, request: request.value }) : request;
};
