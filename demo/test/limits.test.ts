import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, test } from "node:test";
import { loadSetup, type Setup } from "../worker/plugins/keys.ts";
import type { Derivation } from "../worker/plugins/password.ts";
import { handle, type Host } from "../worker/app/provider/provider.ts";
import { createSchema, maximumRows, type Sql } from "../worker/plugins/store.ts";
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
    codes: hashing.codes,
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
    // The consent screen is waiting, so the sign-in that was sent twice is checked again.
    assert.equal((await client.login(home, mine)).status, 200);
    assert.equal((await client.consent(home, mine)).status, 303);
    assert.equal((await client.login(home, mine)).status, 400);
    now += 600_000;
    assert.equal((await client.login(home, late)).status, 400);
    assert.equal(computed.length, 2);
  });

  test("a request that ends or is answered meanwhile is refused", async () => {
    const late = await client.start(home);
    during = async () => {
      now += 600_000;
    };
    assert.equal((await client.login(home, late)).status, 400);
    assert.equal(rows("session"), 0);

  });

  // Each request is let go only when all of them are computing, in the order they were sent.
  const together = async (started: client.Started, sent: [string, string][]) => {
    let release = (): void => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    during = () => held;
    const before = computed.length;
    const tabs: client.Started[] = [];
    const answers: Promise<Response>[] = [];
    for (const [user, password] of sent) {
      const tab = { ...started };
      tabs.push(tab);
      answers.push(client.login(home, tab, user, tab.cookie, password));
      while (computed.length < before + answers.length) await new Promise((resolve) => setTimeout(resolve, 5));
    }
    release();
    const responses = await Promise.all(answers);
    during = async () => {};
    return { tabs, responses };
  };

  test("the same sign-in sent twice shows the consent screen twice, and allowing it gives a code", async () => {
    const started = await client.start(home);
    const right: [string, string] = ["hanako", "lyren-hanako"];
    const { tabs, responses } = await together(started, [right, right]);
    for (const response of responses) {
      assert.equal(response.status, 200);
      assert.match(await response.text(), /<h1>Allow access<\/h1>/);
    }
    const [first, second] = responses.map(client.sessionCookie);
    assert.notEqual(first, second);
    const allowed = await client.consent(home, tabs[1]!);
    assert.equal(allowed.status, 303);
    assert.ok(client.location(allowed).searchParams.has("code"));
  });

  test("a second sign-in of another user, or with a wrong password, changes nothing", async () => {
    for (const other of [["taro", "lyren-taro"], ["hanako", "wrong"]] as [string, string][]) {
      const started = await client.start(home);
      const { tabs, responses } = await together(started, [["hanako", "lyren-hanako"], other]);
      assert.deepEqual(
        responses.map((response) => response.status),
        [200, 400],
      );
      assert.equal(responses[1]?.headers.get("set-cookie"), null);
      const allowed = await client.consent(home, tabs[0]!);
      assert.equal(allowed.status, 303);
      assert.ok(client.location(allowed).searchParams.has("code"));
    }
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

  test("a hundred attempts of one sender, successes among them", async () => {
    for (let i = 0; i < 100; i++) assert.equal(await statusOf(home, i % 2 === 0 ? "hanako" : "taro"), 200);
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
    for (let i = 0; i < 97; i++) assert.equal(await statusOf(home, "taro"), 200);
    computed = [];
    const statuses = await atOnce(5, "lyren-hanako");
    assert.equal(computed.length, 3);
    assert.equal(statuses.filter((status) => status === 429).length, 2);
  });
});

