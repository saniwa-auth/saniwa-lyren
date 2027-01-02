import { parseLanguage, type Language } from "../../language.ts";
import { err, ok, type Result } from "../../result.ts";
import {
  browserOf,
  clientOf,
  ClientState,
  durationOf,
  logoutOf,
  RedirectUri,
  SecretDigest,
  Seconds,
  sessionOf,
  timeAfter,
  timeOf,
  userOf,
  type Issuer,
  type KeyId,
} from "./brand.ts";
import { proofOf } from "./login-rule.ts";
import { demoClient } from "./registration.ts";
import {
  initial,
  initialLogin,
  initialLogout,
  logoutRule,
  presenceAt,
  put,
  type AskedClient,
  type BrowserId,
  type Duration,
  type HintSignature,
  type LoginState,
  type LogoutCommand,
  type LogoutDecision,
  type LogoutHint,
  type LogoutId,
  type LogoutProgress,
  type LogoutRecord,
  type LogoutSlot,
  type LogoutVerdict,
  type Presence,
  type ReturnUri,
  type SessionId,
  type SessionProof,
  type Time,
  type UserId,
} from "./rules.ts";
import { PresentedCookie } from "./session-cookie.ts";
import { Session, type RowWrite } from "./session.ts";

const lasting = (lifetime: Seconds): Duration => {
  const duration = durationOf(lifetime);
  if (duration === undefined) throw new Error("the confirmation lifetime is not a duration");
  return duration;
};

export const confirmationLifetime: Duration = lasting(Seconds(600));

export const places = {
  request: { digest: { session: 0, presented: 1 }, fresh: { logout: 0, browser: 1 } },
  answer: { digest: { logout: 0, browser: 1, session: 2, presented: 3 } },
} as const;

export type Back = Readonly<{ redirectUri: RedirectUri; state: ClientState | null }>;

export type Logout = Readonly<{ id: LogoutId; record: LogoutRecord; language: Language; back: Back | null }>;

export type LogoutRow = Readonly<{
  browser: BrowserId;
  target: SessionId;
  expires_at: Time;
  progress: "awaiting_answer" | "signed_out" | "kept_signed_in";
  language: Language;
  redirect_uri?: RedirectUri;
  state?: ClientState | null;
}>;

export type LogoutWrite = Readonly<{ table: "logout"; key: LogoutId; value: LogoutRow; expires_at: Time }>;

export type Wanted = Readonly<{ asked: AskedClient; uri: ReturnUri; back: Back | null }>;

export type Current = Readonly<{ id: SessionId; session: Session | null; proof: SessionProof }>;

export type LogoutFacts = Readonly<{
  hint: LogoutHint;
  wanted: Wanted;
  language: Language;
  cookie: PresentedCookie | null;
}>;

export type AnswerFacts = Readonly<{ decision: LogoutDecision; shown: SessionId; cookie: PresentedCookie | null }>;

export type RequestKeys = Readonly<{
  session: SessionId;
  presented: SecretDigest;
  logout: LogoutId;
  browser: BrowserId;
}>;

export type AnswerKeys = Readonly<{
  logout: LogoutId;
  browser: BrowserId;
  session: SessionId;
  presented: SecretDigest;
}>;

export type Requested = Readonly<{
  now: Time;
  hint: LogoutHint;
  wanted: Wanted;
  language: Language;
  current: Current;
  logout: LogoutId;
  browser: BrowserId;
  row: unknown;
}>;

export type Answered = Readonly<{
  now: Time;
  logout: LogoutId;
  row: unknown;
  browser: BrowserId;
  shown: SessionId;
  decision: LogoutDecision;
  current: Current;
  target: Session | null;
}>;

type Screen = Readonly<{ language: Language; writes: readonly (LogoutWrite | RowWrite)[] }>;

