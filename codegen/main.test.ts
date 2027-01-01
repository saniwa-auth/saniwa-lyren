import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { mixed, redemption, replaceLine } from "./testdata/exports.ts";

const work = mkdtempSync(join(tmpdir(), "codegen-main-"));
after(() => rmSync(work, { recursive: true, force: true }));

const generate = (name: string, source: string, header: string) => {
  const path = join(work, name);
  writeFileSync(path, source);
  const main = fileURLToPath(new URL("main.ts", import.meta.url));
  return spawnSync(process.execPath, [main, path, header], { encoding: "utf8" });
};

const committed = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

test("generates the committed TypeScript from the redemption export", () => {
  const result = generate("redemption.exp", redemption, "spec/redemption.lyr");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, committed("../generated/typescript/redemption.ts"));
});

test("generates the committed TypeScript from the mixed export", () => {
  const result = generate("mixed.exp", mixed, "codegen/testdata/mixed.lyr");
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, committed("testdata/mixed.ts"));
});

test("reports an error on standard error and writes no output", () => {
  const broken = replaceLine(redemption, 134, "end 132 12", "end 132 11");
  const result = generate("broken.exp", broken, "spec/redemption.lyr");
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /^codegen: line 134: expected "end 132 12"/m);
});
