import { parseLanguage, type Language } from "../../language.ts";
import { IdToken, Instant, LogoutState, Seconds, Sid, Subject } from "./brand.ts";

export type Result<Value, Failure> =
  | Readonly<{ kind: "ok"; value: Value }>
  | Readonly<{ kind: "err"; error: Failure }>;

const ok = <Value>(value: Value): Result<Value, never> => ({ kind: "ok", value });
const err = <Failure>(error: Failure): Result<never, Failure> => ({ kind: "err", error });

export type SignedIn = Readonly<{
  kind: "signed_in";
  subject: Subject;
  sid: Sid;
  idToken: IdToken;
  signedInAt: Instant;
  lastUsedAt: Instant;
}>;

const idleLifetime = Seconds(86_400);
const fullLifetime = Seconds(604_800);

const signedIn = (subject: Subject, sid: Sid, idToken: IdToken, signedInAt: Instant, lastUsedAt: Instant): SignedIn => ({
  kind: "signed_in",
  subject,
  sid,
  idToken,
  signedInAt,
  lastUsedAt,
});

const endsAt = (session: SignedIn): Instant =>
  Math.min(session.lastUsedAt + idleLifetime, session.signedInAt + fullLifetime) as Instant;

export const ClientSession = {
  idleLifetime,
  endsAt,

  start: (subject: Subject, sid: Sid, idToken: IdToken, at: Instant): SignedIn => signedIn(subject, sid, idToken, at, at),

  use: (session: SignedIn, at: Instant): Result<SignedIn, "expired"> =>
    at < endsAt(session)
      ? ok(signedIn(session.subject, session.sid, session.idToken, session.signedInAt, at))
      : err("expired"),

  restore: (row: unknown): SignedIn | undefined => {
    if (typeof row !== "object" || row === null) return undefined;
    const fields = row as Readonly<Record<keyof SignedIn, unknown>>;
    const subject = Subject(fields.subject);
    const sid = Sid(fields.sid);
    const idToken = IdToken(fields.idToken);
    const signedInAt = Instant(fields.signedInAt);
    const lastUsedAt = Instant(fields.lastUsedAt);
    if (fields.kind !== "signed_in" || subject === undefined || sid === undefined || idToken === undefined) {
      return undefined;
    }
    if (signedInAt === undefined || lastUsedAt === undefined) return undefined;
    return signedIn(subject, sid, idToken, signedInAt, lastUsedAt);
  },
} as const;

export type Leaving = Readonly<{ kind: "leaving"; language: Language; state: LogoutState }>;

export type Left = Readonly<{ kind: "left"; language: Language }>;

const leaving = (language: Language, state: LogoutState): Leaving => ({ kind: "leaving", language, state });

export const SignOut = {
  start: leaving,

  finish: (requested: Leaving, returned: LogoutState | undefined): Result<Left, "other_state"> =>
    returned === requested.state ? ok({ kind: "left", language: requested.language }) : err("other_state"),

  fields: (requested: Leaving): readonly unknown[] => [requested.language, requested.state],

  restore: (fields: readonly unknown[]): Leaving | undefined => {
    const language = parseLanguage(fields[0]);
    const state = LogoutState(fields[1]);
    return fields.length !== 2 || language === undefined || state === undefined ? undefined : leaving(language, state);
  },
} as const;
