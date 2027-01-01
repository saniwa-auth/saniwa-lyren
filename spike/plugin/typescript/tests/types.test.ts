import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { diagnose, root } from "./support/tsc.ts";

const expected: Record<string, readonly string[]> = {
  "claim-before-reading.ts": ["TS2345 Argument of type 'Reading' is not assignable to parameter of type 'Claiming'."],
  "constructed-admission.ts": [
    "TS2741 Property '#plugin' is missing in type '{ plugin: string; }' but required in type 'Admitted<string>'.",
  ],
  "constructed-receipt.ts": [
    "TS1485 'ClaimReceipt' resolves to a type-only declaration and must be imported using a type-only import when 'verbatimModuleSyntax' is enabled.",
    "TS2673 Constructor of class 'ClaimReceipt' is private and only accessible within the class declaration.",
    "TS1362 'ClaimReceipt' cannot be used as a value because it was exported using 'export type'.",
  ],
  "literal-receipt.ts": ["TS2739 Type '{}' is missing the following properties from type 'ClaimReceipt': #code, #token"],
  "missing-case.ts": ["TS2322 Type '\"unexpected_response\"' is not assignable to type 'never'."],
  "missing-deadline.ts": [
    "TS2741 Property 'deadline' is missing in type '{ owner: ClientId; }' but required in type 'Columns'.",
  ],
  "read-then-write-with-receipts.ts": [
    "TS2322 Type '{ storage: Storage<Columns>; begin: (request: Request) => State<Columns>; next: (state: State<Columns>) => Operation<Columns>; resume: ...; answer: ...; claims: ...; }' is not assignable to type 'Plugin<Columns, State<Columns>>'.",
  ],
  "reset-under-claim-only.ts": [
    "TS2322 Type 'Plugin<Columns, State<Columns>>' is not assignable to type 'ClaimOnlyPlugin<Columns, State<Columns>>'.",
  ],
  "rewritten-state.ts": ["TS2540 Cannot assign to 'kind' because it is a read-only property."],
  "success-by-literal.ts": ["TS2322 Type '{ kind: \"granted\"; }' is not assignable to type 'Answer'."],
  "success-without-receipt.ts": ["TS2554 Expected 2 arguments, but got 1."],
  "swapped-identifiers.ts": ["TS2345 Argument of type 'TokenId' is not assignable to parameter of type 'ClientId'."],
  "unchecked-code.ts": ["TS2322 Type 'string' is not assignable to type 'AuthorizationCode'."],
};

for (const name of readdirSync(join(root, "rejected/types")).sort()) {
  test(`rejects ${name}`, () => {
    const result = diagnose(join(root, "rejected/types", name));
    console.log(`${name}: ${result.diagnostics.join(" | ")}`);
    assert.notEqual(result.status, 0);
    assert.deepEqual(result.diagnostics, expected[name]);
  });
}

test("the gap examples type check", () => {
  for (const name of readdirSync(join(root, "gaps"))) {
    assert.deepEqual(diagnose(join(root, "gaps", name)).diagnostics, []);
  }
});
