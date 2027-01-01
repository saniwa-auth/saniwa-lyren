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
const generated = file("../generated/typescript/redemption.ts");
const mixedModule = file("testdata/mixed.ts");

const specs = [
  "--spec",
  `settings=${file("testdata/settings.exp")}`,
  "--spec",
  `redemption=${file("testdata/redemption.exp")}`,
];
const targets = [
  "decide=observed",
  "default_settings=observed_default",
  "on_other_client_replay=observed_choice",
];
const mixedSpec = ["--spec", `mixed=${file("testdata/mixed.exp")}`];
const mixedTargets = [
  "fallback=o_fallback",
  "flip=o_flip",
  "pick=o_pick",
  "wrap=o_wrap",
  "open_flipped=o_open",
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
  const text = output([generated, ...specs, ...targets]);
  assert.equal(
    text.slice(0, text.indexOf("\n\n")),
    [
      "let env.core.proof.(elim)",
      "let env.settings.(",
      "  reject_only, replay_by_other_client, revoke_tokens, settings, settings_of,",
      ")",
      "let env.redemption.(",
      "  client_authentication, client_match, code_status, redeem, redemption, redirect_match, reject_client, reject_grant, report_replay, timeliness, verifier_match,",
      ")",
    ].join("\n"),
  );
});

test("writes a row for every input, including constructor arguments", () => {
  const text = output([generated, ...specs, ...targets]);
  const decide = text.slice(text.indexOf("  | x1 x2"), text.indexOf("let {pub} observed_default"));
  assert.equal(decide.match(/\b(redeem|report_replay|reject_client|reject_grant)\b/g)?.length, 128);
  assert.match(decide, /elim \(\| \(y1 : settings\) -> redemption\) \(\| \(z1 : replay_by_other/);
});

test("writes constants and computed choices from the generated module", () => {
  const text = output([generated, ...specs, ...targets]);
  assert.match(text, /\nlet \{pub\} observed_default : settings := settings_of reject_only\n/);
  assert.ok(
    text.endsWith(
      [
        "let {pub} observed_choice : settings -> replay_by_other_client :=",
        "  | x1 ->",
        "    elim (| (y1 : settings) -> replay_by_other_client) (| (z1 : replay_by_other_client) -> elim (| (y2 : replay_by_other_client) -> replay_by_other_client) reject_only revoke_tokens z1) x1",
        "",
      ].join("\n"),
    ),
  );
});

test("omits the import of a module that provides no name", () => {
  const unused = ["--spec", `unused=${file("testdata/mixed.exp")}`];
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

test("rejects a declaration that is not compared", () => {
  rejected(
    [generated, ...specs, ...targets.slice(0, 2)],
    /"on_other_client_replay" is not compared with the specification/,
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
    [generated, ...specs, ...targets.slice(0, 2), "on_other_client_replay=observed"],
    /"observed" is not a usable observed name/,
  );
});

test("rejects an observed name that collides with a binder", () => {
  rejected(
    [generated, ...specs, ...targets.slice(0, 2), "on_other_client_replay=x1"],
    /name "x1" collides/,
  );
});

test("rejects an observed name that collides with an import", () => {
  rejected(
    [generated, ...specs, ...targets.slice(0, 2), "on_other_client_replay=settings"],
    /name "settings" collides/,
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
