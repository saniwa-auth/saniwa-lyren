import assert from "node:assert/strict";
import { test } from "node:test";

import { CompatibilityDate, CompatibilityFlag, RuntimeName, StorageKind, WorkerdVersion } from "./brand.ts";
import { err } from "./result.ts";
import { Configuration, InScope, OutOfScope, SUPPORTED } from "./scope.ts";

test("the supported configuration is in scope", () => {
  const established = InScope.establish({ ...SUPPORTED });
  assert.equal(established.kind, "ok");
  assert.ok(established.kind === "ok");
  assert.deepEqual(InScope.configuration(established.value), SUPPORTED);
});

const outside: readonly (readonly [Partial<Configuration>, OutOfScope])[] = [
  [{ runtime: RuntimeName.of("node") }, OutOfScope.runtime(RuntimeName.of("node"))],
  [{ workerdVersion: WorkerdVersion.of("1.0.0") }, OutOfScope.workerdVersion(WorkerdVersion.of("1.0.0"))],
  [
    { compatibilityDate: CompatibilityDate.of("2027-01-01") },
    OutOfScope.compatibilityDate(CompatibilityDate.of("2027-01-01")),
  ],
  [{ compatibilityFlags: [] }, OutOfScope.compatibilityFlags([])],
  [
    { compatibilityFlags: [...SUPPORTED.compatibilityFlags, CompatibilityFlag.of("another")] },
    OutOfScope.compatibilityFlags([...SUPPORTED.compatibilityFlags, CompatibilityFlag.of("another")]),
  ],
  [{ storage: StorageKind.of("durable_object_kv") }, OutOfScope.storage(StorageKind.of("durable_object_kv"))],
];

test("each difference from the supported configuration is out of scope", () => {
  for (const [change, reason] of outside) {
    assert.deepEqual(InScope.establish({ ...SUPPORTED, ...change }), err(reason));
  }
});

test("a configuration is read only with every member", () => {
  assert.deepEqual(Configuration.parse(JSON.parse(JSON.stringify(SUPPORTED))), SUPPORTED);
  for (const member of Object.keys(SUPPORTED)) {
    assert.equal(Configuration.parse({ ...SUPPORTED, [member]: undefined }), undefined, member);
  }
  assert.equal(Configuration.parse({ ...SUPPORTED, compatibilityFlags: [1] }), undefined);
  assert.equal(Configuration.parse(null), undefined);
});

test("a value that establish did not make is not in scope", () => {
  // @ts-expect-error The brand cannot be written outside the module.
  const forged: InScope = { configuration: SUPPORTED };
  assert.ok(forged);
});
