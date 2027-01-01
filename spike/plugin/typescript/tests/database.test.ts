import assert from "node:assert/strict";
import { test } from "node:test";
import { admit, type Admitted } from "../src/domain/admission.ts";
import type { LoosePlugin, Plugin, Request } from "../src/domain/contract.ts";
import { conditionalUpdate } from "../src/domain/plugins/conditional-update.ts";
import { readThenWrite } from "../src/domain/plugins/read-then-write.ts";
import { resetAtOneTime } from "../src/domain/plugins/reset-at-one-time.ts";
import { resetThenClaim } from "../src/domain/plugins/reset-then-claim.ts";
import { retryCache } from "../src/domain/plugins/retry-cache.ts";
import { constantExpiry, dropsExpiry, keepsExpiry, type Storage } from "../src/domain/storage.ts";
import { CorruptRow, UnearnedSuccess, type Driver } from "../src/driver/database.ts";
import {
  client,
  code,
  earlier,
  holdWrites,
  instant,
  issue,
  later,
  race,
  request,
  trials,
  withSchema,
} from "./support/database.ts";

const admitted = <Record, State>(plugin: Plugin<Record, State>): Admitted<Plugin<Record, State>> => {
  const admission = admit(plugin, "accept_unverified");
  assert.equal(admission.kind, "admitted");
  if (admission.kind !== "admitted") throw new Error("rejected");
  return admission.admitted;
};

const strict = async <Record, State>(
  driver: Driver,
  plugin: Admitted<Plugin<Record, State>>,
  name: ReturnType<typeof code>,
  exchange: Request,
) => {
  const answer = await driver.exchange(plugin, name, exchange);
  return answer.kind === "refused" ? answer.refusal : answer.kind;
};

const raceStrict = (schema: string, gate: "gated" | "free") => {
  const connected = admitted(conditionalUpdate(keepsExpiry));
  return race(schema, gate, async (driver, name, token) => (await driver.exchange(connected, name, request(token))).kind);
};

const raceLoose = <Record, State>(schema: string, gate: "gated" | "free", plugin: LoosePlugin<Record, State>) =>
  race(schema, gate, async (driver, name, token) => (await driver.exchangeLoose(plugin, name, request(token))).kind);

test("the correct plugin has one winner when every request reads first", async () => {
  const winners = await raceStrict("correct_gated", "gated");
  assert.deepEqual(winners, { 1: trials });
});

test("the correct plugin has one winner without a gate", async () => {
  const winners = await raceStrict("correct_free", "free");
  assert.deepEqual(winners, { 1: trials });
});

test("read then write has many winners when every request reads first", async () => {
  const winners = await raceLoose("naive_gated", "gated", readThenWrite(keepsExpiry));
  assert.ok(Object.keys(winners).every((count) => Number(count) >= 2));
});

// Reports how often the race shows up by chance, so it asserts only that someone wins.
test("read then write without a gate is measured", async () => {
  const winners = await raceLoose("naive_free", "free", readThenWrite(keepsExpiry));
  assert.ok(!("0" in winners));
});

const exchangeExpired = <Record>(schema: string, storage: Storage<Record>) =>
  withSchema(schema, async ({ first }) => {
    await issue(first, storage, code("expired"), earlier);
    const outcome = await strict(first, admitted(conditionalUpdate(storage)), code("expired"), request("token"));
    console.log(`${schema}: expired code -> ${outcome}`);
    return outcome;
  });

test("a kept deadline refuses an expired code", async () => {
  assert.equal(await exchangeExpired("expiry_kept", keepsExpiry), "expired");
});

test("a dropped deadline accepts an expired code", async () => {
  assert.equal(await exchangeExpired("expiry_dropped", dropsExpiry), "granted");
});

test("a constant deadline accepts an expired code", async () => {
  assert.equal(await exchangeExpired("expiry_constant", constantExpiry), "granted");
});

test("a NOT NULL column stops a missing value but not a constant", () =>
  withSchema("expiry_required", async ({ first }, admin) => {
    await admin.query("ALTER TABLE authorization_codes ALTER COLUMN expires_at SET NOT NULL");
    await assert.rejects(issue(first, dropsExpiry, code("dropped"), earlier), (error: Error) => {
      console.log(`expiry_required: dropped -> ${error.message}`);
      return error.message.includes("not-null constraint");
    });
    await issue(first, constantExpiry, code("constant"), earlier);
    const plugin = admitted(conditionalUpdate(constantExpiry));
    assert.equal(await strict(first, plugin, code("constant"), request("token")), "granted");
  }));

test("reset then claim wins twice without any concurrency", () =>
  withSchema("reset", async ({ first }) => {
    await issue(first, keepsExpiry, code("once"), later);
    const plugin = admitted(resetThenClaim(keepsExpiry));
    assert.equal(await strict(first, plugin, code("once"), request("first")), "granted");
    assert.equal(await strict(first, plugin, code("once"), request("second")), "granted");
  }));

test("the violation outside the samples reissues a used code", () =>
  withSchema("one_time", async ({ first }) => {
    await issue(first, keepsExpiry, code("once"), later);
    const plugin = admitted(resetAtOneTime(keepsExpiry));
    assert.equal(await strict(first, plugin, code("once"), request("first")), "granted");
    assert.equal(await strict(first, plugin, code("once"), request("second", instant(1_234_567))), "granted");
  }));

test("the driver refuses a success that reuses a receipt", () =>
  withSchema("retry_cache", async ({ first }) => {
    const plugin = admitted(retryCache(keepsExpiry));
    await issue(first, keepsExpiry, code("once"), later);
    assert.equal(await strict(first, plugin, code("once"), request("first")), "granted");
    await issue(first, keepsExpiry, code("other"), later);
    // Another request takes the code between this request's read and its claim.
    const retried = holdWrites(
      "retry_cache",
      1,
      () => assert.rejects(first.exchange(plugin, code("other"), request("second")), UnearnedSuccess),
      "UPDATE authorization_codes SET used_by = 'someone-else' WHERE code = 'other'",
    );
    await retried;
  }));

test("a stored value outside the domain is not given a type", () =>
  withSchema("corrupt", async ({ first }, admin) => {
    await admin.query("INSERT INTO authorization_codes (code, client_id, expires_at) VALUES ('bad', $1, -1)", [client]);
    const plugin = admitted(conditionalUpdate(keepsExpiry));
    await assert.rejects(first.exchange(plugin, code("bad"), request("token")), CorruptRow);
  }));
