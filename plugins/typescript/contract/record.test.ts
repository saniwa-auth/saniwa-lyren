import assert from "node:assert/strict";
import { test } from "node:test";

import { Count, PluginName } from "./brand.ts";
import { conform, type Options, type Report } from "./conformance.ts";
import { DEFAULT_RUNS, ITEM_NAMES } from "./items.ts";
import { CompositionError, ItemError, VerificationRecord } from "./record.ts";
import { err, ok } from "./result.ts";
import { digest, inScope, passing, recordOf } from "./testing/record.ts";
import { memorySubject } from "./testing/memory.ts";

const plugin = PluginName.of("memory");
const compose = (report: Report) => VerificationRecord.compose(inScope(), plugin, digest, report);

const run = async (options?: Options): Promise<Report> => {
  const result = await conform(memorySubject(), options);
  assert.ok(result.kind === "ok", JSON.stringify(result));
  return result.value;
};

test("a run of the whole suite with the default numbers makes a record", async () => {
  const composed = compose(await run());
  assert.ok(composed.kind === "ok", JSON.stringify(composed));
  assert.deepEqual(
    composed.value.items.map(({ name, result }) => [name, result]),
    ITEM_NAMES.map((name) => [name, "tested"]),
  );
  assert.deepEqual(VerificationRecord.parse(JSON.parse(JSON.stringify(composed.value))), ok(composed.value));
});

test("the items and their default numbers of runs are those of the suite", async () => {
  const report = await run();
  assert.deepEqual(
    report.items.map(({ name, runs }) => [name, runs]),
    Object.entries(DEFAULT_RUNS),
  );
});

test("a run with reduced trials makes no record", async () => {
  const report = await run({ concurrentTrials: 20 });
  assert.deepEqual(
    compose(report),
    err(ItemError.tooFewRuns("concurrent_exchange", Count.of(20), DEFAULT_RUNS.concurrent_exchange)),
  );
});

test("a violation makes no record", () => {
  const items = passing.items.map((item) => (item.name === "identifiers" ? { ...item, violated: 2 } : item));
  assert.deepEqual(compose({ items }), err(CompositionError.violated("identifiers", Count.of(2))));
});

test("a request that gave up makes no record", () => {
  const items = passing.items.map((item) => (item.name === "concurrent_exchange" ? { ...item, unsettled: 3 } : item));
  assert.deepEqual(compose({ items }), err(CompositionError.unsettled("concurrent_exchange", Count.of(3))));
});

test("a missing or repeated item makes no record", () => {
  for (const name of ITEM_NAMES) {
    const without = passing.items.filter((item) => item.name !== name);
    assert.deepEqual(compose({ items: without }), err(ItemError.missing(name)));
    const twice = [...passing.items, ...passing.items.filter((item) => item.name === name)];
    assert.deepEqual(compose({ items: twice }), err(ItemError.repeated(name)));
  }
});

test("a broken record cannot be read", () => {
  const record = recordOf("memory");
  const [first, ...others] = record.items;
  const broken: readonly unknown[] = [
    null,
    "record",
    [],
    { ...record, format: 2 },
    { ...record, scope: {} },
    { ...record, plugin: "" },
    { ...record, digest: "sha256:1" },
    { ...record, items: "tested" },
    { ...record, items: [{ ...first, name: "another" }, ...others] },
    { ...record, items: [{ ...first, runs: -1 }, ...others] },
    { ...record, items: [{ ...first, result: "passed" }, ...others] },
  ];
  for (const value of broken) assert.deepEqual(VerificationRecord.parse(value), err("unreadable_record"));
});
