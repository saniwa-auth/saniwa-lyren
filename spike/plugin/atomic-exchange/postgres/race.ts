import assert from "node:assert/strict";
import pg from "pg";

const CLAIM = "UPDATE codes SET used_by = $2 WHERE code = $1 AND used_by IS NULL";
const RECORD = "INSERT INTO tokens (token, code, status) VALUES ($2, $1, 'active')";
const REVOKE = "UPDATE tokens SET status = 'revoked' WHERE code = $1";
const CLAIM_AND_REVOKE_IN_ONE_STATEMENT = `
  WITH claimed AS (
    UPDATE codes SET used_by = $2 WHERE code = $1 AND used_by IS NULL RETURNING code
  ), revoked AS (
    UPDATE tokens SET status = 'revoked'
    WHERE code = $1 AND NOT EXISTS (SELECT 1 FROM claimed)
    RETURNING token
  )
  SELECT (SELECT count(*) FROM claimed)::int AS claimed,
         (SELECT count(*) FROM revoked)::int AS revoked`;

const TRIALS = 200;

type Replayed = { claimed: number; revoked: number } | { error: string };
type Replay = (db: pg.Client, code: string) => Promise<Replayed>;
type Timing = "after claim" | "after record" | "after commit";

const connect = async (): Promise<pg.Client> => {
  const client = new pg.Client({
    host: "127.0.0.1",
    port: Number(process.env.SANIWA_PG_PORT),
    user: "postgres",
    database: "postgres",
    statement_timeout: 10_000,
  });
  await client.connect();
  return client;
};

const exchange = await connect();
const replayer = await connect();
const observer = await connect();

const pid = async (db: pg.Client): Promise<number> =>
  (await db.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
const exchangePid = await pid(exchange);
const replayerPid = await pid(replayer);

await observer.query(`
  CREATE TABLE codes (code TEXT PRIMARY KEY, used_by TEXT);
  CREATE TABLE tokens (token TEXT PRIMARY KEY, code TEXT NOT NULL, status TEXT NOT NULL)`);

let issued = 0;
const issue = async (): Promise<string> => {
  issued += 1;
  const code = `code-${issued}`;
  await observer.query("INSERT INTO codes (code) VALUES ($1)", [code]);
  return code;
};

const stateOf = async (code: string) => ({
  usedBy: (await observer.query("SELECT used_by FROM codes WHERE code = $1", [code])).rows[0]
    .used_by as string | null,
  tokens: (await observer.query("SELECT status FROM tokens WHERE code = $1", [code])).rows.map(
    (row) => row.status as string,
  ),
});

const affected = async (db: pg.Client, sql: string, values: string[]): Promise<number> =>
  (await db.query(sql, values)).rowCount ?? 0;

const separateStatements: Replay = async (db, code) => {
  const claimed = await affected(db, CLAIM, [code, `replay-${code}`]);
  return { claimed, revoked: claimed === 0 ? await affected(db, REVOKE, [code]) : 0 };
};

const oneStatement: Replay = async (db, code) =>
  (await db.query(CLAIM_AND_REVOKE_IN_ONE_STATEMENT, [code, `replay-${code}`])).rows[0];

const errorCode = (error: unknown): string => {
  if (error instanceof pg.DatabaseError && error.code !== undefined) return error.code;
  throw error;
};

const inTransaction =
  (isolation: "READ COMMITTED" | "REPEATABLE READ", replay: Replay): Replay =>
  async (db, code) => {
    await db.query(`BEGIN ISOLATION LEVEL ${isolation}`);
    try {
      const result = await replay(db, code);
      await db.query("COMMIT");
      return result;
    } catch (error) {
      await db.query("ROLLBACK");
      return { error: errorCode(error) };
    }
  };

const waitUntilBlocked = async (): Promise<void> => {
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    const { rows } = await observer.query(
      "SELECT $2::int = ANY(pg_blocking_pids($1::int)) AS blocked",
      [replayerPid, exchangePid],
    );
    if (rows[0].blocked) return;
  }
  throw new Error("the replay never waited for the exchange");
};

const splitExchange = async (replay: Replay) => {
  const code = await issue();
  assert.equal(await affected(exchange, CLAIM, [code, `exchange-${code}`]), 1);
  const replayed = await replay(replayer, code);
  await exchange.query(RECORD, [code, `exchange-${code}`]);
  return { replayed, waited: false, final: await stateOf(code) };
};

const joinedExchange = async (replay: Replay, timing: Timing) => {
  const code = await issue();
  let pending: Promise<Replayed> | undefined;
  const arrive = async (at: Timing) => {
    if (at !== timing) return;
    pending = replay(replayer, code);
    await waitUntilBlocked();
  };
  await exchange.query("BEGIN ISOLATION LEVEL READ COMMITTED");
  assert.equal(await affected(exchange, CLAIM, [code, `exchange-${code}`]), 1);
  await arrive("after claim");
  await exchange.query(RECORD, [code, `exchange-${code}`]);
  await arrive("after record");
  await exchange.query("COMMIT");
  const replayed = await (pending ?? replay(replayer, code));
  return { replayed, waited: pending !== undefined, final: await stateOf(code) };
};

