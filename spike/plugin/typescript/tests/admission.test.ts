import assert from "node:assert/strict";
import { test } from "node:test";
import { admit } from "../src/domain/admission.ts";
import { conditionalUpdate } from "../src/domain/plugins/conditional-update.ts";
import { resetThenClaim } from "../src/domain/plugins/reset-then-claim.ts";
import { dropsExpiry, keepsExpiry, type Storage, type OwnerOnly } from "../src/domain/storage.ts";

test("a checked plugin connects without consent", () => {
  assert.equal(admit(conditionalUpdate(keepsExpiry), "verified_only").kind, "admitted");
});

test("an unverified expiry is rejected with the reason", () => {
  const admission = admit(conditionalUpdate(dropsExpiry), "verified_only");
  assert.equal(admission.kind, "rejected");
  assert.deepEqual(admission.kind === "rejected" ? admission.unverified : [], [
    { property: "honors_expiry", evidence: "assumed" },
  ]);
});

test("an unverified plugin connects only with consent", () => {
  assert.equal(admit(resetThenClaim(keepsExpiry), "verified_only").kind, "rejected");
  assert.equal(admit(resetThenClaim(keepsExpiry), "accept_unverified").kind, "admitted");
});

test("a false declaration is accepted", () => {
  const boastful: Storage<OwnerOnly> = { ...dropsExpiry, expiryEvidence: "proved" };
  assert.equal(admit(conditionalUpdate(boastful), "verified_only").kind, "admitted");
});
