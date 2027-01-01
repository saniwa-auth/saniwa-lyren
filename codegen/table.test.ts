import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { redemption, replaceLine } from "./testdata/exports.ts";

const work = mkdtempSync(join(tmpdir(), "codegen-table-"));
after(() => rmSync(work, { recursive: true, force: true }));

const exported = fileURLToPath(new URL("testdata/redemption.exp", import.meta.url));
const generated = fileURLToPath(
  new URL("../generated/typescript/redemption.ts", import.meta.url),
);

const table = (modulePath: string, functionName = "decide", exportPath = exported) => {
  const script = fileURLToPath(new URL("table.ts", import.meta.url));
  return spawnSync(
    process.execPath,
    [script, exportPath, modulePath, functionName, "redemption"],
    { encoding: "utf8" },
  );
};

const fakeModule = (name: string, source: string): string => {
  const path = join(work, name);
  writeFileSync(path, source);
  return path;
};

const rejected = (modulePath: string, message: RegExp, functionName?: string): void => {
  const result = table(modulePath, functionName);
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, message);
};

const timeliness = (unused: string, late: string): string =>
  `elim (| (y3 : timeliness) -> redemption) ${unused} ${late} x3`;

const status = (unused: string, redeemed: string): string =>
  `elim (| (y1 : code_status) -> redemption) (${unused}) (${redeemed}) x1`;

const client = (same: string, different: string): string =>
  `elim (| (y2 : client_match) -> redemption) (${same}) (${different}) x2`;

test("writes the table of observed results for every input", () => {
  const result = table(generated);
  assert.equal(result.status, 0, result.stderr);
  const rejectBoth = timeliness("reject", "reject");
  const rows = status(
    client(timeliness("redeem", "reject"), rejectBoth),
    client(timeliness("report_replay", "report_replay"), rejectBoth),
  );
  assert.equal(
    result.stdout,
    [
      "let env.core.proof.(elim)",
      "let env.redemption.(",
      "  client_match, code_status, redeem, redemption, reject, report_replay, timeliness,",
      ")",
      "",
      "let {pub} observed : code_status -> client_match -> timeliness -> redemption :=",
      "  | x1 x2 x3 ->",
      `    ${rows}`,
      "",
    ].join("\n"),
  );
});

test("rejects a result that is not a constructor of the result type", () => {
  const path = fakeModule("unknown.mjs", 'export const decide = () => "granted";\n');
  rejected(path, /returned "granted" .*not a constructor of "redemption"/);
});

test("rejects a result that is not a string", () => {
  const path = fakeModule("missing-result.mjs", "export const decide = () => undefined;\n");
  rejected(path, /not a constructor of "redemption"/);
});

test("rejects a function that the export does not have", () => {
  rejected(generated, /function "grant" is not in the export/, "grant");
});

test("rejects a module without the function", () => {
  const path = fakeModule("empty.mjs", "export const other = 1;\n");
  rejected(path, /function "decide" is not exported/);
});

test("rejects a name that the table module binds", () => {
  const renamed = replaceLine(redemption, 25, "ctor 21 21 reject", "ctor 21 21 x1");
  const result = table(generated, "decide", fakeModule("collision.exp", renamed));
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /name "x1" collides/);
});
