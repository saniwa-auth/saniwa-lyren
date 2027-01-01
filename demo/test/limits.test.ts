import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, test } from "node:test";
import { loadSetup, type Setup } from "../worker/src/crypto.ts";
import type { Derivation } from "../worker/src/password.ts";
import { handle, type Host } from "../worker/src/provider.ts";
import { createSchema, maximumRows, type Sql } from "../worker/src/store.ts";
import * as client from "./client.ts";
import { core, database, hashing } from "./harness.ts";

const issuer = "https://op.example";
const decoy =
  /^let decoy_salt : str := "([^"]*)"$/m.exec(
    readFileSync(new URL("../lyren/credentials.lyr", import.meta.url), "utf8"),
  )?.[1] ?? "";

let sql: Sql;
let setup: Setup;
let host: Host;
let now: number;
let computed: Derivation[];
let during: () => Promise<void>;

beforeEach(async () => {
  client.useIssuer(issuer);
  sql = database();
  createSchema(sql);
  setup = await loadSetup(sql);
  now = Date.now();
  computed = [];
  during = async () => {};
  host = {
    core,
    sql,
    setup,
    issuer,
    now: () => now,
    maximumRows,
    equal: hashing.equal,
    derive: async (input) => {
      computed.push(input);
      await during();
      return hashing.derive(input);
    },
  };
});

const from =
  (address: string): client.Send =>
  (path, init) => {
    const headers = new Headers(init?.headers);
    headers.set("cf-connecting-ip", address);
    return handle(new Request(`${issuer}${path}`, { ...init, headers }), host);
  };

const home = from("192.0.2.1");

const rows = (table: string): number =>
  Number(sql.all("SELECT COUNT(*) AS total FROM rows WHERE tbl = ?", table)[0]?.["total"]);

const attempt = async (send: client.Send, user: string, password?: string): Promise<Response> => {
  const started = await client.start(send);
  return client.login(send, started, user, started.cookie, password ?? client.passwords[user] ?? "x");
};

const statusOf = async (send: client.Send, user: string, password?: string): Promise<number> =>
  (await attempt(send, user, password)).status;

const signedIn = async (send: client.Send, user = "hanako"): Promise<string> =>
  client.sessionCookie(await attempt(send, user));

const answered = async (send: client.Send, cookie: string): Promise<string> => {
  const parameters = client.authorizationRequest(client.pkce().challenge);
  const response = await send(client.authorizePath(parameters), { redirect: "manual", headers: { cookie } });
  return /<h1>([^<]*)<\/h1>/.exec(await response.text())?.[1] ?? "code";
};

describe("the computation of a hash", () => {
  test("is the same once for a name of nobody, an empty and an oversized password", async () => {
    // Even a comparison that says yes signs nobody in.
    host = { ...host, equal: () => true };
    const cases: [string, string, boolean][] = [
      ["mallory", "lyren-hanako", true],
      ["", "", true],
      ["a".repeat(3000), "x", true],
      ["hanako", "p".repeat(257), false],
      ["hanako", "é".repeat(129), false],
    ];
    for (const [user, password, unknown] of cases) {
      computed = [];
      const response = await attempt(home, user, password);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("set-cookie"), null);
      assert.equal(computed.length, 1, user);
      assert.equal(computed[0]?.salt === decoy, unknown, user);
      assert.equal(computed[0]?.password, password.length > 128 ? "" : password);
    }
    assert.equal(rows("session"), 0);
    computed = [];
    assert.equal(await statusOf(from("192.0.2.2"), "hanako", "p".repeat(256)), 200);
    assert.equal(computed[0]?.password.length, 256);
  });

  test("is not started for a request that is not of this browser or no longer open", async () => {
    const mine = await client.start(home);
    const other = await client.start(home);
    const late = await client.start(home);
    for (const cookie of [other.cookie, ""]) assert.equal((await client.login(home, mine, "hanako", cookie)).status, 400);
    assert.equal((await client.login(home, { ...mine, request: "unknown" })).status, 400);
    assert.equal(computed.length, 0);
    assert.equal(rows("throttle"), 0);
    assert.equal((await client.login(home, mine)).status, 200);
    assert.equal((await client.login(home, mine)).status, 400);
    now += 600_000;
    assert.equal((await client.login(home, late)).status, 400);
    assert.equal(computed.length, 1);
  });

  test("a request that ends or is answered meanwhile is refused", async () => {
    const late = await client.start(home);
    during = async () => {
      now += 600_000;
    };
    assert.equal((await client.login(home, late)).status, 400);
    assert.equal(rows("session"), 0);

    const twice = await client.start(home);
    during = async () => {
      during = async () => {};
      assert.equal((await client.login(home, { ...twice })).status, 200);
    };
    assert.equal((await client.login(home, twice)).status, 400);
    assert.equal(rows("session"), 1);
  });

  test("leaves the password in no response and no row", async () => {
    const marker = "marker-password";
    const response = await attempt(home, "hanako", marker);
    const everything = `${await response.text()}${[...response.headers]}`;
    assert.ok(!everything.includes(marker));
    await signedIn(home);
    const stored = JSON.stringify(sql.all("SELECT * FROM rows"));
    for (const value of [marker, "lyren-hanako", "192.0.2.1"]) assert.ok(!stored.includes(value), value);
  });
});

