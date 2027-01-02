import { err, ok, type Result } from "../../result.ts";
import { browserOf, codeOf, CookieSecret, loginOf, SecretDigest, sessionOf } from "./brand.ts";
import { Code } from "./code.ts";
import { Login } from "./login.ts";
import {
  decideLogin,
  fieldsOf,
  issueOf,
  proofOf,
  sessionCookieOf,
  writesOf,
  type CookieFields,
  type Issue,
  type LoginFailure,
  type LoginSnapshot,
  type LoginWrite,
} from "./login-rule.ts";
import type {
  AuthorizationCode,
  BrowserId,
  ConsentDecision,
  LoginEffect,
  LoginId,
  LoginReply,
  SessionId,
  Time,
} from "./rules.ts";
import { PresentedCookie } from "./session-cookie.ts";
import { Session } from "./session.ts";

export type ConsentFacts = Readonly<{ decision: ConsentDecision; cookie: PresentedCookie | null }>;

type Stored = Readonly<Record<"decision" | "cookie", unknown>>;

export const ConsentFacts = {
  parse: (value: unknown): Result<ConsentFacts, "unreadable_facts"> => {
    if (typeof value !== "object" || value === null) return err("unreadable_facts");
    const { decision, cookie: sent } = value as Stored;
    const cookie = sent === null ? null : PresentedCookie.parse(sent);
    if (cookie === undefined) return err("unreadable_facts");
    if (decision !== "consent_allowed" && decision !== "consent_denied") return err("unreadable_facts");
    return ok({ decision, cookie });
  },
} as const;

export type ConsentKeys = Readonly<{
  login: LoginId;
  browser: BrowserId;
  session: SessionId;
  presented: SecretDigest;
  code: AuthorizationCode;
  offered: SecretDigest;
  offeredValue: CookieSecret;
}>;

type Drawn = Readonly<Record<"value" | "digest", unknown>>;

export const ConsentKeys = {
  // The places of the digests and of the random values, as signin.lyr and shared.lyr name them.
  parse: (digests: readonly unknown[], fresh: readonly Drawn[]): Result<ConsentKeys, "malformed_request"> => {
    const login = loginOf(digests[0]);
    const browser = browserOf(digests[1]);
    const session = sessionOf(digests[2]);
    const presented = SecretDigest(digests[3]);
    const code = codeOf(fresh[0]?.digest);
    const offered = SecretDigest(fresh[2]?.digest);
    const offeredValue = CookieSecret(fresh[2]?.value);
    if (login === undefined || browser === undefined || session === undefined || presented === undefined) {
      return err("malformed_request");
    }
    if (code === undefined || offered === undefined || offeredValue === undefined) return err("malformed_request");
    return ok({ login, browser, session, presented, code, offered, offeredValue });
  },
} as const;

export type ConsentReply = Extract<LoginReply, "sign_in_page" | "code_allowed" | "access_denied" | "stale_login">;

export type ConsentRuled = Readonly<{
  reply: ConsentReply;
  cookie: CookieFields | null;
  login_cookie: CookieFields | null;
}>;

export type Consented = Readonly<{ ruled: ConsentRuled; writes: readonly LoginWrite[]; issue: Issue | null }>;

export type ConsentRows = Readonly<{ login: unknown; session: unknown; opened: unknown; code: unknown }>;

const answerable = (reply: LoginReply): Result<ConsentReply, "number_in_use" | "unexpected_reply"> => {
  switch (reply) {
    case "sign_in_page":
    case "code_allowed":
    case "access_denied":
    case "stale_login":
      return ok(reply);
    case "number_in_use":
      return err(reply);
    case "consent_page":
    case "login_required":
    case "consent_needed":
    case "wrong_password":
    case "signed_out":
    case "not_signed_in":
      return err("unexpected_reply");
    default:
      return reply satisfies never;
  }
};

const loginCookieOf = ({ login }: LoginEffect): CookieFields | null =>
  login.kind === "login_stored" && login.value.record.progress.kind === "login_done" ? fieldsOf(Login.cleared()) : null;

export const consent = (
  facts: ConsentFacts,
  keys: ConsentKeys,
  rows: ConsentRows,
  now: Time,
): Result<Consented, LoginFailure> => {
  const code = Code.restore(keys.code, rows.code);
  if (code.kind === "err") return err("unreadable_row");
  const held = Login.readable(rows.login);
  const opened = Login.openedBy(held);
  const session = Session.restore(keys.session, rows.session);
  const snapshot: LoginSnapshot = {
    sessions: new Map([
      ...(opened === null ? [] : [[opened, Session.restore(opened, rows.opened)] as const]),
      [keys.session, session] as const,
    ]),
    logins: new Map([[keys.login, held]]),
    codes: new Map([[keys.code, code.value]]),
  };
  const decided = decideLogin(
    {
      kind: "answer_consent",
      value: {
        login: keys.login,
        browser: keys.browser,
        decision: facts.decision,
        session: keys.session,
        proof: proofOf(session, facts.cookie, keys.presented),
        code: keys.code,
      },
    },
    snapshot,
    now,
  );
  const reply = answerable(decided.reply);
  if (reply.kind === "err") return reply;
  const writes = writesOf(decided, snapshot, { screen: held, secret: keys.offered }, now);
  if (writes.kind === "err") return writes;
  const issue = issueOf(decided.effect, held);
  if (issue.kind === "err") return issue;
  const sent = { id: keys.session, held: session, presented: facts.cookie, offered: keys.offeredValue };
  const cookie = sessionCookieOf(decided.effect, sent, now);
  if (cookie.kind === "err") return cookie;
  const ruled: ConsentRuled = { reply: reply.value, cookie: cookie.value, login_cookie: loginCookieOf(decided.effect) };
  return ok({ ruled, writes: writes.value, issue: issue.value });
};
