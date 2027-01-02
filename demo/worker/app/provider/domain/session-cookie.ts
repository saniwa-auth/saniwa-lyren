import { CookieId, CookieSecret, cookieValue, Seconds, type CookieValue } from "./brand.ts";
import type { SessionRecord, Time } from "./rules.ts";
import { Session } from "./session.ts";

export type PresentedCookie = Readonly<{ id: CookieId; secret: CookieSecret | null }>;

export type SessionCookie = Readonly<{ value: CookieValue; maxAge: Seconds }>;

type Stored = Readonly<Record<"id" | "secret", unknown>>;

const cookieOf = (value: CookieValue, record: SessionRecord, now: Time): SessionCookie => ({
  value,
  maxAge: Seconds(Session.endOf(record) - now),
});

export const PresentedCookie = {
  parse: (value: unknown): PresentedCookie | undefined => {
    if (typeof value !== "object" || value === null) return undefined;
    const fields = value as Stored;
    const id = CookieId(fields.id);
    const secret = fields.secret === null ? null : CookieSecret(fields.secret);
    return id === undefined || secret === undefined ? undefined : { id, secret };
  },
} as const;

export const SessionCookie = {
  kept: (presented: PresentedCookie, record: SessionRecord, now: Time): SessionCookie =>
    cookieOf(cookieValue(presented.id, presented.secret), record, now),

  issued: (id: CookieId, secret: CookieSecret, record: SessionRecord, now: Time): SessionCookie =>
    cookieOf(cookieValue(id, secret), record, now),
} as const;
