import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { MEANINGS } from "./declarations.ts";
import { typescriptName } from "./names.ts";

const root = mkdtempSync(join(tmpdir(), "codegen-coverage-"));
after(() => rmSync(root, { recursive: true, force: true }));

const file = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const generated = file("../generated/typescript/exchange.ts");
const declared = file("../generated/program/exchange.json");

type Range = { readonly startOffset: number; readonly endOffset: number; readonly count: number };

type Script = {
  readonly url: string;
  readonly functions: readonly {
    readonly functionName: string;
    readonly ranges: readonly Range[];
  }[];
};

const HELPERS = ["unexpected", "requireTime", "requireCount", "requireRound", ...MEANINGS.map(typescriptName)];
const DEFAULT = /^default:\s+return unexpected\([\w.]+, "\w+"\);$/;
const NOT_A_TABLE = /^catch \{\s+throw new TypeError\("unexpected table"\);\s+\}$/;

const isReport = (value: unknown): value is { readonly result: readonly Script[] } =>
  typeof value === "object" && value !== null && "result" in value && Array.isArray(value.result);

const coverageOf = (directory: string): Script => {
  for (const name of readdirSync(directory)) {
    const report: unknown = JSON.parse(readFileSync(join(directory, name), "utf8"));
    if (!isReport(report)) continue;
    const script = report.result.find(({ url }) => url.endsWith("/typescript/exchange.ts"));
    if (script !== undefined) return script;
  }
  throw new Error("the coverage report does not contain the generated module");
};

test("the cases run every branch of the generated functions", () => {
  const work = join(root, "work");
  const coverage = join(root, "coverage");
  mkdirSync(work);
  mkdirSync(coverage);

  const result = spawnSync(
    process.execPath,
    [file("observe.ts"), file("../spec"), declared, work, generated],
    { encoding: "utf8", env: { ...process.env, NODE_V8_COVERAGE: coverage } },
  );
  assert.equal(result.status, 0, result.stderr);

  const source = readFileSync(generated, "utf8");
  const missed = coverageOf(coverage).functions.flatMap(({ functionName, ranges }) =>
    HELPERS.includes(functionName)
      ? []
      : ranges
          .filter((range) => range.count === 0)
          .map((range) => source.slice(range.startOffset, range.endOffset))
          .filter((text) => !DEFAULT.test(text) && !NOT_A_TABLE.test(text))
          .map((text) => `${functionName}: ${text}`),
  );
  assert.deepEqual(missed, []);
});
