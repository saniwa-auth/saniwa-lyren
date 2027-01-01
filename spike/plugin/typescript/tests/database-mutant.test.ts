import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { admit } from "../src/domain/admission.ts";
import { conditionalUpdate } from "../src/domain/plugins/conditional-update.ts";
import { keepsExpiry } from "../src/domain/storage.ts";

// The real driver is loaded with the one condition removed from its claim, so the copy cannot drift.
let mutated = 0;
registerHooks({
  load: (url, context, nextLoad) => {
    const loaded = nextLoad(url, context);
    if (!url.endsWith("/src/driver/database.ts")) return loaded;
    const source = typeof loaded.source === "string" ? loaded.source : new TextDecoder().decode(loaded.source ?? undefined);
    const changed = source.replace(" AND used_by IS NULL", "");
    assert.notEqual(changed, source);
    mutated += 1;
    return { ...loaded, source: changed };
  },
});

test("a claim without its condition lets several requests win", async () => {
  const { race, request, trials } = await import("./support/database.ts");
  const admission = admit(conditionalUpdate(keepsExpiry), "verified_only");
  assert.ok(admission.kind === "admitted");
  const winners = await race("mutant_claim", "gated", async (driver, name, token) =>
    (await driver.exchange(admission.admitted, name, request(token))).kind,
  );
  assert.equal(mutated, 1);
  assert.ok(Object.keys(winners).every((count) => Number(count) >= 2));
  assert.equal(Object.values(winners).reduce((sum, count) => sum + count, 0), trials);
});
