export type Sql = {
  readonly all: (query: string, ...bindings: (string | number | null)[]) => Record<string, unknown>[];
  readonly transaction: <T>(run: () => T) => T;
};

export type Write = {
  readonly table: string;
  readonly key: string;
  readonly value: unknown;
  readonly expires_at: number;
};

export type Limits = {
  readonly login: number;
  readonly code: number;
  readonly token: number;
  readonly session: number;
  readonly throttle: number;
  readonly logout: number;
};

// Each table has its own limit, so that requests before a sign-in cannot stop an exchange.
export const maximumRows: Limits = { login: 10_000, code: 10_000, token: 10_000, session: 10_000, throttle: 10_000, logout: 10_000 };

// Rows that anyone can add before a sign-in. A full table makes room, so that no sender locks out the others.
const shared: ReadonlySet<string> = new Set(["login", "session", "throttle", "logout"]);

const limited = (limits: Limits, table: string): table is keyof Limits => Object.hasOwn(limits, table);

export class StoreFull extends Error {}

const shortestSweepDelay = 60_000;

// Rows end at every second under load, and one alarm for each would wake the object as often.
export const sweepTime = (nextExpirySeconds: number, nowMilliseconds: number): number =>
  Math.max(nextExpirySeconds * 1000, nowMilliseconds + shortestSweepDelay);

export const createSchema = (sql: Sql): void => {
  sql.all(
    "CREATE TABLE IF NOT EXISTS rows (tbl TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, expires_at INTEGER, PRIMARY KEY (tbl, key))",
  );
  sql.all("CREATE INDEX IF NOT EXISTS rows_expiry ON rows (expires_at)");
  // The table of a deployed object has no such column yet.
  if (!sql.all("PRAGMA table_info(rows)").some((column) => column["name"] === "source")) {
    sql.all("ALTER TABLE rows ADD COLUMN source TEXT");
  }
};

export const readRow = (sql: Sql, table: string, key: string): unknown => {
  const [row] = sql.all("SELECT value FROM rows WHERE tbl = ? AND key = ?", table, key);
  return row === undefined ? null : JSON.parse(String(row["value"]));
};

const count = (sql: Sql, table: string): number =>
  Number(sql.all("SELECT COUNT(*) AS total FROM rows WHERE tbl = ?", table)[0]?.["total"]);

// Half of the rows of the sender that holds the most, those that end first.
const makeRoom = (sql: Sql, table: string): void => {
  const [most] = sql.all(
    "SELECT source, COUNT(*) AS total FROM rows WHERE tbl = ? GROUP BY source ORDER BY total DESC LIMIT 1",
    table,
  );
  if (most === undefined) return;
  const source = most["source"] === null ? null : String(most["source"]);
  sql.all(
    "DELETE FROM rows WHERE rowid IN (SELECT rowid FROM rows WHERE tbl = ? AND source IS ? ORDER BY expires_at, rowid LIMIT ?)",
    table,
    source,
    Math.max(1, Math.floor(Number(most["total"]) / 2)),
  );
};

export const deleteRow = (sql: Sql, table: string, key: string): void => {
  sql.all("DELETE FROM rows WHERE tbl = ? AND key = ?", table, key);
};

// Must run in a transaction, so that going over a limit writes nothing.
export const applyWrites = (
  sql: Sql,
  writes: readonly Write[],
  limits: Limits,
  now: number,
  source: string | null = null,
): void => {
  if (writes.length === 0) return;
  deleteExpired(sql, now);
  for (const write of writes) {
    if (!limited(limits, write.table)) throw new Error("a write to a table without a limit");
    const [kept] = sql.all("SELECT 1 FROM rows WHERE tbl = ? AND key = ?", write.table, write.key);
    if (kept === undefined && count(sql, write.table) >= limits[write.table]) {
      if (shared.has(write.table)) makeRoom(sql, write.table);
      if (count(sql, write.table) >= limits[write.table]) throw new StoreFull();
    }
    sql.all(
      "INSERT INTO rows (tbl, key, value, expires_at, source) VALUES (?, ?, ?, ?, ?) ON CONFLICT (tbl, key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at",
      write.table,
      write.key,
      JSON.stringify(write.value),
      write.expires_at,
      source,
    );
  }
};

export const deleteExpired = (sql: Sql, now: number): void => {
  sql.all("DELETE FROM rows WHERE expires_at <= ?", now);
};

export const nextExpiry = (sql: Sql): number | undefined => {
  const [row] = sql.all("SELECT MIN(expires_at) AS next FROM rows");
  const next = row?.["next"];
  return typeof next === "number" ? next : undefined;
};