export type LogoutOutcome =
  | Readonly<{ kind: "refused"; language: Language | null; presence: Presence["kind"] }>
  | (Screen & Readonly<{ kind: "confirmation"; shown: SessionId; user: UserId | null }>)
  | (Screen & Readonly<{ kind: "completed"; back: Back | null; session: "session_closed" | "session_untouched" }>)
  | (Screen & Readonly<{ kind: "canceled" }>);

export type LogoutFailure = "logout_number_in_use" | "expiry_out_of_range";

type RuledLogout = Readonly<{
  reply: LogoutOutcome["kind"];
  language: Language | null;
  back: Readonly<{ redirect_uri: RedirectUri; state: ClientState | null }> | null;
  session: "session_closed" | "session_untouched";
  shown: SessionId | null;
  user: UserId | null;
  presence: Presence["kind"] | null;
}>;

export type Ruled = Readonly<{ ruled: RuledLogout; writes: readonly (LogoutWrite | RowWrite)[] }>;

type Stored = Readonly<Record<keyof LogoutRow, unknown>>;
type Claimed = Readonly<Record<"alg" | "kid" | "iss" | "sub" | "aud", unknown>>;
type Sent = Readonly<Record<"client_id" | "post_logout_redirect_uri" | "state", unknown>>;

type Context = Readonly<{
  now: Time;
  language: Language | null;
  back: Back | null;
  sessions: LoginState["sessions"];
  target: Session | null;
  presence: Presence["kind"];
}>;

const progressOf = (value: unknown): LogoutProgress | undefined => {
  if (value === "signed_out") return "logout_done";
  return value === "awaiting_answer" || value === "kept_signed_in" ? value : undefined;
};

const savedProgress = (progress: LogoutProgress): LogoutRow["progress"] => {
  switch (progress) {
    case "awaiting_answer":
    case "kept_signed_in":
      return progress;
    case "logout_done":
      return "signed_out";
    default:
      return progress satisfies never;
  }
};

const backOf = ({ redirect_uri, state }: Stored): Back | null | undefined => {
  if (redirect_uri === undefined) return null;
  const redirectUri = RedirectUri(redirect_uri);
  const kept = state === null ? null : ClientState(state);
  return redirectUri === undefined || kept === undefined ? undefined : { redirectUri, state: kept };
};

const readOf = (id: LogoutId, row: unknown): Logout | null => {
  if (typeof row !== "object" || row === null) return null;
  const fields = row as Stored;
  const browser = browserOf(fields.browser);
  const target = sessionOf(fields.target);
  const expiresAt = timeOf(fields.expires_at);
  const progress = progressOf(fields.progress);
  const language = parseLanguage(fields.language);
  const back = backOf(fields);
  if (browser === undefined || target === undefined || expiresAt === undefined) return null;
  if (progress === undefined || language === undefined || back === undefined) return null;
  const leaving: LogoutRecord["leaving"] =
    back === null ? { kind: "stays" } : { kind: "returns_to", value: demoClient.id };
  return { id, record: { browser, target, leaving, expiresAt, progress }, language, back };
};

const writeOf = ({ id, record, language, back }: Logout): LogoutWrite => {
  const value: LogoutRow = {
    browser: record.browser,
    target: record.target,
    expires_at: record.expiresAt,
    progress: savedProgress(record.progress),
    language,
    ...(back === null ? {} : { redirect_uri: back.redirectUri, state: back.state }),
  };
  return { table: "logout", key: id, value, expires_at: record.expiresAt };
};

const sessionsOf = (entries: readonly (readonly [SessionId, Session | null])[]): LoginState["sessions"] =>
  entries.reduce((sessions, [id, session]) => put(sessions, id, Session.slot(session)), initialLogin.sessions);

const requestedSlot = ({ row, logout, browser, current, now }: Requested): LogoutSlot => {
  if (row === null) return { kind: "no_logout" };
  // An unreadable row still occupies its identifier, and a request reads nothing else from the slot.
  const placeholder: LogoutRecord = {
    browser,
    target: current.id,
    leaving: { kind: "stays" },
    expiresAt: now,
    progress: "awaiting_answer",
  };
  return { kind: "logout_of", value: readOf(logout, row)?.record ?? placeholder };
};