describe("a hash that could not be computed", () => {
  const tallies = (): unknown[] =>
    sql.all("SELECT value FROM rows WHERE tbl = 'throttle' ORDER BY rowid").map((row) => JSON.parse(String(row["value"])).attempts);

  const broken = async (): Promise<void> => {
    throw new Error("the object is gone");
  };

  test("answers 500 and counts as no failure of the pair", async () => {
    during = broken;
    for (let i = 0; i < 8; i++) {
      const response = await attempt(home, "hanako");
      assert.equal(response.status, 500);
      assert.equal(response.headers.get("set-cookie"), null);
    }
    // The sender keeps its attempts, so a hash that fails cannot be asked for without end.
    assert.deepEqual(tallies(), [8, 0]);
    during = async () => {};
    for (let i = 0; i < 5; i++) assert.equal(await statusOf(home, "hanako", "wrong"), 200);
    assert.equal(await statusOf(home, "hanako"), 429);
  });

  test("keeps the attempts that others made meanwhile", async () => {
    assert.equal(await statusOf(home, "hanako", "wrong"), 200);
    during = async () => {
      during = async () => {};
      assert.equal(await statusOf(home, "hanako", "wrong"), 200);
      await broken();
    };
    assert.equal(await statusOf(home, "hanako"), 500);
    assert.deepEqual(tallies(), [3, 2]);
  });

  test("takes nothing from a window that came later", async () => {
    during = async () => {
      during = async () => {};
      now += 900_000;
      assert.equal(await statusOf(home, "hanako", "wrong"), 200);
      await broken();
    };
    assert.equal(await statusOf(home, "hanako"), 500);
    assert.deepEqual(tallies(), [1, 1]);
  });

  test("takes nothing from a pair that the right password has cleared", async () => {
    during = async () => {
      during = async () => {};
      assert.equal(await statusOf(home, "hanako"), 200);
      assert.equal(await statusOf(home, "hanako", "wrong"), 200);
      await broken();
    };
    assert.equal(await statusOf(home, "hanako"), 500);
    assert.deepEqual(tallies(), [3, 1]);
  });
});

