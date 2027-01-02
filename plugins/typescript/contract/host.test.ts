import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { Cause } from "./brand.ts";
import { TokenSeen } from "./conformance.ts";
import { HostError, Judgement, Settled, TransactionSettled, type Stage } from "./flow.ts";
import {
  exchange,
  exchangeInTransaction,
  exchangePort,
  exchangeTransactionPort,
  issue,
  issueInTransaction,
  issuePort,
  issueTransactionPort,
} from "./host.ts";
import { err, ok, type Result } from "./result.ts";
import { judgeExchange, judgeIssue, type Refusal } from "./rule-judge.ts";
import {
  authorizationCode,
  clientId,
  time,
  tokenId,
  type Grant,
  type Issuance,
  type Parsed,
  type Presentation,
  type Spent,
} from "./rules.ts";
import {
  ExchangeRecord,
  Found,
  IssueRecord,
  ReplayRecord,
  separately,
  StorageError,
  type Classify,
  type Exchanged,
  type Issued,
  type Revocation,
  type Storage,
  type TransactionError,
} from "./storage.ts";
import { memoryBinding } from "./testing/memory.ts";
import { classifySqlite, transactionMemory } from "./testing/transaction-memory.ts";

const known = <Value>(parsed: Parsed<Value>): Value => {
  assert.equal(parsed.kind, "ok");
  if (parsed.kind !== "ok") throw new TypeError("unreachable");
  return parsed.value;
};

const code = known(authorizationCode("code"));
const client = known(clientId("client"));
const token = known(tokenId("token"));

const presentation: Presentation = {
  code,
  client,
  token,
  authentication: "authenticated",
  redirect: "same_redirect_uri",
  verifier: "verifier_matches",
};

const issuance: Issuance = {
  code,
  client,
  expiresAt: known(time(1)),
  version: "oauth_2_0",
  challenge: "with_challenge",
  kind: "confidential",
  nonce: "with_nonce",
};

const grant = memoryBinding.granted(issuance);
const now = known(time(0));

type Script<Failure> = {
  failedFinds: Failure[];
  issues: Result<Issued, Failure>[];
  exchanges: Result<Exchanged, Failure>[];
  revocations: Result<Revocation, Failure>[];
  revoked: number;
  calls: string[];
  received: unknown[];
};

const scripted = <Failure extends StorageError>() => {
  const codes = new Map<string, Found<Grant, Spent>>();
  const script: Script<Failure> = {
    failedFinds: [],
    issues: [],
    exchanges: [],
    revocations: [],
    revoked: 0,
    calls: [],
    received: [],
  };
  const storage = {
    issue: (record: IssueRecord<Grant>): Result<Issued, Failure> => {
      script.calls.push("issue");
      script.received.push(record);
      const result = script.issues.shift() ?? ok("saved");
      if (result.kind === "ok") codes.set(record.code, Found.unused(record.granted));
      return result;
    },
    find: (key: string): Result<Found<Grant, Spent>, Failure> => {
      script.calls.push("find");
      script.received.push(key);
      const failure = script.failedFinds.shift();
      return failure === undefined ? ok(codes.get(key) ?? Found.absent()) : err(failure);
    },
    exchange: (record: ExchangeRecord<Spent>): Result<Exchanged, Failure> => {
      script.calls.push("exchange");
      script.received.push(record);
      const result = script.exchanges.shift() ?? ok("exchanged");
      if (result.kind === "ok" && result.value === "exchanged") codes.set(record.code, Found.used(record.spent));
      return result;
    },
    revoke: (record: ReplayRecord): Result<Revocation, Failure> => {
      script.calls.push("revoke");
      script.received.push(record);
      const result = script.revocations.shift() ?? ok("revoked");
      if (result.kind === "ok" && result.value === "revoked") script.revoked += 1;
      return result;
    },
  };
  return { script, storage };
};

