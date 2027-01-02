import { err, ok, type Result } from "../../result.ts";
import { browserOf, CookieId, CookieSecret, loginOf, SecretDigest, sessionOf, userOf } from "./brand.ts";
import { Login } from "./login.ts";
import {
  decideLogin,
  fieldsOf,
  issueOf,
  LoginSnapshot,
  places,
  proofOf,
  spentCookieOf,
  writesOf,
  type CookieFields,
  type Issue,
  type LoginFailure,
  type LoginWrite,
} from "./login-rule.ts";
import type { BrowserId, LoginId, LoginReply, PasswordResult, SessionId, Time, UserId } from "./rules.ts";
import { PresentedCookie, SessionCookie } from "./session-cookie.ts";
import { Session } from "./session.ts";

export type SignInFacts = Readonly<{ user: UserId | null; cookie: PresentedCookie | null; browser: CookieId }>;

type Stored = Readonly<Record<"user" | "cookie" | "browser", unknown>>;

export const SignInFacts = {
  parse: (value: unknown): Result<SignInFacts, "unreadable_facts"> => {
    if (typeof value !== "object" || value === null) return err("unreadable_facts");
    const fields = value as Stored;
    const user = fields.user === null ? null : userOf(fields.user);
    const cookie = fields.cookie === null ? null : PresentedCookie.parse(fields.cookie);
    const browser = CookieId(fields.browser);
    if (user === undefined || cookie === undefined || browser === undefined) return err("unreadable_facts");
    return ok({ user, cookie, browser });
  },
} as const;

export type SignInKeys = Readonly<{
  login: LoginId;
  browser: BrowserId;
  candidate: SessionId;
  session: SessionId;
  presented: SecretDigest;
  spare: SessionId;
  spareValue: CookieId;
  offered: SecretDigest;
  offeredValue: CookieSecret;
}>;

type Drawn = Readonly<Record<"value" | "digest", unknown>>;

export const SignInKeys = {
  parse: (digests: readonly unknown[], fresh: readonly Drawn[]): Result<SignInKeys, "malformed_request"> => {
    const { digest: at, fresh: drawn } = places.signIn;
    const login = loginOf(digests[at.login]);
    const browser = browserOf(digests[at.browser]);
    const candidate = sessionOf(digests[at.candidate]);
    const session = sessionOf(digests[at.session]);
    const presented = SecretDigest(digests[at.presented]);
    const spare = sessionOf(fresh[drawn.spare]?.digest);
    const spareValue = CookieId(fresh[drawn.spare]?.value);
    const offered = SecretDigest(fresh[drawn.offered]?.digest);
    const offeredValue = CookieSecret(fresh[drawn.offered]?.value);
    if (login === undefined || browser === undefined || candidate === undefined || session === undefined) {
      return err("malformed_request");
    }
    if (presented === undefined || spare === undefined || spareValue === undefined) return err("malformed_request");
    if (offered === undefined || offeredValue === undefined) return err("malformed_request");
    return ok({ login, browser, candidate, session, presented, spare, spareValue, offered, offeredValue });
  },
} as const;

type SignInReply = Extract<LoginReply, "consent_page" | "login_required" | "wrong_password" | "stale_login">;

type SignInRuled = Readonly<{
  reply: SignInReply;
  cookie: CookieFields | null;
  login_cookie: CookieFields | null;
  subject: UserId | null;
}>;

export type SignedIn = Readonly<{ ruled: SignInRuled; writes: readonly LoginWrite[]; issue: Issue | null }>;

type SignInRows = Readonly<{
  login: unknown;
  session: unknown;
  candidate: unknown;
  spare: unknown;
  opened: unknown;
}>;

const answerable = (reply: LoginReply): Result<SignInReply, "number_in_use" | "unexpected_reply"> => {
  switch (reply) {
    case "consent_page":
    case "login_required":
    case "wrong_password":
    case "stale_login":
      return ok(reply);
    case "number_in_use":
      return err(reply);
    case "sign_in_page":
    case "code_allowed":
    case "consent_needed":
    case "access_denied":
    case "signed_out":
    case "not_signed_in":
      return err("unexpected_reply");
    default:
      return reply satisfies never;
  }
};

// The value that a cookie names the session with, which no row holds.
const valueOf = (id: SessionId, facts: SignInFacts, keys: SignInKeys): CookieId | null => {
  if (facts.cookie !== null && id === keys.session) return facts.cookie.id;
  if (id === keys.candidate) return facts.browser;
  return id === keys.spare ? keys.spareValue : null;
};

export const signIn = (
  facts: SignInFacts,
  keys: SignInKeys,
  rows: SignInRows,
  now: Time,
): Result<SignedIn, LoginFailure> => {
  const held = Login.readable(rows.login);
  const opened = Login.openedBy(held);
  const named: readonly (readonly [SessionId, unknown])[] = [
    ...(opened === null ? [] : [[opened, rows.opened] as const]),
    [keys.spare, rows.spare],
    [keys.candidate, rows.candidate],
    [keys.session, rows.session],
  ];
  const sessions = new Map(named.map(([id, row]) => [id, Session.restore(id, row)]));
  const snapshot: LoginSnapshot = { sessions, logins: new Map([[keys.login, held]]), codes: new Map() };
  const password: PasswordResult =
    facts.user === null ? { kind: "password_wrong" } : { kind: "password_of", value: facts.user };
  const decided = decideLogin(
    {
      kind: "sign_in",
      value: {
        login: keys.login,
        browser: keys.browser,
        password,
        session: keys.session,
        proof: proofOf(sessions.get(keys.session) ?? null, facts.cookie, keys.presented),
        candidate: keys.candidate,
        spare: keys.spare,
      },
    },
    snapshot,
    now,
  );
  const reply = answerable(decided.reply);
  if (reply.kind === "err") return reply;
  const record = decided.effect.login.kind === "login_stored" ? decided.effect.login.value.record : null;
  const answering = record?.opened.kind === "opened_as" ? record.opened.value : null;
  const writes = writesOf(decided, snapshot, { screen: held, secret: keys.offered, rekeyed: answering }, now);
  if (writes.kind === "err") return writes;
  const issue = issueOf(decided.effect, held);
  if (issue.kind === "err") return issue;
  let cookie: CookieFields | null = null;
  if (answering !== null) {
    const after = decided.next.sessions.get(answering);
    const value = valueOf(answering, facts, keys);
    if (after?.kind !== "session_running" || value === null) return err("unexpected_reply");
    cookie = fieldsOf(SessionCookie.issued(value, keys.offeredValue, after.value, now));
  }
  const ruled: SignInRuled = {
    reply: reply.value,
    cookie,
    login_cookie: spentCookieOf(decided.effect),
    subject: record?.progress.kind === "awaiting_consent" ? record.progress.value.user : null,
  };
  return ok({ ruled, writes: writes.value, issue: issue.value });
};

type GateRows = Readonly<{ login: unknown; sessions: ReadonlyMap<SessionId, unknown> }>;

export const gateSignIn = (
  rows: GateRows,
  browser: BrowserId,
  now: Time,
): Result<"accepting" | "closed", "row_not_read"> => {
  const held = Login.readable(rows.login);
  if (held === null) return ok("closed");
  const sessions = new Map([...rows.sessions].map(([id, row]) => [id, Session.restore(id, row)] as const));
  const standing = LoginSnapshot.standing(held, sessions);
  return standing.kind === "err" ? standing : ok(Login.gate(held, standing.value, browser, now));
};
