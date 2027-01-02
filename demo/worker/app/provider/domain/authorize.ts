import { err, ok, type Result } from "../../result.ts";
import type { AuthorizeFacts } from "./authorization-request.ts";
import {
  browserOf,
  codeOf,
  CookieSecret,
  CookieValue,
  loginOf,
  SecretDigest,
  sessionOf,
  type Issuer,
} from "./brand.ts";
import { Code } from "./code.ts";
import { Login, type Asked } from "./login.ts";
import {
  decideLogin,
  fieldsOf,
  issueOf,
  places,
  proofOf,
  sessionCookieOf,
  writesOf,
  type CookieFields,
  type Issue,
  type LoginFailure,
  type LoginWrite,
} from "./login-rule.ts";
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
  parse: (digests: readonly unknown[], fresh: readonly Drawn[]): Result<AuthorizeKeys, "malformed_request"> => {
    const { digest: at, fresh: drawn } = places.authorize;
    const session = sessionOf(digests[at.session]);
    const presented = SecretDigest(digests[at.presented]);
    const login = loginOf(fresh[drawn.login]?.digest);
    const code = codeOf(fresh[drawn.code]?.digest);
    const browser = browserOf(fresh[drawn.browser]?.digest);
    const browserValue = CookieValue(fresh[drawn.browser]?.value);
    const offered = SecretDigest(fresh[drawn.offered]?.digest);
    const offeredValue = CookieSecret(fresh[drawn.offered]?.value);
    if (session === undefined || presented === undefined || login === undefined || code === undefined) {
      return err("malformed_request");
    }
    if (browser === undefined || browserValue === undefined || offered === undefined || offeredValue === undefined) {
      return err("malformed_request");
    }
    return ok({ session, login, code, browser, presented, offered, browserValue, offeredValue });
  },
} as const;

type AuthorizeReply = Extract<
  LoginReply,
  "sign_in_page" | "consent_page" | "code_allowed" | "login_required" | "consent_needed"
>;

type Ruled = Readonly<{
  reply: AuthorizeReply | "prompt_conflict";
  cookie: CookieFields | null;
  login_cookie: CookieFields | null;
  subject: UserId | null;
}>;

export type Authorized = Readonly<{ ruled: Ruled; writes: readonly LoginWrite[]; issue: Issue | null }>;

type AuthorizeRows = Readonly<{ session: unknown; login: unknown; code: unknown }>;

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
  return {
    kind: "request_login",
    value: {
      session: keys.session,
      proof: proofOf(session, cookie, keys.presented),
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
): Result<Authorized, LoginFailure> => {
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
  const screen = { asked, language: facts.language };
  const writes = writesOf(decided, snapshot, { screen, secret: keys.offered, rekeyed: null }, now);
  if (writes.kind === "err") return writes;
  const issue = issueOf(decided.effect, screen);
  if (issue.kind === "err") return issue;
  const sent = { id: keys.session, held: session, presented: facts.cookie, offered: keys.offeredValue };
  const cookie = sessionCookieOf(decided.effect, sent, now);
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
