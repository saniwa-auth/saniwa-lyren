import type { Language } from "../../language.ts";
import { err, ok, type Result } from "../../result.ts";
import type { CookieSecret, CookieValue, Seconds, SecretDigest } from "./brand.ts";
import { Code } from "./code.ts";
import { IssueRequest } from "./issuance.ts";
import { Login, type Asked, type BrowserCookie, type LoginRow, type LoginRowWrite } from "./login.ts";
import {
  applyLogin,
  initial,
  initialLogin,
  loginRule,
  put,
  standingOf,
  type AuthorizationCode,
  type FlowStanding,
  type LoginCommand,
  type LoginEffect,
  type LoginId,
  type LoginReply,
  type LoginState,
  type SessionId,
  type SessionProof,
  type Time,
} from "./rules.ts";
import { SessionCookie, type PresentedCookie } from "./session-cookie.ts";
import { Session, sessionLimits, type RowWrite } from "./session.ts";

// Every row that the command and its effect can name, with null where there is none.
export type LoginSnapshot = Readonly<{
  sessions: ReadonlyMap<SessionId, Session | null>;
  logins: ReadonlyMap<LoginId, LoginRow | null>;
  codes: ReadonlyMap<AuthorizationCode, Code | null>;
}>;

type Decided = Readonly<{ reply: LoginReply; effect: LoginEffect; before: LoginState; next: LoginState }>;

type Screen = Readonly<{ asked: Asked; language: Language }>;

type Materials = Readonly<{ screen: Screen | null; secret: SecretDigest; rekeyed: SessionId | null }>;

// Where plan in main.lyr and signin.lyr puts each digest, and which random value of the host each key takes.
export const places = {
  authorize: { digest: { session: 0, presented: 1 }, fresh: { login: 0, code: 0, browser: 1, offered: 2 } },
  consent: { digest: { login: 0, browser: 1, session: 2, presented: 3 }, fresh: { code: 0, offered: 2 } },
  signIn: { digest: { login: 0, browser: 1, candidate: 1, session: 4, presented: 5 }, fresh: { spare: 0, offered: 1 } },
} as const;

export type LoginWrite = LoginRowWrite | RowWrite;

export type Issue = Readonly<{ key: AuthorizationCode; request: IssueRequest }>;

type WriteFailure = "expiry_out_of_range" | "row_not_read";

export type LoginFailure =
  | WriteFailure
  | "unreadable_row"
  | "number_in_use"
  | "unexpected_reply"
  | "malformed_request";

export type CookieFields = Readonly<{ value: CookieValue; max_age: Seconds }>;

type CookieSession = Readonly<{
  id: SessionId;
  held: Session | null;
  presented: PresentedCookie | null;
  offered: CookieSecret;
}>;

export const LoginSnapshot = {
  state: ({ sessions, logins, codes }: LoginSnapshot): LoginState => ({
    sessions: [...sessions].reduce(
      (table, [id, session]) => put(table, id, Session.slot(session)),
      initialLogin.sessions,
    ),
    logins: [...logins].reduce((table, [id, held]) => put(table, id, Login.slot(held)), initialLogin.logins),
    bindings: [...codes].reduce((table, [key, code]) => put(table, key, Code.binding(code)), initialLogin.bindings),
  }),
  unread: ({ sessions, logins }: LoginSnapshot): readonly SessionId[] =>
    [...logins.values()].flatMap((held) => {
      const opened = Login.openedBy(held);
      return opened === null || sessions.has(opened) ? [] : [opened];
    }),
  standing: (held: LoginRow, sessions: LoginSnapshot["sessions"]): Result<FlowStanding, "row_not_read"> => {
    const opened = Login.openedBy(held);
    if (opened !== null && !sessions.has(opened)) return err("row_not_read");
    return ok(standingOf(held.record.opened, LoginSnapshot.state({ sessions, logins: new Map(), codes: new Map() })));
  },
} as const;

export const decideLogin = (command: LoginCommand, snapshot: LoginSnapshot, now: Time): Decided => {
  const before = LoginSnapshot.state(snapshot);
  const { reply, effect } = loginRule(Code.stateAt(null, initial.tokens, now), before, sessionLimits, command);
  return { reply, effect, before, next: applyLogin(before, effect) };
};

// The closed sessions come first, so that a full table can drop them to make room.
const touched = ({ first, second, session }: LoginEffect, rekeyed: SessionId | null): readonly SessionId[] => {
  const closed = [first, second].flatMap((closing) => (closing.kind === "closes_session" ? [closing.value] : []));
  const stored = session.kind === "session_stored" ? [session.value.session] : [];
  return [...new Set([...closed, ...stored, ...(rekeyed === null ? [] : [rekeyed])])];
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
  const after = decided.next.sessions.get(id) ?? Session.slot(null);
  switch (after.kind) {
    case "no_session":
      return ok(null);
    case "session_running": {
      const running = Session.running(id, after.value, Session.secretOf(read) ?? materials.secret);
      return ok(Session.row(id === materials.rekeyed ? Session.resecured(running, materials.secret) : running));
    }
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
  if (LoginSnapshot.unread(snapshot).length > 0) return err("row_not_read");
  const { login } = decided.effect;
  const { screen } = materials;
  if (login.kind === "login_stored" && screen === null) return err("row_not_read");
  const logins: readonly LoginWrite[] =
    login.kind === "login_stored" && screen !== null
      ? [Login.row(login.value.login, Login.held(login.value.record, screen.asked, screen.language))]
      : [];
  return touched(decided.effect, materials.rekeyed).reduce<Result<readonly LoginWrite[], WriteFailure>>((writes, id) => {
    if (writes.kind === "err") return writes;
    const write = sessionWrite(id, decided, snapshot, materials, now);
    if (write.kind === "err") return write;
    return write.value === null ? writes : ok([...writes.value, write.value]);
  }, ok(logins));
};

export const issueOf = (
  { binding }: LoginEffect,
  screen: Screen | null,
): Result<Issue | null, "row_not_read" | "malformed_request"> => {
  if (binding.kind === "code_unbound") return ok(null);
  if (screen === null) return err("row_not_read");
  const request = IssueRequest.of(binding.value.record, screen.asked);
  return request.kind === "ok" ? ok({ key: binding.value.code, request: request.value }) : request;
};

export const proofOf = (
  session: Session | null,
  presented: PresentedCookie | null,
  digest: SecretDigest,
): SessionProof =>
  presented === null ? "session_unproven" : Session.proof(session, presented.secret === null ? null : digest);

export const fieldsOf = ({ value, maxAge }: SessionCookie | BrowserCookie): CookieFields => ({ value, max_age: maxAge });

export const spentCookieOf = ({ login }: LoginEffect): CookieFields | null =>
  login.kind === "login_stored" && login.value.record.progress.kind === "login_done" ? fieldsOf(Login.cleared()) : null;

export const sessionCookieOf = (
  { session }: LoginEffect,
  { id, held, presented, offered }: CookieSession,
  now: Time,
): Result<CookieFields | null, "unexpected_reply"> => {
  if (session.kind === "session_unchanged") return ok(null);
  if (presented === null || session.value.session !== id) return err("unexpected_reply");
  const { record } = session.value;
  const cookie =
    Session.secretOf(held) === null
      ? SessionCookie.issued(presented.id, offered, record, now)
      : SessionCookie.kept(presented, record, now);
  return ok(fieldsOf(cookie));
};
