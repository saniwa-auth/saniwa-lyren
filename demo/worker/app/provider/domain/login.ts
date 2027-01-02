import { parseLanguage, type Language } from "../../language.ts";
import { err, ok, type Result } from "../../result.ts";
import {
  browserOf,
  Challenge,
  ClientState,
  clientOf,
  noCookieValue,
  Nonce,
  RedirectUri,
  Seconds,
  sessionOf,
  timeOf,
  userOf,
  type CookieValue,
} from "./brand.ts";
import {
  matchNumber,
  timelinessAt,
  type BrowserId,
  type ClientId,
  type ExpectedUser,
  type FlowStanding,
  type LoginId,
  type LoginRecord,
  type LoginSlot,
  type SessionId,
  type Time,
  type UserId,
} from "./rules.ts";

export type Asked = Readonly<{
  redirectUri: RedirectUri;
  state: ClientState | null;
  nonce: Nonce | null;
  challenge: Challenge;
}>;

export type LoginRow = Readonly<{ record: LoginRecord; asked: Asked; language: Language }>;

type LoginValue = Readonly<{
  browser: LoginRecord["browser"];
  client: ClientId;
  redirect_uri: RedirectUri;
  state: ClientState | null;
  nonce: Nonce | null;
  challenge: Challenge;
  expires_at: Time;
  language: Language;
  expected: UserId | null;
  session: SessionId | null;
}> &
  (
    | Readonly<{ progress: "awaiting_user" | "finished" }>
    | Readonly<{ progress: "awaiting_consent"; subject: UserId; auth_time: Time }>
  );

export type LoginRowWrite = Readonly<{ table: "login"; key: LoginId; value: LoginValue; expires_at: Time }>;

export type BrowserCookie = Readonly<{ value: CookieValue; maxAge: Seconds }>;

type Stored = Readonly<
  Record<
    | "browser"
    | "client"
    | "redirect_uri"
    | "state"
    | "nonce"
    | "challenge"
    | "expires_at"
    | "language"
    | "expected"
    | "session"
    | "progress"
    | "subject"
    | "auth_time",
    unknown
  >
>;

const optional = <Value>(value: unknown, read: (value: unknown) => Value | undefined): Value | null | undefined =>
  (value ?? null) === null ? null : read(value);

const Progress = {
  restore: (fields: Stored): LoginRecord["progress"] | undefined => {
    if (fields.progress === "awaiting_user") return { kind: "awaiting_user" };
    if (fields.progress === "finished") return { kind: "login_done" };
    const user = userOf(fields.subject);
    const at = timeOf(fields.auth_time);
    if (fields.progress !== "awaiting_consent" || user === undefined || at === undefined) return undefined;
    return { kind: "awaiting_consent", value: { user, at } };
  },
} as const;

const askedOf = (fields: Stored): Asked | undefined => {
  const redirectUri = RedirectUri(fields.redirect_uri);
  const state = optional(fields.state, ClientState);
  const nonce = optional(fields.nonce, Nonce);
  const challenge = Challenge(fields.challenge);
  if (redirectUri === undefined || state === undefined || nonce === undefined || challenge === undefined) {
    return undefined;
  }
  return { redirectUri, state, nonce, challenge };
};

const StoredRecord = {
  restore: (fields: Stored): LoginRecord | undefined => {
    const browser = browserOf(fields.browser);
    const client = clientOf(fields.client);
    const expiresAt = timeOf(fields.expires_at);
    const user = optional(fields.expected, userOf);
    const session = optional(fields.session, sessionOf);
    const progress = Progress.restore(fields);
    if (browser === undefined || client === undefined || expiresAt === undefined) return undefined;
    if (user === undefined || session === undefined || progress === undefined) return undefined;
    const expected: ExpectedUser = user === null ? { kind: "anyone" } : { kind: "only_user", value: user };
    const opened: LoginRecord["opened"] =
      session === null ? { kind: "none_opened" } : { kind: "opened_as", value: session };
    return { browser, client, expiresAt, expected, opened, progress };
  },
} as const;

const valueOf = ({ record, asked, language }: LoginRow): LoginValue => {
  const { progress } = record;
  const held = {
    browser: record.browser,
    client: record.client,
    redirect_uri: asked.redirectUri,
    state: asked.state,
    nonce: asked.nonce,
    challenge: asked.challenge,
    expires_at: record.expiresAt,
    language,
    expected: record.expected.kind === "only_user" ? record.expected.value : null,
    session: record.opened.kind === "opened_as" ? record.opened.value : null,
  };
  switch (progress.kind) {
    case "awaiting_user":
      return { ...held, progress: "awaiting_user" };
    case "awaiting_consent":
      return { ...held, progress: "awaiting_consent", subject: progress.value.user, auth_time: progress.value.at };
    case "login_done":
      return { ...held, progress: "finished" };
    default:
      return progress satisfies never;
  }
};

export const Login = {
  held: (record: LoginRecord, asked: Asked, language: Language): LoginRow => ({ record, asked, language }),

  restore: (row: unknown): Result<LoginRow | null, "unreadable_row"> => {
    if (row === null) return ok(null);
    if (typeof row !== "object") return err("unreadable_row");
    const fields = row as Stored;
    const record = StoredRecord.restore(fields);
    const asked = askedOf(fields);
    const language = parseLanguage(fields.language);
    if (record === undefined || asked === undefined || language === undefined) return err("unreadable_row");
    return ok(Login.held(record, asked, language));
  },

  // For the rules, a row that cannot be read is no login, and they refuse it as stale.
  readable: (row: unknown): LoginRow | null => {
    const read = Login.restore(row);
    return read.kind === "ok" ? read.value : null;
  },

  // Asked before a password is hashed, so that only an open screen of this browser costs it.
  gate: (held: LoginRow | null, standing: FlowStanding, browser: BrowserId, now: Time): "accepting" | "closed" => {
    if (held === null || held.record.progress.kind === "login_done" || standing === "flow_over") return "closed";
    const ours = matchNumber(held.record.browser, browser) === "numbers_match";
    return ours && timelinessAt(now, held.record.expiresAt) === "in_time" ? "accepting" : "closed";
  },

  openedBy: (held: LoginRow | null): SessionId | null =>
    held?.record.opened.kind === "opened_as" ? held.record.opened.value : null,

  slot: (held: LoginRow | null): LoginSlot =>
    held === null ? { kind: "no_login" } : { kind: "login_of", value: held.record },

  row: (id: LoginId, held: LoginRow): LoginRowWrite => ({
    table: "login",
    key: id,
    value: valueOf(held),
    expires_at: held.record.expiresAt,
  }),

  cookie: (value: CookieValue, record: LoginRecord, now: Time): BrowserCookie => ({
    value,
    maxAge: Seconds(record.expiresAt - now),
  }),

  cleared: (): BrowserCookie => ({ value: noCookieValue, maxAge: Seconds(0) }),
} as const;