const judge = (
  now: Time,
  sessions: LoginState["sessions"],
  logouts: ReadonlyMap<LogoutId, LogoutSlot>,
  command: LogoutCommand,
): LogoutVerdict =>
  logoutRule(
    { ...initial, clock: now },
    { login: { ...initialLogin, sessions }, logouts },
    confirmationLifetime,
    command,
  );

const storedWrites = ({ change }: LogoutVerdict, language: Language, back: Back | null): readonly LogoutWrite[] => {
  switch (change.kind) {
    case "logout_unchanged":
      return [];
    case "logout_stored": {
      const { logout: id, record } = change.value;
      return [writeOf({ id, record, language, back: record.leaving.kind === "stays" ? null : back })];
    }
    default:
      return change satisfies never;
  }
};

const closingWrites = (
  { closing }: LogoutVerdict,
  { now, target }: Context,
): Result<readonly RowWrite[], "expiry_out_of_range"> => {
  switch (closing.kind) {
    case "closes_nothing":
      return ok([]);
    case "closes_session": {
      if (target?.kind !== "running" || target.id !== closing.value) {
        throw new Error("a sign-out closed a session that it did not read");
      }
      const ended = Session.ended(target, now);
      return ended.kind === "err" ? ended : ok([Session.row(ended.value)]);
    }
    default:
      return closing satisfies never;
  }
};

const outcomeOf = (verdict: LogoutVerdict, context: Context): Result<LogoutOutcome, LogoutFailure> => {
  const { reply, closing } = verdict;
  if (reply.kind === "logout_refused" || reply.kind === "stale_logout") {
    return ok({ kind: "refused", language: context.language, presence: context.presence });
  }
  if (reply.kind === "logout_number_in_use") return err(reply.kind);
  const { language } = context;
  if (language === null) throw new Error("a sign-out was answered without a readable row");
  const closed = closingWrites(verdict, context);
  if (closed.kind === "err") return closed;
  const screen: Screen = { language, writes: [...storedWrites(verdict, language, context.back), ...closed.value] };
  switch (reply.kind) {
    case "confirmation_page": {
      const slot = context.sessions.get(reply.value);
      const user = slot?.kind === "session_running" ? slot.value.user : null;
      return ok({ kind: "confirmation", shown: reply.value, user, ...screen });
    }
    case "logout_complete": {
      const back = reply.value.kind === "returns_to" ? context.back : null;
      const session = closing.kind === "closes_session" ? "session_closed" : "session_untouched";
      return ok({ kind: "completed", back, session, ...screen });
    }
    case "cancel_page":
      return ok({ kind: "canceled", ...screen });
    default:
      return reply satisfies never;
  }
};

const absentOr = <Value>(parse: (value: unknown) => Value | undefined, value: unknown): Value | null | undefined =>
  value === null || value === "" ? null : parse(value);

export const Hint = {
  parse: (facts: unknown, signature: HintSignature, ownKey: KeyId, issuer: Issuer): LogoutHint => {
    if (facts === null) return { kind: "no_hint" };
    if (typeof facts !== "object") return { kind: "unreadable_hint" };
    const { alg, kid, iss, sub, aud } = facts as Claimed;
    const audience = clientOf(aud);
    return {
      kind: "readable_hint",
      value: {
        signature,
        algorithm: alg === "RS256" ? "expected_algorithm" : "other_algorithm",
        key: kid === ownKey ? "own_key" : "other_key",
        issuer: iss === issuer ? "own_issuer" : "other_issuer",
        subject: userOf(sub) === undefined ? "without_subject" : "with_subject",
        audience:
          audience === undefined ? { kind: "unusable_audience" } : { kind: "single_audience", value: audience },
      },
    };
  },
} as const;

