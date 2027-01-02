import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  conform,
  FUTURE,
  passed,
  type Options,
  type Report,
  type ReportItem,
  type Subject,
} from "./conformance.ts";
import { err, ok } from "./result.ts";
import { authorizationCode, clientId, time, type Grant, type Spent } from "./rules.ts";
import { Found, IssueRecord, StorageError } from "./storage.ts";
import { mutations } from "./testing/broken.ts";
import { memoryStorage, memorySubject } from "./testing/memory.ts";
import { snapshotSubject } from "./testing/snapshot-memory.ts";
import { sweepingSubject } from "./testing/sweeping-memory.ts";
import { transactionMemorySubject } from "./testing/transaction-memory.ts";

const REDUCED = { issueTrials: 20, concurrentTrials: 20, replayTrials: 40 };

const violated = (report: Report): readonly string[] =>
  report.items.filter((item) => item.violated > 0).map((item) => item.name);

const unsettled = (report: Report): readonly string[] =>
  report.items.filter((item) => item.unsettled > 0).map((item) => item.name);

const run = async <Granted, Spent>(subject: Subject<Granted, Spent>, options?: Options): Promise<Report> => {
  const result = await conform(subject, options);
  assert.ok(result.kind === "ok", JSON.stringify(result));
  return result.value;
};

test("the memory storage conforms with the default numbers of trials", async () => {
  const report = await run(memorySubject());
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
  assert.equal(runs.get("expiry_and_reread"), 330);
  assert.equal(runs.get("identifiers"), 84);
  assert.deepEqual(unsettled(report), []);
});

test("a synchronous storage with a transaction for each operation conforms", async () => {
  const report = await run(transactionMemorySubject());
  assert.deepEqual(violated(report), [], JSON.stringify(report));
  assert.deepEqual(unsettled(report), []);
  assert.equal(report.items.length, 8);
  assert.ok(passed(report));
});