describe("the rows of the limit", () => {
  const second = (): number => Math.floor(now / 1000);

  // The source comes before the pair, in the order that a first attempt writes them.
  const stored = (): unknown[] =>
    sql
      .all("SELECT value, expires_at FROM rows WHERE tbl = 'throttle' ORDER BY rowid")
      .map((row) => ({ value: String(row["value"]), expires_at: Number(row["expires_at"]) }));

  const counted = (attempts: number, until: number, round: number) => ({
    value: JSON.stringify({ attempts, until, round }),
    expires_at: until,
  });

  const keys = (): string[] =>
    sql.all("SELECT key FROM rows WHERE tbl = 'throttle' ORDER BY rowid").map((row) => String(row["key"]));

  const put = (key: string | undefined, value: string, until: number): void => {
    sql.all("UPDATE rows SET value = ?, expires_at = ? WHERE tbl = 'throttle' AND key = ?", value, until, key ?? "");
  };

  const set = (key: string | undefined, attempts: number, until: number, round = 0): void =>
    put(key, JSON.stringify({ attempts, until, round }), until);

  const refusedFor = async (user: string): Promise<string | null> => {
    const response = await attempt(home, user);
    assert.equal(response.status, 429);
    return response.headers.get("retry-after");
  };

  test("a window that ends at this second starts again and keeps its round", async () => {
    const end = second() + 900;
    assert.equal(await statusOf(home, "hanako"), 200);
    assert.deepEqual(stored(), [counted(1, end, 0), counted(0, end, 1)]);
    assert.equal(await statusOf(home, "hanako", "wrong"), 200);
    now += 899_000;
    assert.equal(await statusOf(home, "hanako", "wrong"), 200);
    assert.deepEqual(stored(), [counted(3, end, 0), counted(2, end, 1)]);
    // A screen opened at the end would first sweep the rows, and their round with them.
    const started = await client.start(home);
    now += 1000;
    assert.equal(second(), end);
    assert.equal((await client.login(home, started, "hanako", started.cookie, "wrong")).status, 200);
    assert.deepEqual(stored(), [counted(1, end + 900, 0), counted(1, end + 900, 1)]);
  });

  test("a refused attempt changes neither row", async () => {
    const end = second() + 900;
    assert.equal(await statusOf(home, "hanako", "wrong"), 200);
    const [source, pair] = keys();
    set(pair, 5, end);
    assert.equal(await refusedFor("hanako"), "900");
    assert.deepEqual(stored(), [counted(1, end, 0), counted(5, end, 0)]);
    set(source, 100, end);
    set(pair, 1, end);
    assert.equal(await refusedFor("hanako"), "900");
    assert.equal(await refusedFor("taro"), "900");
    assert.deepEqual(stored(), [counted(100, end, 0), counted(1, end, 0)]);
  });

  test("when both are at the limit, the wait is that of the source", async () => {
    assert.equal(await statusOf(home, "hanako", "wrong"), 200);
    const [source, pair] = keys();
    for (const [ofSource, ofPair] of [[300, 700], [700, 300]] as const) {
      set(source, 100, second() + ofSource);
      set(pair, 5, second() + ofPair);
      assert.equal(await refusedFor("hanako"), `${ofSource}`);
      assert.deepEqual(stored(), [counted(100, second() + ofSource, 0), counted(5, second() + ofPair, 0)]);
    }
  });

  test("a row that cannot be read is no record", async () => {
    const end = second() + 900;
    assert.equal(await statusOf(home, "hanako", "wrong"), 200);
    const [source, pair] = keys();
    const unreadable = [
      {},
      null,
      5,
      "text",
      [],
      { attempts: "100", until: end, round: 3 },
      { until: end, round: 3 },
      { attempts: 100, round: 3 },
      { attempts: 100, until: end },
      { attempts: 100, until: `${end}`, round: 3 },
      { attempts: 100, until: end, round: "3" },
      { attempts: 100, until: 0, round: 3 },
      { attempts: 100, until: 100_000_000_000, round: 3 },
    ];
    for (const value of unreadable) {
      for (const key of [source, pair]) put(key, JSON.stringify(value), end);
      assert.equal(await statusOf(home, "hanako", "wrong"), 200, JSON.stringify(value));
      assert.deepEqual(stored(), [counted(1, end, 0), counted(1, end, 0)], JSON.stringify(value));
    }
  });

  test("a count below one starts a window and keeps the round, and one over the limit refuses", async () => {
    const end = second() + 900;
    assert.equal(await statusOf(home, "hanako", "wrong"), 200);
    const [, pair] = keys();
    for (const attempts of [0, -3]) {
      set(pair, attempts, second() + 100, 7);
      assert.equal(await statusOf(home, "hanako", "wrong"), 200);
      assert.deepEqual(stored()[1], counted(1, end, 7));
    }
    set(pair, 1_000_000, second() + 100, 7);
    assert.equal(await refusedFor("hanako"), "100");
  });

  test("a return to rows that have left the table writes nothing", async () => {
    during = async () => {
      sql.all("DELETE FROM rows WHERE tbl = 'throttle'");
      throw new Error("the object is gone");
    };
    assert.equal(await statusOf(home, "hanako"), 500);
    assert.deepEqual(stored(), []);
    during = async () => {
      sql.all("DELETE FROM rows WHERE tbl = 'throttle' AND key = ?", keys()[1] ?? "");
      throw new Error("the object is gone");
    };
    assert.equal(await statusOf(home, "hanako"), 500);
    assert.deepEqual(stored(), [counted(1, second() + 900, 0)]);
  });

  test("the right password of a pair whose row has left the table leaves a record that has ended", async () => {
    during = async () => {
      sql.all("DELETE FROM rows WHERE tbl = 'throttle'");
    };
    assert.equal(await statusOf(home, "hanako"), 200);
    assert.deepEqual(stored(), [counted(0, second(), 0)]);
  });

  test("the right password of another user than the expected one forgets the failures too", async () => {
    const end = second() + 900;
    const started = await client.start(home);
    assert.equal((await client.login(home, started, "hanako", started.cookie, "wrong")).status, 200);
    sql.all("UPDATE rows SET value = json_set(value, '$.expected', 'taro') WHERE tbl = 'login'");
    const response = await client.login(home, started, "hanako");
    assert.equal(client.location(response).searchParams.get("error"), "login_required");
    assert.deepEqual(stored(), [counted(2, end, 0), counted(0, end, 1)]);
  });

  test("a round below zero is read as zero, and the limit still holds", async () => {
    const end = second() + 900;
    assert.equal(await statusOf(home, "hanako", "wrong"), 200);
    const [, pair] = keys();
    set(pair, 1, end, -3);
    for (let attempts = 2; attempts <= 5; attempts++) {
      assert.equal(await statusOf(home, "hanako", "wrong"), 200);
      assert.deepEqual(stored()[1], counted(attempts, end, 0));
    }
    assert.equal(await refusedFor("hanako"), "900");
    set(pair, 1, end, -3);
    assert.equal(await statusOf(home, "hanako"), 200);
    assert.deepEqual(stored()[1], counted(0, end, 1));
  });

  test("a failed hash gives the attempt back while the row of the sign-in is broken", async () => {
    const end = second() + 900;
    during = async () => {
      sql.all("UPDATE rows SET value = '{' WHERE tbl = 'login'");
      throw new Error("the object is gone");
    };
    assert.equal(await statusOf(home, "hanako"), 500);
    assert.deepEqual(stored(), [counted(1, end, 0), counted(0, end, 0)]);
  });

  test("a failed hash gives the attempt back while the row of the source is broken, and the next attempt is refused", async () => {
    const end = second() + 900;
    during = async () => {
      put(keys()[0], "{", end);
      throw new Error("the object is gone");
    };
    assert.equal(await statusOf(home, "hanako"), 500);
    assert.deepEqual(stored(), [{ value: "{", expires_at: end }, counted(0, end, 0)]);
    computed = [];
    during = async () => {};
    assert.equal(await statusOf(home, "hanako"), 500);
    assert.equal(computed.length, 0);
  });

  test("an attempt whose window would end at the bound of a time is refused before the hash", async () => {
    now = (100_000_000_000 - 901) * 1000;
    assert.equal(await statusOf(home, "hanako", "wrong"), 200);
    assert.deepEqual(stored(), [counted(1, 99_999_999_999, 0), counted(1, 99_999_999_999, 0)]);
    sql.all("DELETE FROM rows WHERE tbl = 'throttle'");
    computed = [];
    now += 1000;
    assert.equal(await statusOf(home, "hanako"), 500);
    assert.equal(computed.length, 0);
    assert.deepEqual(stored(), []);
  });
});