const asynchronous = (storage: ReturnType<typeof scripted<StorageError>>["storage"]): Storage<Grant, Spent> => ({
  issue: async (record) => storage.issue(record),
  find: async (key) => storage.find(key),
  exchange: async (record) => storage.exchange(record),
  revoke: async (record) => storage.revoke(record),
});

const world = () => {
  const { script, storage } = scripted<StorageError>();
  return { script, storage: asynchronous(storage) };
};

const issueJudge = judgeIssue(now, memoryBinding);
const exchangeJudge = judgeExchange(now, memoryBinding);

const present = (storage: Storage<Grant, Spent>) => exchange(storage, presentation, exchangeJudge);

const register = (storage: Storage<Grant, Spent>) => issue(storage, issuance, issueJudge);

const issued = async () => {
  const built = world();
  assert.deepEqual(await built.storage.issue(IssueRecord.of(code, grant)), ok("saved"));
  return built;
};

const granted = ok(Settled.granted(ExchangeRecord.of(code, token, { granted: grant, token })));

const spent = async () => {
  const built = await issued();
  assert.deepEqual(await present(built.storage), granted);
  return built;
};

const repeat = <Value>(value: Value, count: number): Value[] => Array.from({ length: count }, () => value);

const serializations = (count: number) => repeat(err(StorageError.serialization()), count);
const lostConnections = (count: number) => repeat(err(StorageError.connectionLost()), count);

const refusedWith = (refusal: Refusal) => ok(Settled.refused(refusal));
const REVOKED = ok(Settled.revoked(ReplayRecord.of(code, token), "invalid_grant"));

const failedAt = (stage: Stage, error: StorageError) => err(HostError.storage(stage, error));

test("a replay is refused only after its revocation", async () => {
  const { script, storage } = await spent();
  assert.deepEqual(await present(storage), REVOKED);
  assert.equal(script.revoked, 1);
});

test("a revocation that keeps failing is an error", async () => {
  const { script, storage } = await spent();
  script.revocations = serializations(5);
  assert.deepEqual(await present(storage), REVOKED);

  script.revocations = serializations(6);
  assert.deepEqual(await present(storage), failedAt("revoke", StorageError.serialization()));

  const failed = StorageError.failed(Cause("down"));
  script.revocations = [err(failed)];
  assert.deepEqual(await present(storage), failedAt("revoke", failed));

  script.revocations = [ok("token_not_recorded")];
  assert.deepEqual(await present(storage), err(HostError.revocationNotRecorded()));
});

test("a revocation on a lost connection is repeated", async () => {
  const { script, storage } = await spent();
  script.revocations = lostConnections(5);
  assert.deepEqual(await present(storage), REVOKED);
  assert.equal(script.revoked, 1);

  script.revocations = lostConnections(6);
  assert.deepEqual(await present(storage), failedAt("revoke", StorageError.connectionLost()));
  assert.equal(script.revoked, 1);
});

test("a lookup on a lost connection is repeated", async () => {
  const { script, storage } = await issued();
  script.failedFinds = repeat(StorageError.connectionLost(), 6);
  assert.deepEqual(await present(storage), failedAt("find", StorageError.connectionLost()));
  assert.deepEqual(script.failedFinds, []);

  script.failedFinds = repeat(StorageError.connectionLost(), 5);
  assert.deepEqual(await present(storage), granted);
});

test("lookups and revocations share the limit of retries", async () => {
  const { script, storage } = await spent();
  script.failedFinds = repeat(StorageError.connectionLost(), 3);
  script.revocations = lostConnections(3);
  assert.deepEqual(await present(storage), failedAt("revoke", StorageError.connectionLost()));
});

test("an exchange that keeps failing is an error", async () => {
  const { script, storage } = await issued();
  script.exchanges = serializations(6);
  assert.deepEqual(await present(storage), failedAt("write", StorageError.serialization()));
  script.exchanges = repeat(ok("code_not_unused"), 4);
  assert.deepEqual(await present(storage), err(HostError.contention()));
});

