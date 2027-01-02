import assert from "node:assert/strict";
import { test } from "node:test";

import { Cause } from "./brand.ts";
import { HostError, Settled, type Stage } from "./flow.ts";
import { exchange, exchangeInTransaction, issue, issueInTransaction } from "./host.ts";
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
  separately,
  StorageError,
  type Exchanged,
  type Issued,
  type Revocation,
  type Storage,
  type TransactionError,
} from "./storage.ts";
import { memoryBinding } from "./testing/memory.ts";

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
  };
  const storage = {
    issue: (record: IssueRecord<Grant>): Result<Issued, Failure> => {
      script.calls.push("issue");
      const result = script.issues.shift() ?? ok("saved");
      if (result.kind === "ok") codes.set(record.code, Found.unused(record.granted));
      return result;
    },
    find: (key: string): Result<Found<Grant, Spent>, Failure> => {
      script.calls.push("find");
      const failure = script.failedFinds.shift();
      return failure === undefined ? ok(codes.get(key) ?? Found.absent()) : err(failure);
    },
    exchange: (record: ExchangeRecord<Spent>): Result<Exchanged, Failure> => {
      script.calls.push("exchange");
      const result = script.exchanges.shift() ?? ok("exchanged");
      if (result.kind === "ok" && result.value === "exchanged") codes.set(record.code, Found.used(record.spent));
      return result;
    },
    revoke: (): Result<Revocation, Failure> => {
      script.calls.push("revoke");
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
  revoke: async () => storage.revoke(),
});

const world = () => {
  const { script, storage } = scripted<StorageError>();
  return { script, storage: asynchronous(storage) };
};

const present = (storage: Storage<Grant, Spent>) =>
  exchange(storage, code, judgeExchange(now, presentation, memoryBinding));

const register = (storage: Storage<Grant, Spent>) => issue(storage, code, judgeIssue(now, issuance, memoryBinding));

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
const REFUSED = refusedWith("invalid_grant");

const failedAt = (stage: Stage, error: StorageError) => err(HostError.storage(stage, error));

test("a replay is refused only after its revocation", async () => {
  const { script, storage } = await spent();
  assert.deepEqual(await present(storage), REFUSED);
  assert.equal(script.revoked, 1);
});

test("a revocation that keeps failing is an error", async () => {
  const { script, storage } = await spent();
  script.revocations = serializations(5);
  assert.deepEqual(await present(storage), REFUSED);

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
  assert.deepEqual(await present(storage), REFUSED);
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

    const registered = issueInTransaction(synchronous.storage, code, judgeIssue(now, issuance, memoryBinding));
    assert.deepEqual(registered, await register(storage));
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const exchanged = exchangeInTransaction(
        synchronous.storage,
        code,
        judgeExchange(now, presentation, memoryBinding),
      );
      assert.deepEqual(exchanged, await present(storage));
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
  const alone = separately(transaction, storage);
  const failed = StorageError.failed(Cause("down"));

  assert.deepEqual(await alone.issue(IssueRecord.of(code, grant)), ok("saved"));
  script.exchanges = [err(failed)];
  assert.deepEqual(await alone.exchange(ExchangeRecord.of(code, token, { granted: grant, token })), err(failed));
  script.revocations = [err(failed)];
  assert.deepEqual(await alone.revoke({ code, token }), err(failed));
  script.failedFinds = [failed];
  assert.deepEqual(await alone.find(code), err(failed));
  assert.deepEqual(log, ["commit", "rollback", "rollback", "rollback"]);
});

test("an operation of its own transaction passes on an exception of the storage", async () => {
  const thrown = new Error("the plugin failed");
  const { log, transaction } = journal();
  const alone = separately(transaction, {
    ...scripted<TransactionError>().storage,
    find: () => {
      throw thrown;
    },
  });
  await assert.rejects(alone.find(code), (error) => error === thrown);
  assert.deepEqual(log, ["rollback"]);
});
