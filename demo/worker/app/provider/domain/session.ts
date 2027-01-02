import { err, ok, type Result } from "../../result.ts";
import { clientOf, durationOf, Seconds, SecretDigest, timeAfter, timeBefore, timeOf, userOf } from "./brand.ts";
import { demoClient } from "./registration.ts";
import {
  put,
  type ClientId,
  type Duration,
  type SessionId,
  type SessionLimits,
  type SessionProof,
  type SessionRecord,
  type SessionSlot,
  type Time,
  type UserId,
} from "./rules.ts";

const lasting = (lifetime: Seconds): Duration => {
  const duration = durationOf(lifetime);
  if (duration === undefined) throw new Error("a session limit is not a duration");
  return duration;
};

export const sessionLimits: SessionLimits = {
  idle: lasting(Seconds(86_400)),
  longest: lasting(Seconds(604_800)),
  loginLifetime: lasting(Seconds(600)),
};

export const keptAfterEnd: Seconds = Seconds(demoClient.codeLifetime + demoClient.tokenLifetime);

export type RunningSession = Readonly<{
  kind: "running";
  id: SessionId;
  record: SessionRecord;
  secret: SecretDigest | null;
}>;

export type EndedSession = Readonly<{ kind: "ended"; id: SessionId; keptUntil: Time }>;

export type UnreadableSession = Readonly<{ kind: "unreadable"; id: SessionId }>;

export type Session = RunningSession | EndedSession | UnreadableSession;

type SessionRow =
  | Readonly<{
      status: "ongoing";
      subject: UserId;
      auth_time: Time;
      used_at: Time;
      expires_at: Time;
      clients: readonly ClientId[];
      secret?: SecretDigest;
    }>
  | Readonly<{ status: "ended"; expires_at: Time }>;

export type RowWrite = Readonly<{ table: "session"; key: SessionId; value: SessionRow; expires_at: Time }>;

type Stored = Readonly<
  Record<"status" | "subject" | "auth_time" | "used_at" | "expires_at" | "clients" | "secret", unknown>
>;

const consentsOf = (clients: readonly unknown[]): SessionRecord["consents"] =>
  clients.reduce<SessionRecord["consents"]>((consents, value) => {
    const client = clientOf(value);
    return client === undefined ? consents : put(consents, client, "consented");
  }, new Map());

const StoredRecord = {
  restore: (fields: Stored): SessionRecord | undefined => {
    const user = userOf(fields.subject);
    const signedInAt = timeOf(fields.auth_time);
    const usedAt = timeOf(fields.used_at);
    const expiresAt = timeOf(fields.expires_at);
    if (user === undefined || signedInAt === undefined || usedAt === undefined) return undefined;
    if (expiresAt === undefined || !Array.isArray(fields.clients)) return undefined;
    const idleUntil = timeAfter(usedAt, sessionLimits.idle);
    if (idleUntil === undefined) return undefined;
    return { user, signedInAt, idleUntil, expiresAt, consents: consentsOf(fields.clients) };
  },
} as const;

const runningOf = (id: SessionId, fields: Stored): RunningSession | undefined => {
  const record = StoredRecord.restore(fields);
  const secret = fields.secret === undefined ? null : SecretDigest(fields.secret);
  return record === undefined || secret === undefined ? undefined : Session.running(id, record, secret);
};

const endedOf = (id: SessionId, fields: Stored): EndedSession | undefined => {
  const keptUntil = timeOf(fields.expires_at);
  return keptUntil === undefined ? undefined : Session.endedUntil(id, keptUntil);
};

const readOf = (id: SessionId, row: unknown): RunningSession | EndedSession | undefined => {
  if (typeof row !== "object" || row === null) return undefined;
  const fields = row as Stored;
  if (fields.status === "ongoing") return runningOf(id, fields);
  return fields.status === "ended" ? endedOf(id, fields) : undefined;
};

const endOf = (record: SessionRecord): Time =>
  record.idleUntil < record.expiresAt ? record.idleUntil : record.expiresAt;

const runningRow = ({ id, record, secret }: RunningSession): RowWrite => {
  const usedAt = timeBefore(record.idleUntil, sessionLimits.idle);
  if (usedAt === undefined) throw new Error("a session was used before any time");
  const end = endOf(record);
  const value: SessionRow = {
    status: "ongoing",
    subject: record.user,
    auth_time: record.signedInAt,
    used_at: usedAt,
    expires_at: record.expiresAt,
    clients: [...record.consents].filter(([, mark]) => mark === "consented").map(([client]) => client),
    ...(secret === null ? {} : { secret }),
  };
  return { table: "session", key: id, value, expires_at: timeAfter(end, keptAfterEnd) ?? end };
};

const endedRow = ({ id, keptUntil }: EndedSession): RowWrite => ({
  table: "session",
  key: id,
  value: { status: "ended", expires_at: keptUntil },
  expires_at: keptUntil,
});

export const Session = {
  endOf,

  running: (id: SessionId, record: SessionRecord, secret: SecretDigest | null): RunningSession => ({
    kind: "running",
    id,
    record,
    secret,
  }),

  endedUntil: (id: SessionId, keptUntil: Time): EndedSession => ({ kind: "ended", id, keptUntil }),

  secretOf: (session: Session | null): SecretDigest | null => (session?.kind === "running" ? session.secret : null),

  // A sign-in rekeys its session, so that no cookie issued before it proves the session.
  resecured: (session: RunningSession, secret: SecretDigest): RunningSession =>
    Session.running(session.id, session.record, secret),

  restore: (id: SessionId, row: unknown): Session | null => {
    if (row === null) return null;
    return readOf(id, row) ?? { kind: "unreadable", id };
  },

  slot: (session: Session | null): SessionSlot => {
    if (session === null) return { kind: "no_session" };
    switch (session.kind) {
      case "running":
        return { kind: "session_running", value: session.record };
      case "ended":
        return { kind: "session_finished" };
      // Finished and not absent, so that a new session never takes its identifier.
      case "unreadable":
        return { kind: "session_finished" };
      default:
        return session satisfies never;
    }
  },

  proof: (session: Session | null, presented: SecretDigest | null): SessionProof =>
    session?.kind === "running" && session.secret === presented ? "session_proven" : "session_unproven",

  row: (session: RunningSession | EndedSession): RowWrite =>
    session.kind === "running" ? runningRow(session) : endedRow(session),

  ended: (session: RunningSession, now: Time): Result<EndedSession, "expiry_out_of_range"> => {
    const keptUntil = timeAfter(now, keptAfterEnd);
    return keptUntil === undefined ? err("expiry_out_of_range") : ok(Session.endedUntil(session.id, keptUntil));
  },
} as const;