test("a write on a lost connection is not repeated", async () => {
  const { script, storage } = await issued();
  script.exchanges = [err(StorageError.connectionLost()), ok("exchanged")];
  assert.deepEqual(await present(storage), failedAt("write", StorageError.connectionLost()));
  assert.equal(script.exchanges.length, 1);
});

test("the rule answers a taken token number", async () => {
  const { script, storage } = await issued();
  script.exchanges = [ok("token_taken")];
  assert.deepEqual(await present(storage), refusedWith("host_reused_number"));
});

test("an issuance saves the code", async () => {
  const { script, storage } = world();
  assert.deepEqual(await register(storage), ok(Settled.granted(IssueRecord.of(code, grant))));
  assert.deepEqual(script.calls, ["find", "issue"]);
});

test("a code registered by another request is a reused number", async () => {
  const { script, storage } = world();
  script.issues = [ok("already_registered")];
  assert.deepEqual(await register(storage), refusedWith("host_reused_number"));
  assert.deepEqual(script.calls, ["find", "issue", "find"]);
});

test("an issuance on a lost connection is not repeated", async () => {
  const { script, storage } = world();
  script.issues = [err(StorageError.connectionLost())];
  assert.deepEqual(await register(storage), failedAt("write", StorageError.connectionLost()));
  assert.deepEqual(script.calls, ["find", "issue"]);
});

test("the flow in a transaction gives the same results as the asynchronous flow", async () => {
  const failed = StorageError.failed(Cause("down"));
  const scenarios: readonly ((script: Script<TransactionError>) => void)[] = [
    () => {},
    (script) => {
      script.exchanges = [ok("token_taken")];
    },
    (script) => {
      script.exchanges = repeat(ok("code_not_unused"), 4);
    },
    (script) => {
      script.failedFinds = [failed];
    },
    (script) => {
      script.exchanges = [err(failed)];
    },
    (script) => {
      script.issues = [ok("already_registered")];
    },
    (script) => {
      script.revocations = [ok("token_not_recorded")];
    },
  ];
  for (const arrange of scenarios) {
    const synchronous = scripted<TransactionError>();
    const concurrent = scripted<TransactionError>();
    arrange(synchronous.script);
    arrange(concurrent.script);
    const storage = asynchronous(concurrent.storage);

    const registered = issueInTransaction(synchronous.storage, issuance, issueJudge);
    assert.deepEqual(registered, await register(storage));
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const exchanged = exchangeInTransaction(synchronous.storage, presentation, exchangeJudge);
      const alone = await present(storage);
      assert.deepEqual(
        exchanged,
        alone.kind === "ok" && alone.value.kind === "revoked"
          ? ok(TransactionSettled.revocationToCommit(alone.value.record, alone.value.refusal))
          : alone,
      );
    }
    assert.deepEqual(synchronous.script.calls, concurrent.script.calls);
  }
});

const journal = () => {
  const log: string[] = [];
  const transaction = <Value>(run: () => Value): Value => {
    try {
      const value = run();
      log.push("commit");
      return value;
    } catch (thrown) {
      log.push("rollback");
      throw thrown;
    }
  };
  return { log, transaction };
};

test("an operation of its own transaction commits a result and rolls back an error", async () => {
  const { script, storage } = scripted<TransactionError>();
  const { log, transaction } = journal();
  const classified: unknown[] = [];
  const alone = separately(transaction, storage, (thrown) => {
    classified.push(thrown);
    return undefined;
  });
  const failed = StorageError.failed(Cause("down"));

  assert.deepEqual(await alone.issue(IssueRecord.of(code, grant)), ok("saved"));
  script.exchanges = [err(failed)];
  assert.deepEqual(await alone.exchange(ExchangeRecord.of(code, token, { granted: grant, token })), err(failed));
  script.revocations = [err(failed)];
  assert.deepEqual(await alone.revoke({ code, token }), err(failed));
  script.failedFinds = [failed];
  assert.deepEqual(await alone.find(code), err(failed));
  assert.deepEqual(log, ["commit", "rollback", "rollback", "rollback"]);
  assert.deepEqual(classified, []);
});