describe("the rows that anyone can add", () => {
  const site = (index: number): client.Send => from(`2001:db8:1:${index.toString(16)}::1`);

  test("many /64s of one /48 fill the tables, and another sender keeps its rows and signs in", async () => {
    host = { ...host, maximumRows: { ...maximumRows, login: 6, session: 6, throttle: 8 } };
    const mine = await signedIn(home);
    const waiting = await client.start(home);
    for (let i = 0; i < 40; i++) assert.equal(await statusOf(site(i), "hanako"), 200);
    for (const [table, limit] of [["login", 6], ["session", 6], ["throttle", 8]] as const) {
      assert.ok(rows(table) <= limit, table);
    }
    assert.equal((await client.login(home, waiting)).status, 200);
    assert.equal(await answered(home, mine), "Allow access");
    assert.equal(await statusOf(home, "taro"), 200);
  });

  test("below the limit, many sign-ins of one sender remove nothing", async () => {
    const sessions: string[] = [];
    for (let i = 0; i < 60; i++) sessions.push(await signedIn(home));
    assert.equal(rows("session"), 60);
    assert.equal(rows("login"), 60);
    assert.equal(await answered(home, sessions[0]!), "Allow access");
  });

  test("ended sessions go first, then the least lately used", async () => {
    host = { ...host, maximumRows: { ...maximumRows, session: 3 } };
    const used = await signedIn(home);
    now += 10_000;
    const idle = await signedIn(home);
    now += 10_000;
    const ended = await signedIn(home);
    now += 10_000;
    assert.equal(await answered(home, used), "Allow access");
    const started = await client.start(home);
    const fourth = client.sessionCookie(
      await client.login(home, started, "hanako", `${started.cookie}; ${ended}`),
    );
    assert.equal(rows("session"), 3);
    const fifth = await signedIn(home);
    const found: string[] = [];
    for (const session of [used, idle, ended, fourth, fifth]) found.push(await answered(home, session));
    assert.deepEqual(found, ["Allow access", "Sign in", "Sign in", "Allow access", "Allow access"]);
  });

  test("a sender is told apart by its site, and no address is kept", async () => {
    await signedIn(from("2001:db8:1:2::1"));
    await signedIn(from("2001:db8:1:3::1"));
    await signedIn(from("2001:db8:2:2::1"));
    const senders = sql.all("SELECT source FROM rows WHERE tbl = 'session' ORDER BY rowid").map((row) => String(row["source"]));
    assert.equal(senders[0], senders[1]);
    assert.notEqual(senders[0], senders[2]);
    assert.ok(senders.every((sender) => /^[\w-]{43}$/.test(sender)));
  });

  test("the limit of a table that has no rows to give up stays", async () => {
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
