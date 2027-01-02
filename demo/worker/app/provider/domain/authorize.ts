import { err, ok, type Result } from "../../result.ts";
import type { AuthorizeFacts } from "./authorization-request.ts";
import {
  browserOf,
  codeOf,
  CookieSecret,
  CookieValue,
  loginOf,
  SecretDigest,
  Seconds,
  sessionOf,
  type Issuer,
} from "./brand.ts";
import { Code } from "./code.ts";
import { Login, type Asked, type BrowserCookie } from "./login.ts";
import { decideLogin, issueOf, writesOf, type Decided, type Issue, type LoginWrite } from "./login-rule.ts";
import { demoClient } from "./registration.ts";
import {
  readPrompt,
  type AuthorizationCode,
  type BrowserId,
  type LoginCommand,
  type LoginId,
  type LoginReply,
  type Prompt,
  type SessionId,
  type Time,
  type UserId,
} from "./rules.ts";
import { SessionCookie, type PresentedCookie } from "./session-cookie.ts";
import { Session } from "./session.ts";

export type AuthorizeKeys = Readonly<{
  session: SessionId;
  login: LoginId;
  code: AuthorizationCode;
  browser: BrowserId;
  presented: SecretDigest;
  offered: SecretDigest;
  browserValue: CookieValue;
  offeredValue: CookieSecret;
}>;

type Drawn = Readonly<Record<"value" | "digest", unknown>>;

export const AuthorizeKeys = {
  // The places of the digests and of the random values, as main.lyr and shared.lyr name them.
  parse: (digests: readonly unknown[], fresh: readonly Drawn[]): Result<AuthorizeKeys, "malformed_request"> => {
    const session = sessionOf(digests[0]);
    const presented = SecretDigest(digests[1]);
    const login = loginOf(fresh[0]?.digest);
    const code = codeOf(fresh[0]?.digest);
    const browser = browserOf(fresh[1]?.digest);
    const browserValue = CookieValue(fresh[1]?.value);
    const offered = SecretDigest(fresh[2]?.digest);
    const offeredValue = CookieSecret(fresh[2]?.value);
    if (session === undefined || presented === undefined || login === undefined || code === undefined) {
      return err("malformed_request");
    }
    if (browser === undefined || browserValue === undefined || offered === undefined || offeredValue === undefined) {
      return err("malformed_request");
    }
    return ok({ session, login, code, browser, presented, offered, browserValue, offeredValue });
  },
} as const;

export type AuthorizeReply = Extract<
  LoginReply,
  "sign_in_page" | "consent_page" | "code_allowed" | "login_required" | "consent_needed"
>;

type CookieFields = Readonly<{ value: CookieValue; max_age: Seconds }>;

export type Ruled = Readonly<{
  reply: AuthorizeReply | "prompt_conflict";
  cookie: CookieFields | null;
  login_cookie: CookieFields | null;
  subject: UserId | null;
}>;

export type Authorized = Readonly<{ ruled: Ruled; writes: readonly LoginWrite[]; issue: Issue | null }>;

export type AuthorizeRows = Readonly<{ session: unknown; login: unknown; code: unknown }>;

export type AuthorizeFailure =
  | "unreadable_row"
  | "number_in_use"
  | "unexpected_reply"
  | "expiry_out_of_range"
  | "row_not_read"
  | "malformed_request";

const answerable = (reply: LoginReply): Result<AuthorizeReply, "number_in_use" | "unexpected_reply"> => {
  switch (reply) {
    case "sign_in_page":
    case "consent_page":
    case "code_allowed":
    case "login_required":
    case "consent_needed":
      return ok(reply);
    case "number_in_use":
      return err(reply);
    case "access_denied":
    case "wrong_password":
    case "stale_login":
    case "signed_out":
    case "not_signed_in":
      return err("unexpected_reply");
    default:
      return reply satisfies never;
  }
};

const commandOf = (facts: AuthorizeFacts, keys: AuthorizeKeys, prompt: Prompt, session: Session | null): LoginCommand => {
  const { cookie, maxAge, hinted } = facts;
  const presented = cookie === null || cookie.secret === null ? null : keys.presented;
  return {
    kind: "request_login",
    value: {
      session: keys.session,
      proof: cookie === null ? "session_unproven" : Session.proof(session, presented),
      client: demoClient.id,
      prompt,
      age: maxAge === null ? { kind: "any_age" } : { kind: "at_most", value: maxAge },
      expected: hinted === null ? { kind: "anyone" } : { kind: "only_user", value: hinted },
      login: keys.login,
      browser: keys.browser,
      code: keys.code,
    },
  };
};

const fieldsOf = ({ value, maxAge }: SessionCookie | BrowserCookie): CookieFields => ({ value, max_age: maxAge });

// A session without a secret is given the offered one, which its cookie then has to carry.
const sessionCookieOf = (
  decided: Decided,
  session: Session | null,
  presented: PresentedCookie | null,
  keys: AuthorizeKeys,
  now: Time,
): Result<CookieFields | null, "unexpected_reply"> => {
  const { session: change } = decided.effect;
  if (change.kind === "session_unchanged") return ok(null);
  if (presented === null || change.value.session !== keys.session) return err("unexpected_reply");
  const { record } = change.value;
  const cookie =
    Session.secretOf(session) === null
      ? SessionCookie.issued(presented.id, keys.offeredValue, record, now)
      : SessionCookie.kept(presented, record, now);
  return ok(fieldsOf(cookie));
};

const refused: Authorized = {
  ruled: { reply: "prompt_conflict", cookie: null, login_cookie: null, subject: null },
  writes: [],
  issue: null,
};

export const authorize = (
  facts: AuthorizeFacts,
  keys: AuthorizeKeys,
  rows: AuthorizeRows,
  issuer: Issuer,
  now: Time,
): Result<Authorized, AuthorizeFailure> => {
  const { unattended, others, again, consent } = facts.prompt;
  const reading = readPrompt(unattended, others, again, consent);
  if (reading.kind === "prompt_conflict") return ok(refused);
  const login = Login.restore(rows.login);
  const code = Code.restore(keys.code, rows.code);
  if (login.kind === "err" || code.kind === "err") return err("unreadable_row");
  const session = Session.restore(keys.session, rows.session);
  const snapshot = {
    sessions: new Map([[keys.session, session]]),
    logins: new Map([[keys.login, login.value]]),
    codes: new Map([[keys.code, code.value]]),
  };
  const asked: Asked = {
    redirectUri: demoClient.redirectUri(issuer),
    state: facts.state,
    nonce: facts.nonce,
    challenge: facts.challenge,
  };
  const decided = decideLogin(commandOf(facts, keys, reading.value, session), snapshot, now);
  const reply = answerable(decided.reply);
  if (reply.kind === "err") return reply;
  const writes = writesOf(decided, snapshot, { asked, language: facts.language, secret: keys.offered }, now);
  if (writes.kind === "err") return writes;
  const issue = issueOf(decided.effect, asked);
  if (issue.kind === "err") return issue;
  const cookie = sessionCookieOf(decided, session, facts.cookie, keys, now);
  if (cookie.kind === "err") return cookie;
  const stored = decided.effect.login.kind === "login_stored" ? decided.effect.login.value.record : null;
  const ruled: Ruled = {
    reply: reply.value,
    cookie: cookie.value,
    login_cookie: stored === null ? null : fieldsOf(Login.cookie(keys.browserValue, stored, now)),
    subject: stored?.progress.kind === "awaiting_consent" ? stored.progress.value.user : null,
  };
  return ok({ ruled, writes: writes.value, issue: issue.value });
};
