import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { appendFileSync, cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseProgram, readProgram } from "./declarations.ts";
import { assertSpecExported } from "./inventory.ts";
import { specModules } from "./spec-modules.ts";

const root = mkdtempSync(join(tmpdir(), "codegen-inventory-"));
after(() => rmSync(root, { recursive: true, force: true }));

const file = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const declared = file("../generated/program/exchange.json");
const program = readProgram(declared);
const modules = specModules(file("../spec"));

test("every definition in spec/ is in the export or expanded into its callers", () => {
  assertSpecExported(modules, program);
  const definitions = modules.flatMap((module) => module.definitions);
  for (const name of ["rule", "initial", "match_client", "put", "choose", "judge"]) {
    assert.ok(definitions.includes(name), name);
  }
  for (const name of ["state", "grant", "client_kind"]) assert.ok(!definitions.includes(name), name);
});

test("a record with comments between its tokens is a type", () => {
  const [records] = specModules(file("lyren/fixture/expected/records/spec"));
  assert.ok(records !== undefined);
  for (const name of ["status", "state", "grant"]) assert.ok(records.names.includes(name), name);
  assert.deepEqual(records.definitions, []);
});

test("a definition that the export lacks is an error", () => {
  const declarations = program.declarations.filter(({ name }) => name !== "revoke");
  assert.throws(
    () => assertSpecExported(modules, { ...program, declarations }),
    /defines "revoke" in "apply", which is not exported/,
  );
});

test("a definition that is listed as expanded must not be in the export", () => {
  const exported = parseProgram(
    JSON.stringify({
      declarations: [
        { kind: "type", name: "side", constructors: [{ name: "left", argument: null }] },
        { kind: "constant", name: "judge", type: { kind: "sum", name: "side" } },
      ],
      tables: [],
    }),
  );
  assert.throws(() => assertSpecExported([], exported), /"judge" is listed as expanded/);
});

const added = join(root, "spec");
cpSync(file("../spec"), added, { recursive: true });
appendFileSync(
  join(added, "access.lyr"),
  "\nlet {pub} skipped_rule : token_status -> token_status :=\n  | s -> s\n",
);

const rejected = (args: readonly string[]): void => {
  const result = spawnSync(process.execPath, args, { encoding: "utf8" });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /defines "skipped_rule" in "access", which is not exported/);
};

test("the TypeScript check finds a rule that the export skips", () => {
  const work = join(root, "typescript");
  mkdirSync(work);
  rejected([
    file("observe.ts"),
    added,
    declared,
    work,
    file("../generated/typescript/exchange.ts"),
  ]);
});

test("the Rust check finds a rule that the export skips", () => {
  const work = join(root, "rust");
  mkdirSync(work);
  rejected([file("observe-rust.ts"), "proofs", added, declared, work, join(root, "unread")]);
});