const snapshotBeforeCommit = async () => {
  const code = await issue();
  await exchange.query("BEGIN");
  await exchange.query(CLAIM, [code, `exchange-${code}`]);
  await exchange.query(RECORD, [code, `exchange-${code}`]);
  await replayer.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
  await replayer.query("SELECT used_by FROM codes WHERE code = $1", [code]);
  await exchange.query("COMMIT");
  let replayed: Replayed;
  try {
    replayed = await separateStatements(replayer, code);
    await replayer.query("COMMIT");
  } catch (error) {
    await replayer.query("ROLLBACK");
    replayed = { error: errorCode(error) };
  }
  return { replayed, waited: false, final: await stateOf(code) };
};

type Outcome = Awaited<ReturnType<typeof joinedExchange>>;

const report = (method: string, outcome: Outcome) => {
  console.log(`${method} | ${JSON.stringify(outcome)}`);
};

const active = { tokens: ["active"] };
const revoked = { tokens: ["revoked"] };
const expect = (outcome: Outcome, tokens: { tokens: string[] }) =>
  assert.deepEqual(outcome.final.tokens, tokens.tokens);

const split = await splitExchange(separateStatements);
report("1 split, replay between claim and record", split);
expect(split, active);

const timings: Timing[] = ["after claim", "after record", "after commit"];

for (const timing of timings) {
  for (const [form, replay] of [
    ["autocommit", separateStatements],
    ["in a transaction", inTransaction("READ COMMITTED", separateStatements)],
  ] as const) {
    const outcome = await joinedExchange(replay, timing);
    report(`2 one transaction, replay ${form} ${timing}`, outcome);
    expect(outcome, revoked);
  }
}

for (const timing of timings) {
  const outcome = await joinedExchange(oneStatement, timing);
  report(`3 one transaction, single-statement replay ${timing}`, outcome);
  expect(outcome, timing === "after commit" ? revoked : active);
}

for (const [form, statements] of [
  ["two statements", separateStatements],
  ["single statement", oneStatement],
] as const) {
  const replay = inTransaction("REPEATABLE READ", statements);
  for (const timing of timings) {
    const outcome = await joinedExchange(replay, timing);
    report(`4 REPEATABLE READ replay, ${form}, ${timing}`, outcome);
    if (timing === "after commit") {
      expect(outcome, revoked);
      continue;
    }
    assert.deepEqual(outcome.replayed, { error: "40001" });
    expect(outcome, active);
    const code = `code-${issued}`;
    const retried = await replay(replayer, code);
    const after = { replayed: retried, waited: false, final: await stateOf(code) };
    report(`4 REPEATABLE READ replay, ${form}, ${timing}, retried`, after);
    expect(after, revoked);
  }
}

const early = await snapshotBeforeCommit();
report("4 REPEATABLE READ replay, snapshot before commit, update after commit", early);
assert.deepEqual(early.replayed, { error: "40001" });
expect(early, active);

const present = async (db: pg.Client, code: string, token: string, atomic: boolean) => {
  if (atomic) await db.query("BEGIN ISOLATION LEVEL READ COMMITTED");
  const claimed = await affected(db, CLAIM, [code, token]);
  let revokedRows = 0;
  if (claimed === 1) await db.query(RECORD, [code, token]);
  else revokedRows = await affected(db, REVOKE, [code]);
  if (atomic) await db.query("COMMIT");
  return { claimed, revokedRows };
};

const unsynchronised = async (atomic: boolean) => {
  const counts: Record<string, number> = {};
  let stayedActive = 0;
  for (let trial = 0; trial < TRIALS; trial += 1) {
    const code = await issue();
    const clients = trial % 2 === 0 ? [exchange, replayer] : [replayer, exchange];
    const results = await Promise.all(
      clients.map((db, index) => present(db, code, `${index}-${code}`, atomic)),
    );
    const { tokens } = await stateOf(code);
    assert.equal(results.filter((result) => result.claimed === 1).length, 1);
    assert.equal(tokens.length, 1);
    const loser = results.find((result) => result.claimed === 0);
    const key = `replay revoked ${loser?.revokedRows} row(s), token ${tokens[0]}`;
    counts[key] = (counts[key] ?? 0) + 1;
    if (tokens[0] === "active") stayedActive += 1;
  }
  return { trials: TRIALS, stayedActive, counts };
};

const splitRuns = await unsynchronised(false);
console.log(`unsynchronised split | ${JSON.stringify(splitRuns)}`);
const joinedRuns = await unsynchronised(true);
console.log(`unsynchronised one transaction | ${JSON.stringify(joinedRuns)}`);
assert.equal(joinedRuns.stayedActive, 0);

console.log((await observer.query("SHOW server_version")).rows[0]);
await Promise.all([exchange.end(), replayer.end(), observer.end()]);
console.log("OK");