test("an operation of its own transaction passes on an exception of the storage", async () => {
  const thrown = new Error("the plugin failed");
  const { log, transaction } = journal();
  const storage = {
    ...scripted<TransactionError>().storage,
    find: () => {
      throw thrown;
    },
  };
  const alone = separately(transaction, storage, () => undefined);
  await assert.rejects(alone.find(code), (error) => error === thrown);
  assert.deepEqual(log, ["rollback"]);
});

const THROWN = new Error("the database threw");

const classifiedAs =
  (error: StorageError): Classify =>
  (thrown) =>
    thrown === THROWN ? error : undefined;

const failingCommits = (script: Script<TransactionError>, call: string, count: number) => {
  let remaining = count;
  return <Value>(run: () => Value): Value => {
    const value = run();
    if (script.calls.at(-1) === call && remaining > 0) {
      remaining -= 1;
      throw THROWN;
    }
    return value;
  };
};

test("an exception of a write that is a serialization error is repeated", async () => {
  const { script, storage } = scripted<TransactionError>();
  let thrown = false;
  const alone = separately(
    (run) => run(),
    {
      ...storage,
      exchange: (record) => {
        if (thrown) return storage.exchange(record);
        thrown = true;
        script.calls.push("exchange");
        throw THROWN;
      },
    },
    classifiedAs(StorageError.serialization()),
  );
  await alone.issue(IssueRecord.of(code, grant));
  assert.deepEqual(await present(alone), granted);
  assert.deepEqual(script.calls, ["issue", "find", "exchange", "exchange"]);
});

test("a write whose commit lost the connection is not repeated", async () => {
  const { script, storage } = scripted<TransactionError>();
  const transaction = failingCommits(script, "exchange", 1);
  const alone = separately(transaction, storage, classifiedAs(StorageError.connectionLost()));
  await alone.issue(IssueRecord.of(code, grant));
  assert.deepEqual(await present(alone), failedAt("write", StorageError.connectionLost()));
  assert.deepEqual(script.calls, ["issue", "find", "exchange"]);
});

test("a lookup and a revocation whose commit lost the connection are repeated", async () => {
  for (const call of ["find", "revoke"]) {
    const { script, storage } = scripted<TransactionError>();
    await asynchronous(storage).issue(IssueRecord.of(code, grant));
    assert.deepEqual(await present(asynchronous(storage)), granted);
    script.calls.length = 0;
    const transaction = failingCommits(script, call, 2);
    const alone = separately(transaction, storage, classifiedAs(StorageError.connectionLost()));
    assert.deepEqual(await present(alone), REVOKED);
    assert.equal(script.calls.filter((made) => made === call).length, 3);
  }
});

test("an exception of a commit that cannot be classified is passed on", async () => {
  const { script, storage } = scripted<TransactionError>();
  const alone = separately(failingCommits(script, "find", 1), storage, () => undefined);
  await assert.rejects(present(alone), (error) => error === THROWN);
});

