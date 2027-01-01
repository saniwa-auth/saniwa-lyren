import assert from "node:assert/strict";
import { test } from "node:test";
import { checkLoosePlugin, checkPlugin, clients, times, tokens, type Report } from "../src/check/local-conditions.ts";
import { conditionalUpdate } from "../src/domain/plugins/conditional-update.ts";
import { readThenWrite } from "../src/domain/plugins/read-then-write.ts";
import { resetAtOneTime } from "../src/domain/plugins/reset-at-one-time.ts";
import { resetThenClaim } from "../src/domain/plugins/reset-then-claim.ts";
import { retryCache } from "../src/domain/plugins/retry-cache.ts";
import { constantExpiry, dropsExpiry, keepsExpiry } from "../src/domain/storage.ts";

const show = (name: string, report: Report) => {
  console.log(
    `${name}: violations=[${report.violations.join(",")}] states=[${report.stateKinds.join(",")}] responses=[${report.responseKinds.join(",")}] pairs=${report.pairs} granted=${report.grantedExchanges}`,
  );
  return report;
};

test("the samples are the stated bounds", () => {
  assert.deepEqual([clients.length, tokens.length, times.length], [2, 2, 7]);
});

test("the correct plugin satisfies every condition within the bounds", () => {
  const report = show("correct", checkPlugin(conditionalUpdate(keepsExpiry)));
  assert.deepEqual(report.violations, []);
  assert.deepEqual(report.stateKinds, ["claiming", "granted", "reading", "refused"]);
  assert.deepEqual(report.responseKinds, ["claimed", "missed", "quiet", "saw", "wrote"]);
  assert.ok(report.grantedExchanges > 0);
});

test("read then write breaks no_write and earned", () => {
  assert.deepEqual(show("read_then_write", checkLoosePlugin(readThenWrite(keepsExpiry))).violations, [
    "earned",
    "no_write",
  ]);
});

test("reset then claim breaks only no_write", () => {
  assert.deepEqual(show("reset_then_claim", checkPlugin(resetThenClaim(keepsExpiry))).violations, ["no_write"]);
});

test("a dropped deadline breaks the round trip and expiry", () => {
  assert.deepEqual(show("drops_expiry", checkPlugin(conditionalUpdate(dropsExpiry))).violations, [
    "honors_expiry",
    "round_trip",
  ]);
});

test("a constant deadline breaks the round trip and expiry", () => {
  assert.deepEqual(show("constant_expiry", checkPlugin(conditionalUpdate(constantExpiry))).violations, [
    "honors_expiry",
    "round_trip",
  ]);
});

test("a receipt cached between calls shows up as an unearned success", () => {
  assert.deepEqual(show("retry_cache", checkPlugin(retryCache(keepsExpiry))).violations, ["earned"]);
});

// Documents a gap: the bad input value is not among the samples.
test("a violation outside the samples passes the bounded check", () => {
  assert.deepEqual(show("reset_at_one_time", checkPlugin(resetAtOneTime(keepsExpiry))).violations, []);
});
