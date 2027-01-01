import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
import pg from "pg";
import {
  authorizationCode,
  clientId,
  time,
  tokenId,
  type AuthorizationCode,
  type Parsed,
} from "../../../../../generated/typescript/exchange.ts";
import { Request } from "../../src/domain/contract.ts";
import { keepsExpiry, type Storage } from "../../src/domain/storage.ts";
import { Driver } from "../../src/driver/database.ts";

export const connections = 8;
export const trials = 200;

const required = <Value>(parsed: Parsed<Value>): Value => {
  if (parsed.kind !== "ok") throw new RangeError("invalid sample");
  return parsed.value;
};

export const client = required(clientId("client-a"));
export const now = required(time(1_000));
export const later = required(time(2_000));
export const earlier = required(time(999));
export const code = (name: string) => required(authorizationCode(name));
export const request = (token: string, at = now) => Request.of(client, required(tokenId(token)), at);
export const instant = (seconds: number) => required(time(seconds));

const config = (schema: string): pg.ClientConfig => {
  const port = process.env["SANIWA_PG_PORT"];
  assert.ok(port, "set SANIWA_PG_PORT");
  return {
    host: "127.0.0.1",
    port: Number(port),
    user: "postgres",
    database: "postgres",
    connectionTimeoutMillis: 5_000,
    options: `-c search_path=${schema} -c statement_timeout=10000`,
  };
};

export const issue = async <Record>(
  driver: Driver,
  storage: Storage<Record>,
  name: AuthorizationCode,
  expiresAt = later,
) => {
  await driver.issue(name, storage.columns(storage.encode({ client, expiresAt })));
};

export const withSchema = async <Result>(
  schema: string,
  run: (drivers: { readonly first: Driver; readonly open: () => Promise<Driver> }, admin: pg.Client) => Promise<Result>,
): Promise<Result> => {
  const admin = new pg.Client(config(schema));
  await admin.connect();
  const opened: Driver[] = [];
  const open = async () => {
    const driver = await Driver.connect(config(schema));
    opened.push(driver);
    return driver;
  };
  try {
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE; CREATE SCHEMA ${schema}`);
    const first = await open();
    await first.createTable();
    return await run({ first, open }, admin);
  } finally {
    await Promise.all(opened.map((driver) => driver.close()));
    await admin.end();
  }
};

// A share lock lets every request read and holds every write until all of them are waiting.
export const holdWrites = async <Result>(
  schema: string,
  expected: number,
  start: () => Promise<Result>,
  meanwhile = "",
): Promise<Result> => {
  const holder = new pg.Client(config(schema));
  const observer = new pg.Client(config(schema));
  await holder.connect();
  await observer.connect();
  try {
    await holder.query("BEGIN; LOCK TABLE authorization_codes IN SHARE MODE");
    const running = start();
    for (let attempt = 0; ; attempt += 1) {
      const waiting = await observer.query(
        "SELECT count(*)::int AS count FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query LIKE 'UPDATE authorization_codes%'",
      );
      const rows: readonly unknown[] = waiting.rows;
      const row = rows[0];
      assert.ok(typeof row === "object" && row !== null && "count" in row);
      if (row.count === expected) break;
      assert.ok(attempt < 5_000, "not every request reached its write");
      await sleep(1);
    }
    if (meanwhile !== "") await holder.query(meanwhile);
    await holder.query("COMMIT");
    return await running;
  } finally {
    await holder.end();
    await observer.end();
  }
};

export const race = (
  schema: string,
  gate: "gated" | "free",
  exchange: (driver: Driver, name: AuthorizationCode, token: string) => Promise<"granted" | "refused" | "pending">,
) =>
  withSchema(schema, async ({ first, open }) => {
    const drivers = [first];
    while (drivers.length < connections) drivers.push(await open());
    const winnersPerTrial = new Map<number, number>();
    for (let trial = 0; trial < trials; trial += 1) {
      const name = code(`code-${trial}`);
      await issue(first, keepsExpiry, name);
      const start = () => Promise.all(drivers.map((driver, index) => exchange(driver, name, `token-${trial}-${index}`)));
      const outcomes = gate === "gated" ? await holdWrites(schema, connections, start) : await start();
      const winners = outcomes.filter((outcome) => outcome === "granted").length;
      winnersPerTrial.set(winners, (winnersPerTrial.get(winners) ?? 0) + 1);
    }
    const distribution = Object.fromEntries(winnersPerTrial);
    console.log(`${schema}: connections=${connections} trials=${trials} winners->trials=${JSON.stringify(distribution)}`);
    return distribution;
  });
