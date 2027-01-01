import { hiddenSender, sha256 } from "../../plugins/crypto.ts";
import { loadSourceKey } from "../../plugins/keys.ts";
import { applyWrites, deleteRow, maximumRows, readRow, type Limits, type Sql } from "../../plugins/store.ts";
import type { ClientSessionId, Instant } from "./domain/brand.ts";
import { ClientSession, type SignedIn } from "./domain/session.ts";

// Async, since the Worker reaches these through a Durable Object.
export type Sessions = {
  readonly establish: (
    previous: ClientSessionId | undefined,
    id: ClientSessionId,
    session: SignedIn,
    sender: string,
  ) => Promise<void>;
  readonly resume: (id: ClientSessionId, now: Instant) => Promise<SignedIn | undefined>;
  readonly end: (id: ClientSessionId, now: Instant) => Promise<SignedIn | undefined>;
};

const table = "session";

const read = (sql: Sql, key: string): SignedIn | undefined => {
  try {
    return ClientSession.restore(readRow(sql, table, key));
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
};

const live = (session: SignedIn | undefined, now: Instant): SignedIn | undefined => {
  const used = session === undefined ? undefined : ClientSession.use(session, now);
  return used?.kind === "ok" ? used.value : undefined;
};

export const loadSessions = async (sql: Sql, limits: Limits = maximumRows): Promise<Sessions> => {
  const sourceKey = await loadSourceKey(sql);
  const keep = (key: string, session: SignedIn, now: Instant, source: string | null): void =>
    applyWrites(sql, [{ table, key, value: session, expires_at: ClientSession.endsAt(session) }], limits, now, source);
  return {
    establish: async (previous, id, session, sender) => {
      const replaced = previous === undefined ? undefined : await sha256(previous);
      const key = await sha256(id);
      const source = await hiddenSender(sourceKey, sender);
      sql.transaction(() => {
        if (replaced !== undefined) deleteRow(sql, table, replaced);
        keep(key, session, session.lastUsedAt, source);
      });
    },
    resume: async (id, now) => {
      const key = await sha256(id);
      return sql.transaction(() => {
        const session = live(read(sql, key), now);
        if (session === undefined) deleteRow(sql, table, key);
        else keep(key, session, now, null);
        return session;
      });
    },
    end: async (id, now) => {
      const key = await sha256(id);
      return sql.transaction(() => {
        const session = live(read(sql, key), now);
        deleteRow(sql, table, key);
        return session;
      });
    },
  };
};
