import assert from "node:assert/strict";
import { test } from "node:test";

import { Count, PluginName, WorkerdVersion } from "./brand.ts";
import { connectUnverified, type UnverifiedProvider } from "./development.ts";
import * as index from "./index.ts";
import { DEFAULT_RUNS } from "./items.ts";
import type { Plugin } from "./plugin.ts";
import { ItemError } from "./record.ts";
import { err, ok } from "./result.ts";
import { judgeExchange, judgeIssue } from "./rule-judge.ts";
import { authorizationCode, clientId, time, tokenId, type Grant, type Parsed, type Spent } from "./rules.ts";
import { OutOfScope, SUPPORTED } from "./scope.ts";
import { Found, type TransactionStorage } from "./storage.ts";
import { memoryBinding } from "./testing/memory.ts";
import { recordOf } from "./testing/record.ts";
import { connect, VerificationError, Verified, type Provider } from "./verified.ts";

const known = <Value>(parsed: Parsed<Value>): Value => {
  if (parsed.kind !== "ok") throw new TypeError("not a value");
  return parsed.value;
};

type Tables = Map<string, Found<Grant, Spent>>;

const plugin: Plugin<Tables, Grant, Spent> = {
  name: PluginName.of("memory"),
  open: (codes): TransactionStorage<Grant, Spent> => ({
    issue: ({ code, granted }) => {
      codes.set(code, Found.unused(granted));
      return ok("saved");
    },
    find: (code) => ok(codes.get(code) ?? Found.absent()),
    exchange: ({ code, spent }) => {
      codes.set(code, Found.used(spent));
      return ok("exchanged");
    },
    revoke: () => ok("revoked"),
  }),
};

const record = recordOf("memory");

test("a record of the plugin connects it", () => {
  const verified = Verified.of(JSON.parse(JSON.stringify(record)), plugin);
  assert.ok(verified.kind === "ok");
  const provider = connect(verified.value);
  assert.equal(provider.kind, "verified");

  const tables: Tables = new Map();
  const code = known(authorizationCode("code"));
  const issuance = {
    code,
    client: known(clientId("client")),
    expiresAt: known(time(1)),
    version: "oauth_2_1",
    challenge: "with_challenge",
    kind: "confidential",
    nonce: "without_nonce",
  } as const;
  const presentation = {
    code,
    client: issuance.client,
    token: known(tokenId("token")),
    authentication: "authenticated",
    redirect: "same_redirect_uri",
    verifier: "verifier_matches",
  } as const;
  const issued = provider.issue(tables, code, judgeIssue(known(time(0)), issuance, memoryBinding));
  assert.equal(issued.kind, "ok");
  const exchanged = provider.exchange(tables, code, judgeExchange(known(time(0)), presentation, memoryBinding));
  assert.ok(exchanged.kind === "ok" && exchanged.value.kind === "granted");
  assert.equal(tables.get(code)?.kind, "used");
});

test("a plugin without a usable record is not connected", () => {
  const without = record.items.filter((item) => item.name !== "interleavings");
  const reduced = record.items.map((item) => (item.name === "sequential" ? { ...item, runs: 1 } : item));
  const elsewhere = { ...record, scope: { ...SUPPORTED, workerdVersion: "1.0.0" } };
  const cases: readonly (readonly [unknown, VerificationError])[] = [
    [undefined, VerificationError.missingRecord()],
    [null, VerificationError.missingRecord()],
    [{ ...record, digest: "none" }, VerificationError.unreadableRecord()],
    [
      elsewhere,
      VerificationError.unsupportedConfiguration(OutOfScope.workerdVersion(WorkerdVersion.of("1.0.0"))),
    ],
    [{ ...record, plugin: "another" }, VerificationError.anotherPlugin(PluginName.of("another"))],
    [{ ...record, items: without }, VerificationError.incompleteItems(ItemError.missing("interleavings"))],
    [
      { ...record, items: [...record.items, record.items[0]] },
      VerificationError.incompleteItems(ItemError.repeated("operations")),
    ],
    [
      { ...record, items: reduced },
      VerificationError.incompleteItems(ItemError.tooFewRuns("sequential", Count.of(1), DEFAULT_RUNS.sequential)),
    ],
  ];
  for (const [value, error] of cases) assert.deepEqual(Verified.of(value, plugin), err(error), error.kind);
});

test("only the verified types reach a verified provider", () => {
  const production = (provider: Provider<Tables, Grant, Spent>) => provider.kind;
  const unverified: UnverifiedProvider<Tables, Grant, Spent> = connectUnverified(plugin);
  assert.equal(unverified.kind, "unverified");
  // @ts-expect-error An unverified provider is another type.
  assert.equal(production(unverified), "unverified");
  // @ts-expect-error The brand of a provider cannot be written outside the module.
  const forgedProvider: Provider<Tables, Grant, Spent> = { ...unverified, kind: "verified" };
  // @ts-expect-error The brand of a verification cannot be written outside the module.
  const forgedVerified: Verified<Tables, Grant, Spent> = { plugin };
  assert.ok(forgedProvider && forgedVerified);
});

test("the public entry exports no way around a connection", () => {
  const exported = Object.keys(index);
  for (const name of [
    "issue",
    "exchange",
    "issueInTransaction",
    "exchangeInTransaction",
    "issuePort",
    "exchangePort",
    "drive",
    "driveInTransaction",
    "advance",
    "connectUnverified",
  ]) {
    assert.ok(!exported.includes(name), name);
  }
  assert.ok(exported.includes("connect") && exported.includes("conform"));
});
