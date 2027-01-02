import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";

const work = mkdtempSync(join(tmpdir(), "codegen-table-"));
after(() => rmSync(work, { recursive: true, force: true }));

const file = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const generated = file("../generated/typescript/exchange.ts");
const mixedModule = file("testdata/mixed.ts");

const sum = (name: string) => ({ kind: "sum", name });
const sumType = (name: string, ...constructors: readonly (readonly [string, string?])[]) => ({
  kind: "type",
  name,
  constructors: constructors.map(([constructor, argument]) => ({
    name: constructor,
    argument: argument === undefined ? null : sum(argument),
  })),
});
const constant = (name: string, type: string) => ({ kind: "constant", name, type: sum(type) });
const declared = (name: string, parameters: readonly string[], result: string) => ({
  kind: "function",
  name,
  parameters: parameters.map(sum),
  result: sum(result),
  fallible: false,
});

const program = (name: string, declarations: readonly object[]): string => {
  const path = join(work, `${name}.json`);
  writeFileSync(path, JSON.stringify({ declarations, tables: [] }));
  return path;
};

const side = sumType("side", ["left"], ["right"]);
const mixed = program("mixed", [
  side,
  sumType("box", ["boxed", "side"]),
  constant("default_box", "box"),
  declared("unbox", ["box"], "side"),
  sumType("choice", ["nothing"], ["some_side", "side"]),
  sumType("nested", ["wrapped", "choice"], ["empty"]),
  constant("fallback", "nested"),
  declared("flip", ["side"], "side"),
  declared("pick", ["choice", "side"], "side"),
  declared("wrap", ["side"], "nested"),
  declared("open_flipped", ["nested", "side"], "side"),
]);

const specs = ["--spec", `redemption=${file("../generated/program/redemption.json")}`];
const targets = [
  "decide=observed",
  "check_redirect=observed_check_redirect",
  "check_client=observed_check_client",
  "check_absent_pair=observed_check_absent_pair",
  "check_verifier=observed_check_verifier",
];
const mixedSpec = ["--spec", `mixed=${mixed}`];
const mixedTargets = [
  "fallback=o_fallback",
  "flip=o_flip",
  "pick=o_pick",
  "wrap=o_wrap",
  "open_flipped=o_open",
  "default_box=o_box",
  "unbox=o_unbox",
];

const table = (args: readonly string[]) =>
  spawnSync(process.execPath, [file("table.ts"), ...args], { encoding: "utf8" });

const output = (args: readonly string[]): string => {
  const result = table(args);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout;
};

const rejected = (args: readonly string[], message: RegExp): void => {
  const result = table(args);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, message);
};

const fakeModule = (name: string, source: string): string => {
  const path = join(work, name);
  writeFileSync(path, source);
  return path;
};

const fallbackModule = (name: string, value: string): string =>
  fakeModule(name, `export const fallback = ${value};\n`);

const rejectsFallback = (name: string, value: string, message: RegExp): void => {
  rejected([fallbackModule(name, value), ...mixedSpec, ...mixedTargets], message);
};

test("imports each name from the first module that declares it", () => {
  const sideSpec = ["--spec", `side=${program("side", [side])}`];
  const text = output([mixedModule, ...sideSpec, ...mixedSpec, ...mixedTargets]);
  assert.equal(
    text.slice(0, text.indexOf("\n\n")),
    [
      "let env.core.proof.(elim)",
      "let env.side.(",
      "  left, right, side,",
      ")",
      "let env.mixed.(",
      "  box, boxed, choice, nested, some_side, wrapped,",
      ")",
    ].join("\n"),
  );
});

