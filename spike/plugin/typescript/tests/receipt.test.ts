import assert from "node:assert/strict";
import { test } from "node:test";
import { authorizationCode, tokenId, type Parsed } from "../../../../generated/typescript/exchange.ts";
import { issueReceipt, settleReceipt } from "../src/driver/receipt.ts";
import { forgeWithOverload, copyWithStructuredClone, copyWithObjectAssign } from "../gaps/forged-receipt.ts";
import { forgeThroughDynamicImport } from "../gaps/dynamic-import.ts";

const required = <Value>(parsed: Parsed<Value>): Value => {
  if (parsed.kind !== "ok") throw new RangeError("invalid sample");
  return parsed.value;
};
const code = required(authorizationCode("code"));
const otherCode = required(authorizationCode("other"));
const token = required(tokenId("token"));

const issued = () => {
  const receipt = issueReceipt(1, code, token);
  assert.ok(receipt);
  return receipt;
};

test("a receipt exists only for exactly one updated row", () => {
  assert.equal(issueReceipt(0, code, token), undefined);
  assert.equal(issueReceipt(2, code, token), undefined);
  assert.equal(issueReceipt(null, code, token), undefined);
});

test("a receipt settles once", () => {
  const receipt = issued();
  assert.equal(settleReceipt(receipt, code, token), "settled");
  assert.equal(settleReceipt(receipt, code, token), "not_issued_or_already_settled");
});

test("an unsettled receipt does not settle another exchange", () => {
  assert.equal(settleReceipt(issued(), otherCode, token), "claimed_for_another_exchange");
});

test("copies and forged objects never settle", () => {
  for (const forged of [forgeWithOverload(), copyWithStructuredClone(issued()), copyWithObjectAssign(issued())]) {
    assert.equal(settleReceipt(forged, code, token), "not_issued_or_already_settled");
  }
});

test("calling the factory through a dynamic import is not stopped", async () => {
  const receipt = await forgeThroughDynamicImport(code, token);
  assert.equal(settleReceipt(receipt, code, token), "settled");
});
