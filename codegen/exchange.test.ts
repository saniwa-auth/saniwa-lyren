import assert from "node:assert/strict";
import { test } from "node:test";
import {
  apply,
  authorizationCode,
  clientId,
  initial,
  put,
  rule,
  stateCodesAt,
  stateTokensAt,
  time,
  tokenId,
  type CodeState,
  type Parsed,
  type State,
} from "../generated/typescript/exchange.ts";

const accept = <Value>(parsed: Parsed<Value>): Value => {
  assert.equal(parsed.kind, "ok");
  if (parsed.kind !== "ok") throw new Error("rejected");
  return parsed.value;
};

const code = accept(authorizationCode("code"));
const unused: CodeState = {
  kind: "unused",
  value: { client: accept(clientId("client")), expiresAt: accept(time(2)) },
};

test("identifiers reject an empty string", () => {
  for (const create of [authorizationCode, clientId, tokenId]) {
    assert.deepEqual(create(""), { kind: "rejected" });
    assert.deepEqual(create("a"), { kind: "ok", value: "a" });
  }
});

test("a time rejects everything but a safe integer from 0", () => {
  for (const value of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53]) {
    assert.deepEqual(time(value), { kind: "rejected" });
  }
  for (const value of [0, Number.MAX_SAFE_INTEGER]) {
    assert.deepEqual(time(value), { kind: "ok", value });
  }
});

test("passing time beyond the safe integers throws instead of rounding", () => {
  const last: State = { ...initial, clock: accept(time(Number.MAX_SAFE_INTEGER)) };
  assert.throws(() => apply(last, { kind: "time_passed" }), RangeError);
});

test("a key that a table does not have reads as the initial value", () => {
  assert.deepEqual(stateCodesAt(initial.codes, code), { kind: "absent" });
  assert.deepEqual(stateTokensAt(initial.tokens, accept(tokenId("token"))), { kind: "no_token" });
});

test("an update writes a copy and keeps the original", () => {
  const table = put(initial.codes, code, unused);
  assert.deepEqual([...table], [[code, unused]]);
  assert.equal(initial.codes.size, 0);

  const issued = apply(initial, {
    kind: "code_issued",
    value: { code, client: accept(clientId("client")), expiresAt: accept(time(2)) },
  });
  assert.deepEqual([...issued.codes], [[code, unused]]);
  assert.equal(initial.codes.size, 0);
});

test("a value of no declared type throws instead of deciding", () => {
  const settings = { kind: "settings_of", value: "reject_only" };
  assert.throws(
    () => Reflect.apply(rule, undefined, [settings, initial, { kind: "refresh" }]),
    TypeError,
  );
});