export const Wanted = {
  parse: (facts: unknown, issuer: Issuer): Result<Wanted, "malformed_request"> => {
    if (typeof facts !== "object" || facts === null) return err("malformed_request");
    const fields = facts as Sent;
    const client = absentOr(clientOf, fields.client_id);
    const redirectUri = absentOr(RedirectUri, fields.post_logout_redirect_uri);
    const state = absentOr(ClientState, fields.state);
    if (client === undefined || redirectUri === undefined || state === undefined) return err("malformed_request");
    const asked: AskedClient = client === null ? { kind: "client_omitted" } : { kind: "client_asked", value: client };
    if (redirectUri === null) return ok({ asked, uri: "return_uri_absent", back: null });
    if (redirectUri !== demoClient.postLogoutRedirectUri(issuer)) {
      return ok({ asked, uri: "return_uri_unregistered", back: null });
    }
    return ok({ asked, uri: "return_uri_registered", back: { redirectUri, state } });
  },
} as const;

const factsCookie = (value: unknown): PresentedCookie | null | undefined =>
  value === null ? null : PresentedCookie.parse(value);

type StoredFacts = Readonly<Record<"hint" | "language" | "cookie", unknown>>;
export type RefusalFacts = Readonly<{ cookie: PresentedCookie | null }>;

type StoredAnswer = Readonly<Record<"decision" | "shown" | "cookie", unknown>>;

export const LogoutFacts = {
  parse: (
    value: unknown,
    signed: unknown,
    ownKey: KeyId,
    issuer: Issuer,
  ): Result<LogoutFacts, "unreadable_facts" | "malformed_request"> => {
    if (typeof value !== "object" || value === null) return err("unreadable_facts");
    const fields = value as StoredFacts;
    const language = parseLanguage(fields.language);
    const cookie = factsCookie(fields.cookie);
    if (language === undefined || cookie === undefined) return err("unreadable_facts");
    const wanted = Wanted.parse(value, issuer);
    if (wanted.kind === "err") return wanted;
    const signature: HintSignature = signed === true ? "signature_verified" : "signature_unverified";
    const hint = Hint.parse(fields.hint, signature, ownKey, issuer);
    return ok({ hint, wanted: wanted.value, language, cookie });
  },
} as const;

export const AnswerFacts = {
  parse: (value: unknown): Result<AnswerFacts, "unreadable_facts"> => {
    if (typeof value !== "object" || value === null) return err("unreadable_facts");
    const fields = value as StoredAnswer;
    const { decision } = fields;
    const shown = sessionOf(fields.shown);
    const cookie = factsCookie(fields.cookie);
    if (shown === undefined || cookie === undefined) return err("unreadable_facts");
    if (decision !== "logout_confirmed" && decision !== "logout_canceled") return err("unreadable_facts");
    return ok({ decision, shown, cookie });
  },
} as const;

export const RefusalFacts = {
  parse: (value: unknown): Result<RefusalFacts, "unreadable_facts"> => {
    if (typeof value !== "object" || value === null) return err("unreadable_facts");
    const cookie = factsCookie((value as Readonly<Record<"cookie", unknown>>).cookie);
    return cookie === undefined ? err("unreadable_facts") : ok({ cookie });
  },
} as const;

type Drawn = Readonly<Record<"digest", unknown>>;

export const RequestKeys = {
  parse: (digests: readonly unknown[], fresh: readonly Drawn[]): Result<RequestKeys, "malformed_request"> => {
    const { digest: at, fresh: drawn } = places.request;
    const session = sessionOf(digests[at.session]);
    const presented = SecretDigest(digests[at.presented]);
    const logout = logoutOf(fresh[drawn.logout]?.digest);
    const browser = browserOf(fresh[drawn.browser]?.digest);
    if (session === undefined || presented === undefined || logout === undefined || browser === undefined) {
      return err("malformed_request");
    }
    return ok({ session, presented, logout, browser });
  },
} as const;