test("writes a row for every input, including constructor arguments", () => {
  const text = output([generated, ...specs, ...targets]);
  const [, decide = "", checkRedirect = ""] = text.split("\nlet {pub} ");
  const redemption = /\b(redeem|report_replay|reject_client|reject_grant|reject_request)\b/g;
  assert.equal(decide.slice(decide.indexOf("  | x1 x2")).match(redemption)?.length, 144);
  const check = /\bredirect_(allowed|mismatch|missing)\b/g;
  assert.equal(checkRedirect.slice(checkRedirect.indexOf("  | x1 x2")).match(check)?.length, 6);
  assert.match(
    output([mixedModule, ...mixedSpec, ...mixedTargets]),
    /elim \(\| \(y1 : choice\) -> side\) .*\(\| \(z1 : side\) -> elim \(\| \(y2 : side\) -> side\)/,
  );
});

test("writes constants and computed choices from the generated module", () => {
  const text = output([mixedModule, ...mixedSpec, ...mixedTargets]);
  assert.match(text, /\nlet \{pub\} o_box : box := boxed left\n/);
  assert.ok(
    text.endsWith(
      [
        "let {pub} o_unbox : box -> side :=",
        "  | x1 ->",
        "    elim (| (y1 : box) -> side) (| (z1 : side) -> elim (| (y2 : side) -> side) left right z1) x1",
        "",
      ].join("\n"),
    ),
  );
});

test("omits the import of a module that provides no name", () => {
  const unused = ["--spec", `unused=${mixed}`];
  const text = output([generated, ...unused, ...specs, ...targets]);
  assert.doesNotMatch(text, /env\.unused/);
});

test("applies constructors inside nested values", () => {
  const text = output([mixedModule, ...mixedSpec, ...mixedTargets]);
  assert.match(text, /\nlet \{pub\} o_fallback : nested := wrapped \(some_side right\)\n/);
  assert.match(
    text,
    /elim \(\| \(y1 : side\) -> nested\) \(wrapped \(some_side right\)\) \(wrapped \(some_side left\)\) x1/,
  );
});

const rejectsProgram = (name: string, declarations: readonly object[], message: RegExp): void => {
  rejected([mixedModule, "--spec", `${name}=${program(name, declarations)}`], message);
};

test("rejects a program with an unknown key", () => {
  rejectsProgram("key", [{ ...side, extra: true }], /has an unknown key "extra"/);
});

test("rejects a program with an unknown kind", () => {
  rejectsProgram("unknown", [{ ...side, kind: "other" }], /has an unknown kind "other"/);
});

test("rejects a program that refers to a missing type", () => {
  rejectsProgram("missing", [constant("fallback", "nested")], /missing type "nested"/);
});

test("rejects a declaration that is not compared", () => {
  rejected(
    [mixedModule, ...mixedSpec, ...mixedTargets.slice(0, -1)],
    /"unbox" is not compared with the specification/,
  );
});

test("rejects a constant that is not compared", () => {
  rejected(
    [mixedModule, ...mixedSpec, ...mixedTargets.slice(1)],
    /"fallback" is not compared with the specification/,
  );
});

test("rejects a name that the export does not have", () => {
  rejected(
    [generated, ...specs, ...targets, "grant=observed_grant"],
    /"grant" is not a function or constant in the export/,
  );
});

test("rejects a repeated observed name", () => {
  rejected(
    [mixedModule, ...mixedSpec, ...mixedTargets.slice(0, -1), "unbox=o_fallback"],
    /"o_fallback" is not a usable observed name/,
  );
});

test("rejects an observed name that collides with a binder", () => {
  rejected(
    [mixedModule, ...mixedSpec, ...mixedTargets.slice(0, -1), "unbox=x1"],
    /name "x1" collides/,
  );
});

test("rejects an observed name that collides with an import", () => {
  rejected(
    [mixedModule, ...mixedSpec, ...mixedTargets.slice(0, -1), "unbox=nested"],
    /name "nested" collides/,
  );
});

test("rejects arguments without a spec", () => {
  rejected([generated, ...targets], /usage: node codegen\/table\.ts/);
});

test("rejects a target without an observed name", () => {
  rejected([generated, ...specs, "decide"], /usage: node codegen\/table\.ts/);
});

test("rejects a constant with an unknown kind", () => {
  rejectsFallback("kind.mjs", '{ kind: "other" }', /whose kind is not a constructor of "nested"/);
});

test("rejects a constant with an extra property", () => {
  rejectsFallback("extra.mjs", '{ kind: "empty", value: 1 }', /whose properties do not match/);
});

test("rejects a constant without the argument", () => {
  rejectsFallback("short.mjs", '{ kind: "wrapped" }', /whose properties do not match/);
});

test("rejects a nested value that is not a constructor", () => {
  rejectsFallback(
    "nested.mjs",
    '{ kind: "wrapped", value: { kind: "some_side", value: "up" } }',
    /not a constructor of "side"/,
  );
});

test("rejects a missing constant", () => {
  rejected(
    [fakeModule("none.mjs", "export const other = 1;\n"), ...mixedSpec, ...mixedTargets],
    /which is not a value of "nested"/,
  );
});

test("rejects a result that is not a constructor of the result type", () => {
  const path = fakeModule(
    "unknown.mjs",
    'export const fallback = { kind: "empty" };\nexport const flip = () => "up";\n',
  );
  rejected(
    [path, ...mixedSpec, ...mixedTargets],
    /"flip" for \["left"\] gave "up", which is not a constructor of "side"/,
  );
});

test("rejects a module without the function", () => {
  rejected(
    [fallbackModule("only.mjs", '{ kind: "empty" }'), ...mixedSpec, ...mixedTargets],
    /function "flip" is not exported/,
  );
});
