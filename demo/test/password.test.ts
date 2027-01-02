import assert from "node:assert/strict";
import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { loadSetup } from "../worker/plugins/keys.ts";
import { derive } from "../worker/plugins/password.ts";
import { handle, type Host } from "../worker/app/provider/provider.ts";
import { createSchema, maximumRows } from "../worker/plugins/store.ts";
import * as client from "./client.ts";
import { core, database, hashing } from "./harness.ts";

const source = (name: string): string => readFileSync(new URL(`../lyren/${name}.lyr`, import.meta.url), "utf8");
const text = (file: string, name: string): string =>
  new RegExp(`^let (?:\\{pub\\} )?${name}\\s*: str := "([^"]*)"$`, "m").exec(file)?.[1] ?? "";
const figure = (file: string, name: string): number =>
  Number(new RegExp(`^let ${name}\\s*: i64 := (\\d+)$`, "m").exec(file)?.[1]);

const records = source("credentials");
const parameters = {
  n: figure(records, "work_factor"),
  r: figure(records, "block_size"),
  p: figure(records, "parallelism"),
  length: 32,
};

const matches = (user: string, password: string): boolean =>
  timingSafeEqual(
    derive({ ...parameters, password, salt: text(records, `${user}_salt`) }),
    Buffer.from(text(records, `${user}_hash`), "base64url"),
  );

describe("the records that passwords are checked against", () => {
  test("they are scrypt with a salt for each and no password", () => {
    assert.deepEqual(parameters, { n: 2 ** 14, r: 8, p: 5, length: 32 });
    const salts = ["hanako", "taro", "decoy"].map((user) => text(records, `${user}_salt`));
    assert.equal(new Set(salts).size, 3);
    for (const salt of salts) assert.equal(Buffer.from(salt, "base64url").length, 16);
    assert.ok(!records.includes("lyren-"));
    for (const name of ["main", "shared", "signin", "authorize", "login", "session"]) {
      assert.ok(!source(name).includes("lyren-hanako") && !source(name).includes("lyren-taro"), name);
    }
  });

  test("they are of the passwords that the screen shows", () => {
    const registry = source("registry");
    for (const user of ["hanako", "taro"]) {
      const shown = text(registry, `${user}_password`);
      assert.equal(shown, client.passwords[user]);
      assert.ok(matches(user, shown), user);
      assert.ok(!matches(user, `${shown} `), user);
      assert.ok(!matches("decoy", shown), user);
    }
  });

  test("a sign-in with the hash computed anew for each attempt", async () => {
    const issuer = "https://op.example";
    const sql = database();
    createSchema(sql);
    const host: Host = {
      core,
      sql,
      setup: await loadSetup(sql),
      issuer,
      now: Date.now,
      maximumRows,
      codes: hashing.codes,
      derive: async (input) => derive(input),
      equal: timingSafeEqual,
    };
    client.useIssuer(issuer);
    const send: client.Send = (path, init) => handle(new Request(`${issuer}${path}`, init), host);
    const started = await client.start(send);
    const wrong = await client.login(send, started, "hanako", started.cookie, "lyren-taro");
    assert.equal(wrong.status, 200);
    assert.equal(wrong.headers.get("set-cookie"), null);
    const right = await client.login(send, started);
    assert.equal(right.status, 200);
    assert.match(right.headers.get("set-cookie") ?? "", /^__Host-lyren_session=/);
  });
});