export const AnswerKeys = {
  parse: (digests: readonly unknown[]): Result<AnswerKeys, "malformed_request"> => {
    const { digest: at } = places.answer;
    const logout = logoutOf(digests[at.logout]);
    const browser = browserOf(digests[at.browser]);
    const session = sessionOf(digests[at.session]);
    const presented = SecretDigest(digests[at.presented]);
    if (logout === undefined || browser === undefined || session === undefined || presented === undefined) {
      return err("malformed_request");
    }
    return ok({ logout, browser, session, presented });
  },
} as const;

export const Current = {
  of: (id: SessionId, session: Session | null, cookie: PresentedCookie | null, digest: SecretDigest): Current => ({
    id,
    session,
    proof: proofOf(session, cookie, digest),
  }),

  presence: ({ session, proof }: Current, now: Time): Presence["kind"] =>
    presenceAt(now, proof, Session.slot(session)).kind,
} as const;

const ruledOf = (outcome: LogoutOutcome): RuledLogout => {
  const ruled: RuledLogout = {
    reply: outcome.kind,
    language: outcome.language,
    back: null,
    session: "session_untouched",
    shown: null,
    user: null,
    presence: null,
  };
  switch (outcome.kind) {
    case "refused":
      return { ...ruled, presence: outcome.presence };
    case "canceled":
      return ruled;
    case "confirmation":
      return { ...ruled, shown: outcome.shown, user: outcome.user };
    case "completed": {
      const { back, session } = outcome;
      return { ...ruled, session, back: back === null ? null : { redirect_uri: back.redirectUri, state: back.state } };
    }
    default:
      return outcome satisfies never;
  }
};

export const Logout = {
  restore: readOf,

  ruled: (outcome: LogoutOutcome): Ruled => ({
    ruled: ruledOf(outcome),
    writes: outcome.kind === "refused" ? [] : outcome.writes,
  }),

  row: writeOf,

  refusal: (current: Current, now: Time): LogoutOutcome => ({
    kind: "refused",
    language: null,
    presence: Current.presence(current, now),
  }),

  request: (requested: Requested): Result<LogoutOutcome, LogoutFailure> => {
    const { now, hint, wanted, language, current, logout, browser } = requested;
    // The rule throws instead of returning when the expiry of the confirmation is not a time.
    if (timeAfter(now, confirmationLifetime) === undefined) return err("expiry_out_of_range");
    const sessions = sessionsOf([[current.id, current.session]]);
    const presence = Current.presence(current, now);
    const verdict = judge(now, sessions, put(initialLogout.logouts, logout, requestedSlot(requested)), {
      kind: "request_logout",
      value: {
        departure: { hint, asked: wanted.asked, registered: demoClient.id, uri: wanted.uri },
        session: current.id,
        proof: current.proof,
        logout,
        browser,
      },
    });
    return outcomeOf(verdict, { now, language, back: wanted.back, sessions, target: current.session, presence });
  },

  answer: (answered: Answered): Result<LogoutOutcome, LogoutFailure> => {
    const { now, logout, browser, shown, decision, current, target } = answered;
    const held = readOf(logout, answered.row);
    const sessions = sessionsOf(
      held === null
        ? [[current.id, current.session]]
        : [
            [current.id, current.session],
            [held.record.target, target],
          ],
    );
    const slot: LogoutSlot = held === null ? { kind: "no_logout" } : { kind: "logout_of", value: held.record };
    const verdict = judge(now, sessions, put(initialLogout.logouts, logout, slot), {
      kind: "answer_logout",
      value: {
        logout,
        browser,
        shown,
        decision,
        session: current.id,
        proof: current.proof,
      },
    });
    const language = held?.language ?? null;
    const presence = Current.presence(current, now);
    return outcomeOf(verdict, { now, language, back: held?.back ?? null, sessions, target, presence });
  },
} as const;
