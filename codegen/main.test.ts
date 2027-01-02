import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseExport } from "./export.ts";
import { lowerStandalone } from "./lower.ts";
import { BASE, FIELDS, READBACK } from "./modules.ts";
import { exchange, mixed, replaceLine } from "./testdata/exports.ts";
import { emitTypeScript } from "./typescript.ts";

const root = mkdtempSync(join(tmpdir(), "codegen-main-"));
after(() => rmSync(root, { recursive: true, force: true }));

const file = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const committed = (path: string): string => readFileSync(file(path), "utf8");

const directory = (name: string): string => {
  const path = join(root, name);
  mkdirSync(path);
  copyFileSync(file("testdata/exchange.exp"), join(path, `${FIELDS}.exp`));
  copyFileSync(file("testdata/standard.exp"), join(path, `${BASE}.exp`));
  return path;
};

const main = (command: string, work: string) =>
  spawnSync(process.execPath, [file("main.ts"), command, file("../spec"), work], {
    encoding: "utf8",
  });

test("writes the modules that the checker exports", () => {
  const work = join(root, "modules");
  mkdirSync(work);
  const result = main("modules", work);
  assert.equal(result.status, 0, result.stderr);
  assert.match(
    readFileSync(join(work, `${FIELDS}.lyr`), "utf8"),
    /\nlet \{pub\} representation_field_0_0 : grant -> nat := \| r -> r\.client\n/,
  );
  assert.match(
    readFileSync(join(work, `${BASE}.lyr`), "utf8"),
    /^let env\.core\.num\.\(\n  nat,\n\)\n/,
  );
  assert.equal(readFileSync(join(work, "rules.lyr"), "utf8"), committed("../spec/rules.lyr"));
});

test("generates the committed TypeScript from the exchange export", () => {
  const result = main("typescript", directory("typescript"));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, committed("../generated/typescript/exchange.ts"));
});

test("generates the committed program from the exchange export", () => {
  const result = main("program", directory("program"));
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, committed("../generated/program/exchange.json"));
});

test("generates the committed program from a standalone export", () => {
  const result = spawnSync(
    process.execPath,
    [file("main.ts"), "standalone", file("testdata/redemption.exp")],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, committed("../generated/program/redemption.json"));
});

test("writes a proof for every generated function and constant", () => {
  const work = directory("readback");
  const result = main("readback", work);
  assert.equal(result.status, 0, result.stderr);
  const readback = readFileSync(join(work, `${READBACK}.lyr`), "utf8");
  const proofs = [...readback.matchAll(/^let \{pub\} same_([a-z_]+)/gm)].map(([, name]) => name);
  const generated = [...readback.matchAll(/^let \{pub\} gen_([a-z_]+)/gm)].map(([, name]) => name);
  assert.deepEqual(proofs, generated);
  assert.equal(proofs.length, 21);
});

test("generates the committed TypeScript from the mixed export", () => {
  const program = lowerStandalone(parseExport(mixed));
  assert.equal(
    emitTypeScript(program, "codegen/testdata/mixed.lyr"),
    committed("testdata/mixed.ts"),
  );
});

test("reports an error on standard error and writes no output", () => {
  const work = directory("broken");
  const lines = exchange.split("\n").length;
  const end = exchange.split("\n")[lines - 2] ?? "";
  writeFileSync(
    join(work, `${FIELDS}.exp`),
    replaceLine(exchange, lines - 1, end, "end 1 1"),
  );
  const result = main("typescript", work);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /^codegen: line [0-9]+: expected "end [0-9]+ [0-9]+"/m);
});

test("rejects an unknown command", () => {
  const result = main("redemption", directory("command"));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /usage: node codegen\/main\.ts/);
});
