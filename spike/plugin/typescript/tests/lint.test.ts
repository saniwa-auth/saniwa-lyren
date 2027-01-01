import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { globSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { diagnose, root } from "./support/tsc.ts";

const lint = (paths: readonly string[], config = ".oxlintrc.json") => {
  const run = spawnSync(join(root, "node_modules/.bin/oxlint"), ["-c", config, "--format", "json", ...paths], {
    cwd: root,
    encoding: "utf8",
    timeout: 120_000,
  });
  const report: unknown = JSON.parse(run.stdout);
  assert.ok(typeof report === "object" && report !== null && "diagnostics" in report && Array.isArray(report.diagnostics));
  const diagnostics: readonly unknown[] = report.diagnostics;
  return {
    status: run.status,
    codes: diagnostics.map((found) => {
      assert.ok(typeof found === "object" && found !== null && "code" in found && typeof found.code === "string");
      return found.code;
    }),
  };
};

const expected: Record<string, readonly string[]> = {
  "asserted-receipt.ts": ["typescript(consistent-type-assertions)", "typescript(no-unsafe-type-assertion)"],
  "database-in-plugin.ts": ["eslint(no-restricted-imports)"],
  "domain/primitive.ts": ["saniwa(no-primitive-in-domain)", "saniwa(no-primitive-in-domain)"],
  "explicit-any.ts": ["typescript(no-explicit-any)", "typescript(no-unsafe-return)"],
  "implicit-any.ts": ["typescript(no-unsafe-return)"],
  "non-null.ts": ["typescript(no-non-null-assertion)"],
  "receipt-factory.ts": ["eslint(no-restricted-imports)"],
  "state-literal.ts": ["saniwa(no-state-literal)"],
  "ts-ignore.ts": ["typescript(ban-ts-comment)"],
  "type-predicate.ts": ["saniwa(no-type-predicate)"],
};

for (const name of globSync("**/*.ts", { cwd: join(root, "rejected/lint") }).toSorted()) {
  test(`the compiler accepts ${name} and the linter rejects it`, () => {
    const file = join(root, "rejected/lint", name);
    assert.deepEqual(diagnose(file).diagnostics, []);
    const result = lint([file]);
    console.log(`${name}: ${result.codes.join(" ")}`);
    assert.notEqual(result.status, 0);
    assert.deepEqual(result.codes.toSorted(), expected[name]);
  });
}

test("the sources and tests are clean", () => {
  assert.deepEqual(lint(["src", "tests"]).codes, []);
});

// Documents gaps: these violations pass both the compiler and the linter.
test("the gap examples pass the linter", () => {
  assert.deepEqual(lint(["gaps"]).codes, []);
});

test("the generated confirm functions pass only as a listed file", () => {
  const generated = resolve(root, "../../../generated/typescript/exchange.ts");
  assert.deepEqual(lint([generated], ".oxlintrc.generated.json").codes, []);
});