describe("the limit on attempts", () => {
  test("five failures of one sender for one user, until the window ends", async () => {
    for (let i = 0; i < 5; i++) assert.equal(await statusOf(home, "hanako", "wrong"), 200);
    computed = [];
    const refused = await attempt(home, "hanako");
    assert.equal(refused.status, 429);
    assert.equal(refused.headers.get("retry-after"), "900");
    assert.equal(refused.headers.get("set-cookie"), null);
    const html = await refused.text();
    assert.ok(html.includes("Too many attempts. Wait about 15 minutes and try again."), html);
    assert.ok(!html.includes("aria-invalid"), html);
    now += 100_000;
    assert.equal((await attempt(home, "hanako")).headers.get("retry-after"), "800");
    assert.equal(computed.length, 0);
    assert.equal(await statusOf(home, "taro"), 200);
    assert.equal((await attempt(from("192.0.2.9"), "hanako")).status, 200);
    now += 800_000;
    assert.equal(await statusOf(home, "hanako"), 200);
  });

  test("the right password forgets the failures", async () => {
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < 4; i++) assert.equal(await statusOf(home, "hanako", "wrong"), 200);
      assert.equal((await attempt(home, "hanako")).headers.get("set-cookie") === null, false);
    }
  });

  test("every name of nobody is one unit", async () => {
    for (let i = 0; i < 5; i++) assert.equal(await statusOf(home, `nobody-${i}`), 200);
    assert.equal(await statusOf(home, "another"), 429);
    assert.equal(await statusOf(home, "hanako"), 200);
  });

  test("thirty attempts of one sender, successes among them", async () => {
    for (let i = 0; i < 30; i++) assert.equal(await statusOf(home, i % 2 === 0 ? "hanako" : "taro"), 200);
    computed = [];
    assert.equal(await statusOf(home, "hanako"), 429);
    assert.equal(computed.length, 0);
    assert.equal(await statusOf(from("192.0.2.9"), "hanako"), 200);
  });

  test("an IPv6 sender is its /64", async () => {
    for (let i = 0; i < 5; i++) assert.equal(await statusOf(from(`2001:db8:1:2::${i + 1}`), "hanako", "wrong"), 200);
    assert.equal(await statusOf(from("2001:db8:1:2:ffff::1"), "hanako"), 429);
    assert.equal(await statusOf(from("2001:db8:1:3::1"), "hanako"), 200);
  });

  const atOnce = async (count: number, password: string): Promise<number[]> => {
    let release = (): void => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const tabs: client.Started[] = [];
    for (let i = 0; i < count; i++) tabs.push(await client.start(home));
    during = () => held;
    const answers = tabs.map((tab) => client.login(home, tab, "hanako", tab.cookie, password));
    await new Promise((resolve) => setTimeout(resolve, 100));
    release();
    return (await Promise.all(answers)).map((response) => response.status);
  };

  test("attempts at the same time stay in the limit of a user", async () => {
    const statuses = await atOnce(12, "wrong");
    assert.equal(computed.length, 5);
    assert.equal(statuses.filter((status) => status === 429).length, 7);
  });

  test("attempts at the same time stay in the limit of a sender", async () => {
    for (let i = 0; i < 27; i++) assert.equal(await statusOf(home, "taro"), 200);
    computed = [];
    const statuses = await atOnce(5, "lyren-hanako");
    assert.equal(computed.length, 3);
    assert.equal(statuses.filter((status) => status === 429).length, 2);
  });
});

describe("the rows of one sender", () => {
  test("twenty sessions, of which the oldest goes first", async () => {
    const elsewhere = await signedIn(from("192.0.2.9"));
    const sessions: string[] = [];
    for (let i = 0; i < 22; i++) sessions.push(await signedIn(home));
    assert.equal(rows("session"), 21);
    assert.equal(await answered(home, sessions[0]!), "Sign in");
    assert.equal(await answered(home, sessions[1]!), "Sign in");
    assert.equal(await answered(home, sessions[2]!), "Allow access");
    assert.equal(await answered(home, sessions[21]!), "Allow access");
    assert.equal(await answered(home, elsewhere), "Allow access");
  });

  test("fifty requests that wait for a sign-in", async () => {
    const elsewhere = await client.start(from("192.0.2.9"));
    const first = await client.start(home);
    for (let i = 0; i < 50; i++) await client.start(home);
    assert.equal(rows("login"), 51);
    assert.equal((await client.login(home, first)).status, 400);
    assert.equal((await client.login(from("192.0.2.9"), elsewhere)).status, 200);
  });

  test("the limit of a whole table stays", async () => {
    host = { ...host, maximumRows: { ...maximumRows, throttle: 0 } };
    assert.equal(await statusOf(home, "hanako"), 503);
    assert.equal(computed.length, 0);
  });
});

describe("what an earlier version stored", () => {
  test("a table without senders gets them, and its rows are still read", async () => {
    const old = database();
    old.all(
      "CREATE TABLE rows (tbl TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, expires_at INTEGER, PRIMARY KEY (tbl, key))",
    );
    for (const row of sql.all("SELECT tbl, key, value FROM rows WHERE tbl = 'setup' AND key <> 'source_secret'")) {
      old.all("INSERT INTO rows (tbl, key, value) VALUES (?, ?, ?)", String(row["tbl"]), String(row["key"]), String(row["value"]));
    }
    old.all("INSERT INTO rows VALUES ('login', 'kept', '{}', 9999999999)");
    createSchema(old);
    createSchema(old);
    const upgraded = await loadSetup(old);
    assert.equal(upgraded.kid, setup.kid);
    assert.equal(old.all("SELECT * FROM rows WHERE tbl = 'setup' AND key = 'source_secret'").length, 1);
    assert.equal(old.all("SELECT source FROM rows WHERE key = 'kept'")[0]?.["source"], null);
    host = { ...host, sql: old, setup: upgraded };
    assert.equal((await attempt(home, "hanako")).status, 200);
  });

  test("a session without the time of its last use is no session", async () => {
    const session = await signedIn(home);
    sql.all("UPDATE rows SET value = json_remove(value, '$.used_at') WHERE tbl = 'session'");
    assert.equal(await answered(home, session), "Sign in");
  });
});