test("a busy SQLite database is a serialization error", async () => {
  const directory = mkdtempSync(join(tmpdir(), "saniwa-contract-"));
  try {
    const holder = transactionMemory(join(directory, "codes.db"));
    const waiting = transactionMemory(join(directory, "codes.db"));
    const record = IssueRecord.of(code, grant);
    holder.database.exec("BEGIN IMMEDIATE");
    const unclassified = separately(waiting.transaction, waiting.storage, () => undefined);
    await assert.rejects(unclassified.issue(record), /database is locked/);
    const classified = separately(waiting.transaction, waiting.storage, classifySqlite);
    assert.deepEqual(await classified.issue(record), err(StorageError.serialization()));
    holder.database.exec("COMMIT");
    assert.deepEqual(await classified.issue(record), ok("saved"));
    holder.database.close();
    waiting.database.close();
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test("a rollback of the caller's transaction drops the revocation and a commit keeps it", () => {
  const { transaction, storage, token: tokenSeen } = transactionMemory();
  const replay = () => exchangeInTransaction(storage, presentation, exchangeJudge);
  const toCommit = ok(TransactionSettled.revocationToCommit(ReplayRecord.of(code, token), "invalid_grant"));
  transaction(() => issueInTransaction(storage, issuance, issueJudge));
  assert.deepEqual(transaction(replay), granted);

  const thrown = new Error("the caller failed after the refusal");
  assert.throws(
    () =>
      transaction(() => {
        assert.deepEqual(replay(), toCommit);
        throw thrown;
      }),
    (error) => error === thrown,
  );
  assert.deepEqual(tokenSeen(token), ok(TokenSeen.active(client)));

  assert.deepEqual(transaction(replay), toCommit);
  assert.deepEqual(tokenSeen(token), ok(TokenSeen.revoked()));
});

test("a revocation to commit is not a plain refusal", () => {
  const { storage } = scripted<TransactionError>();
  const result = exchangeInTransaction(storage, presentation, exchangeJudge);
  assert.equal(result.kind, "ok");
  if (result.kind !== "ok") return;
  const settled = result.value;
  switch (settled.kind) {
    case "granted":
    case "refused":
      break;
    default:
      // @ts-expect-error
      settled satisfies never;
  }
});

test("every result but a grant cannot be read as a plain refusal", () => {
  const result = exchangeInTransaction(scripted<TransactionError>().storage, presentation, exchangeJudge);
  assert.equal(result.kind, "ok");
  if (result.kind !== "ok" || result.value.kind === "granted") return;
  // @ts-expect-error
  void result.value.refusal;
});

test("an issuance has no result with a revocation", async () => {
  const synchronous = issueInTransaction(scripted<TransactionError>().storage, issuance, issueJudge);
  const alone = await register(world().storage);
  for (const result of [synchronous, alone]) {
    assert.equal(result.kind, "ok");
    if (result.kind !== "ok") continue;
    const kind: "granted" | "refused" = result.value.kind;
    assert.equal(kind, "granted");
  }
});

const other = known(authorizationCode("other"));

test("a code cannot be passed next to what was presented", () => {
  const { storage } = world();
  const synchronous = scripted<TransactionError>().storage;
  const rejected = () => [
    // @ts-expect-error
    issue(storage, other, issueJudge),
    // @ts-expect-error
    exchange(storage, other, exchangeJudge),
    // @ts-expect-error
    issueInTransaction(synchronous, other, issueJudge),
    // @ts-expect-error
    exchangeInTransaction(synchronous, other, exchangeJudge),
    // @ts-expect-error
    issuePort(storage, other, issueJudge),
    // @ts-expect-error
    exchangePort(storage, other, exchangeJudge),
    // @ts-expect-error
    issueTransactionPort(synchronous, other, issueJudge),
    // @ts-expect-error
    exchangeTransactionPort(synchronous, other, exchangeJudge),
  ];
  assert.equal(typeof rejected, "function");
});

test("every record carries the code of what was presented", async () => {
  const spentValue = { granted: grant, token };
  const exchanges = () => Judgement.write(ExchangeRecord.of(other, token, spentValue));
  const revokes = () => Judgement.revoke(ReplayRecord.of(other, token), "invalid_grant");
  const { script, storage } = world();
  await issue(storage, issuance, () => Judgement.write(grant));
  await exchange(storage, presentation, exchanges);
  await exchange(storage, presentation, revokes);
  const synchronous = scripted<TransactionError>();
  issueInTransaction(synchronous.storage, issuance, () => Judgement.write(grant));
  exchangeInTransaction(synchronous.storage, presentation, exchanges);
  exchangeInTransaction(synchronous.storage, presentation, revokes);
  for (const { received } of [script, synchronous.script]) {
    assert.deepEqual(received, [
      code,
      IssueRecord.of(code, grant),
      code,
      ExchangeRecord.of(code, token, spentValue),
      code,
      ReplayRecord.of(code, token),
    ]);
  }
});