describe("a broken storage is detected", () => {
  for (const { name, subject, caught } of mutations) {
    test(name, async () => {
      const report = await run(subject(), REDUCED);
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
  const found = violated(await run(mutation.subject(), REDUCED));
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
  const report = await run(aborting, REDUCED);
  const item = report.items.find(({ name }) => name === "concurrent_issue");
  assert.deepEqual([item?.runs, item?.violated], [20, 0], JSON.stringify(item));
});

test("reading and then inserting passes the checks that issue one code at a time", async () => {
  const mutation = mutations.find(({ name }) => name === "read, then insert");
  assert.ok(mutation);
  const found = violated(await run(mutation.subject(), REDUCED));
  assert.deepEqual(found, ["concurrent_issue"]);
});

test("an exception of the storage is a violation and the later checks still run", async () => {
  const working = memorySubject();
  const throwing: Subject<Grant, Spent> = {
    ...working,
    connect: async () => {
      const connection = await working.connect();
      return {
        ...connection,
        storage: {
          ...connection.storage,
          exchange: async () => {
            throw new Error("the plugin failed");
          },
        },
      };
    },
  };
  const report = await run(throwing, REDUCED);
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
    const report = await run(attributed(attribute), REDUCED);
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
  assert.deepEqual(violated(await run(attributed(attribute), REDUCED)), []);
});

for (const [name, stored, returned] of [
  ["another element of a typed array", new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4])],
  ["another kind of typed array", new Uint8Array([1, 2, 3]), new Int8Array([1, 2, 3])],
  ["an object in place of a typed array", new Uint8Array([1, 2, 3]), { 0: 1, 1: 2, 2: 3 }],
  ["a dropped undefined property", { note: undefined }, {}],
  ["0 in place of -0", [-0], [0]],
] as const) {
  test(`${name} is a difference`, async () => {
    const report = await run(attributed(() => stored, replacedBy(returned)), REDUCED);
    assert.deepEqual(violated(report), READ_BACK);
  });
}

test("a storage that aborts conflicting writes with a serialization error conforms", async () => {
  const report = await run(snapshotSubject(), REDUCED);
  assert.deepEqual(violated(report), [], JSON.stringify(report));
  assert.deepEqual(unsettled(report), ["concurrent_issue", "concurrent_exchange", "replay_during_exchange"]);
  assert.ok(passed(report));
});

test("a storage that only ever aborts an exchange has no race examined", async () => {
  const aborting = memorySubject((tables) => ({
    ...memoryStorage(tables),
    exchange: async () => err(StorageError.serialization()),
  }));
  const report = await run(aborting, REDUCED);
  for (const name of ["interleavings", "concurrent_exchange", "replay_during_exchange"]) {
    const item = report.items.find((candidate) => candidate.name === name);
    assert.ok(item?.violations.some((violation) => violation.includes("no race was examined")), name);
  }
});

type Failures = Readonly<{ connect?: (attempt: number) => boolean; close?: boolean }>;

const counted = (subject: Subject<Grant, Spent>, failures: Failures = {}) => {
  const counts = { attempts: 0, opened: 0, closed: 0 };
  const counting: Subject<Grant, Spent> = {
    ...subject,
    connect: async () => {
      counts.attempts += 1;
      if (failures.connect?.(counts.attempts)) throw new Error("the connection failed");
      const connection = await subject.connect();
      counts.opened += 1;
      return {
        ...connection,
        close: async () => {
          counts.closed += 1;
          await connection.close();
          if (failures.close) throw new Error("the close failed");
        },
      };
    },
  };
  return { counts, subject: counting };
};

const throwingExchange = memorySubject((tables) => ({
  ...memoryStorage(tables),
  exchange: async () => {
    throw new Error("the plugin failed");
  },
}));

const violationsOf = (report: Report, name: string): string =>
  report.items.find((item) => item.name === name)?.violations.join("\n") ?? "";

describe("every connection is closed", () => {
  for (const [name, subject] of [
    ["after checks that pass", memorySubject()],
    ["after violations", snapshotSubject(["every_overlap_aborts"])],
    ["after exceptions", throwingExchange],
  ] as const) {
    test(name, async () => {
      const counting = counted(subject);
      await run(counting.subject, REDUCED);
      assert.equal(counting.counts.opened, 24);
      assert.equal(counting.counts.closed, counting.counts.opened);
    });
  }

  test("after a connection fails while others are open", async () => {
    const counting = counted(memorySubject(), { connect: (attempt) => attempt % 5 === 0 });
    const report = await run(counting.subject, REDUCED);
    assert.match(violationsOf(report, "concurrent_issue"), /the connection failed/);
    assert.ok(counting.counts.opened > 0);
    assert.equal(counting.counts.closed, counting.counts.opened);
  });

  test("and an exception of a close is a violation of its check", async () => {
    const counting = counted(memorySubject(), { close: true });
    const report = await run(counting.subject, REDUCED);
    assert.equal(counting.counts.closed, counting.counts.opened);
    assert.equal(violated(report).length, report.items.length);
    assert.equal(
      report.items.reduce((total, item) => total + item.violated, 0),
      counting.counts.opened,
    );
  });

  test("and the exception of the check is kept next to those of the closes", async () => {
    const counting = counted(throwingExchange, { close: true });
    const report = await run(counting.subject, REDUCED);
    for (const name of ["operations", "concurrent_exchange"]) {
      assert.match(violationsOf(report, name), /the plugin failed/);
      assert.match(violationsOf(report, name), /the close failed/);
    }
  });
});

test("a report passes only with every check run once and without violations", async () => {
  const report = await run(memorySubject(), REDUCED);
  const [first, second, ...rest] = report.items;
  assert.ok(first && second);
  const changed = (change: Partial<ReportItem>): Report => ({ items: [{ ...first, ...change }, second, ...rest] });
  assert.ok(passed(report));
  assert.ok(!passed({ items: [] }));
  assert.ok(!passed({ items: [second, ...rest] }));
  assert.ok(!passed({ items: [second, second, ...rest] }));
  assert.ok(!passed({ items: [...report.items, first] }));
  // @ts-expect-error A report read from JSON can carry any name.
  assert.ok(!passed(changed({ name: "unknown" })));
  assert.ok(!passed(changed({ runs: 0 })));
  assert.ok(!passed(changed({ violated: 1 })));
});

test("a number of trials that is not a positive safe integer is rejected before anything runs", async () => {
  const names = ["rounds", "issueTrials", "concurrentTrials", "replayTrials"] as const;
  for (const name of names) {
    for (const value of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
      const counting = counted(memorySubject());
      const result = await conform(counting.subject, { [name]: value });
      assert.deepEqual(result, err({ kind: "invalid_options", names: [name] }), `${name} ${value}`);
      assert.equal(counting.counts.attempts, 0);
    }
  }
});

test("a storage that deletes expired rows by the clock conforms", async () => {
  const report = await run(sweepingSubject());
  assert.deepEqual(violated(report), [], JSON.stringify(report));
  assert.ok(passed(report));

  const subject = sweepingSubject();
  const { storage } = await subject.connect();
  for (const [name, expiresAt, kept] of [
    ["past", 1, false],
    ["future", FUTURE, true],
  ] as const) {
    const code = authorizationCode(name);
    const expiry = time(expiresAt);
    const client = clientId("client-a");
    assert.ok(code.kind === "ok" && expiry.kind === "ok" && client.kind === "ok");
    const granted: Grant = {
      client: client.value,
      expiresAt: expiry.value,
      version: "oauth_2_1",
      challenge: "with_challenge",
      kind: "confidential",
    };
    await storage.issue(IssueRecord.of(code.value, granted));
    const found = await storage.find(code.value);
    assert.deepEqual(found, ok(kept ? Found.unused(granted) : Found.absent()), name);
  }
});

const inOddTrial = (code: string): boolean => /^concurrent-\d*[13579]-/.test(code);

describe("a trial with a request that gave up is still checked", () => {
  const oneRequestGivesUp = (revokes: boolean) =>
    memorySubject((tables) => {
      const storage = memoryStorage(tables);
      return {
        ...storage,
        exchange: async (record) =>
          inOddTrial(record.code) && record.token.endsWith("-token-7")
            ? err(StorageError.serialization())
            : storage.exchange(record),
        revoke: async (record) => (inOddTrial(record.code) && !revokes ? ok("revoked") : storage.revoke(record)),
      };
    });

  test("and conforms when the replays revoke the token", async () => {
    const report = await run(oneRequestGivesUp(true), REDUCED);
    assert.deepEqual(violated(report), [], JSON.stringify(report));
    assert.equal(report.items.find((item) => item.name === "concurrent_exchange")?.unsettled, 10);
  });

  test("and a replay that leaves the token active is a violation", async () => {
    const report = await run(oneRequestGivesUp(false), REDUCED);
    assert.deepEqual(violated(report), ["concurrent_exchange"]);
    assert.match(violationsOf(report, "concurrent_exchange"), /"active".*not.*"revoked"/);
  });

  test("and a code used without any success is a violation", async () => {
    const usedThenAborted = memorySubject((tables) => {
      const storage = memoryStorage(tables);
      return {
        ...storage,
        exchange: async (record) => {
          if (!inOddTrial(record.code)) return storage.exchange(record);
          tables.codes.set(record.code, Found.used(record.spent));
          return err(StorageError.serialization());
        },
      };
    });
    const report = await run(usedThenAborted, REDUCED);
    assert.deepEqual(violated(report), ["concurrent_exchange"]);
    assert.match(violationsOf(report, "concurrent_exchange"), /code after 0 successes/);
  });
});
