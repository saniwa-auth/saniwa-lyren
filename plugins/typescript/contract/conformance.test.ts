import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { conform, passed, type Report, type Subject } from "./conformance.ts";
import { err, ok } from "./result.ts";
import type { Grant, Spent } from "./rules.ts";
import { Found, StorageError } from "./storage.ts";
import { mutations } from "./testing/broken.ts";
import { memoryStorage, memorySubject } from "./testing/memory.ts";
import { transactionMemorySubject } from "./testing/transaction-memory.ts";

const REDUCED = { issueTrials: 20, concurrentTrials: 20, replayTrials: 40 };

const violated = (report: Report): readonly string[] =>
  report.items.filter((item) => item.violated > 0).map((item) => item.name);

test("the memory storage conforms with the default numbers of trials", async () => {
  const report = await conform(memorySubject());
  assert.deepEqual(violated(report), [], JSON.stringify(report));
  assert.ok(passed(report));
  assert.deepEqual(
    report.items.map((item) => item.name),
    [
      "operations",
      "sequential",
      "concurrent_issue",
      "interleavings",
      "concurrent_exchange",
      "replay_during_exchange",
      "expiry_and_reread",
      "identifiers",
    ],
  );
  const runs = new Map(report.items.map((item) => [item.name, item.runs]));
  assert.equal(runs.get("operations"), 25);
  assert.equal(runs.get("sequential"), 60);
  assert.equal(runs.get("concurrent_issue"), 200);
  assert.equal(runs.get("concurrent_exchange"), 200);
  assert.equal(runs.get("replay_during_exchange"), 500);
  assert.ok((runs.get("interleavings") ?? 0) > 1);
});

test("a synchronous storage with a transaction for each operation conforms", async () => {
  const report = await conform(transactionMemorySubject());
  assert.deepEqual(violated(report), [], JSON.stringify(report));
  assert.equal(report.items.length, 8);
});

describe("a broken storage is detected", () => {
  for (const { name, subject, caught } of mutations) {
    test(name, async () => {
      const report = await conform(subject(), REDUCED);
      const found = violated(report);
      assert.deepEqual(
        caught.filter((item) => !found.includes(item)),
        [],
        `violated only ${found.join(", ")}`,
      );
      assert.ok(!passed(report));
    });
  }
});

test("reading and then updating passes the checks that call one operation at a time", async () => {
  const mutation = mutations.find(({ name }) => name === "read, then update");
  assert.ok(mutation);
  const found = violated(await conform(mutation.subject(), REDUCED));
  assert.ok(!found.includes("operations"));
  assert.ok(!found.includes("sequential"));
  assert.ok(!found.includes("interleavings"));
  assert.ok(found.includes("concurrent_exchange"));
});

test("concurrent_issue repeats an issue that ends with a serialization error", async () => {
  const aborting = memorySubject((tables) => {
    const storage = memoryStorage(tables);
    const attempts = new Map<string, number>();
    return {
      ...storage,
      issue: async (record) => {
        const key = JSON.stringify(record);
        const attempt = (attempts.get(key) ?? 0) + 1;
        attempts.set(key, attempt);
        return attempt <= 5 ? err(StorageError.serialization()) : storage.issue(record);
      },
    };
  });
  const report = await conform(aborting, REDUCED);
  const item = report.items.find(({ name }) => name === "concurrent_issue");
  assert.deepEqual([item?.runs, item?.violated], [20, 0], JSON.stringify(item));
});

test("reading and then inserting passes the checks that issue one code at a time", async () => {
  const mutation = mutations.find(({ name }) => name === "read, then insert");
  assert.ok(mutation);
  const found = violated(await conform(mutation.subject(), REDUCED));
  assert.deepEqual(found, ["concurrent_issue"]);
});

test("an exception of the storage is a violation and the later checks still run", async () => {
  const working = memorySubject();
  const throwing: Subject<Grant, Spent> = {
    ...working,
    connect: async () => {
      const { storage, token } = await working.connect();
      return {
        storage: {
          ...storage,
          exchange: async () => {
            throw new Error("the plugin failed");
          },
        },
        token,
      };
    },
  };
  const report = await conform(throwing, REDUCED);
  assert.equal(report.items.length, 8);
  const operations = report.items.find((item) => item.name === "operations");
  assert.ok(operations?.violations.some((violation) => violation.includes("the plugin failed")));
  assert.ok((report.items.find((item) => item.name === "identifiers")?.runs ?? 0) > 0);
});

const attributed = <Attribute>(
  attribute: () => Attribute,
  returned?: (grant: Grant) => Grant,
): Subject<Grant, Spent> => {
  const working = memorySubject(
    returned === undefined
      ? memoryStorage
      : (tables) => {
          const storage = memoryStorage(tables);
          return {
            ...storage,
            find: async (code) => {
              const result = await storage.find(code);
              if (result.kind === "err") return result;
              const found = result.value;
              switch (found.kind) {
                case "absent":
                  return result;
                case "unused":
                  return ok(Found.unused(returned(found.value)));
                case "used":
                  return ok(Found.used({ ...found.value, granted: returned(found.value.granted) }));
                default:
                  return found satisfies never;
              }
            },
          };
        },
  );
  const { binding } = working;
  return {
    ...working,
    binding: {
      ...binding,
      granted: (issuance) => {
        const granted = { ...binding.granted(issuance), attribute: attribute() };
        return granted;
      },
    },
  };
};

const replacedBy =
  <Attribute>(attribute: Attribute) =>
  (grant: Grant): Grant => {
    const changed = { ...grant, attribute };
    return changed;
  };

const READ_BACK = ["operations", "concurrent_issue", "expiry_and_reread", "identifiers"];

const problemsOf = (report: Report): string => report.items.flatMap((item) => item.violations).join("\n");

const INCOMPARABLE: readonly (readonly [string, () => unknown])[] = [
  ["Date", () => new Date(0)],
  ["Map", () => new Map([["key", "value"]])],
  ["Set", () => new Set(["value"])],
];

for (const [name, attribute] of INCOMPARABLE) {
  test(`an attribute that is a ${name} cannot be compared`, async () => {
    const report = await conform(attributed(attribute), REDUCED);
    assert.deepEqual(violated(report), READ_BACK);
    assert.match(problemsOf(report), new RegExp(`a value that cannot be compared \\(${name}\\)`));
  });
}

test("attributes of comparable values conform", async () => {
  const attribute = () => ({
    bytes: new Uint8Array([1, 2, 3]),
    list: [-0, Number.NaN, undefined, 1n],
    bare: Object.assign(Object.create(null), { absent: undefined }),
  });
  assert.deepEqual(violated(await conform(attributed(attribute), REDUCED)), []);
});

for (const [name, stored, returned] of [
  ["another element of a typed array", new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4])],
  ["another kind of typed array", new Uint8Array([1, 2, 3]), new Int8Array([1, 2, 3])],
  ["an object in place of a typed array", new Uint8Array([1, 2, 3]), { 0: 1, 1: 2, 2: 3 }],
  ["a dropped undefined property", { note: undefined }, {}],
  ["0 in place of -0", [-0], [0]],
] as const) {
  test(`${name} is a difference`, async () => {
    const report = await conform(attributed(() => stored, replacedBy(returned)), REDUCED);
    assert.deepEqual(violated(report), READ_BACK);
  });
}
