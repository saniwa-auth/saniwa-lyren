import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { redemption, replaceLine } from "./testdata/exports.ts";

const work = mkdtempSync(join(tmpdir(), "codegen-main-"));
after(() => rmSync(work, { recursive: true, force: true }));

const generate = (name: string, source: string) => {
  const path = join(work, name);
  writeFileSync(path, source);
  const main = fileURLToPath(new URL("main.ts", import.meta.url));
  return spawnSync(process.execPath, [main, path, "spec/redemption.lyr"], { encoding: "utf8" });
};

test("generates the committed TypeScript from the redemption export", () => {
  const committed = new URL("../generated/typescript/redemption.ts", import.meta.url);
  const result = generate("redemption.exp", redemption);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, readFileSync(committed, "utf8"));
});

test("reports an error on standard error and writes no output", () => {
  const result = generate("broken.exp", replaceLine(redemption, 52, "end 50 5", "end 50 4"));
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /^codegen: line 52: expected "end 50 5"/m);
});
