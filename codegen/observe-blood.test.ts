import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const path = (name: string): string => join(import.meta.dirname, name);

test("the observer turns a number into text before it prints the number in a term", () => {
  const work = mkdtempSync(join(tmpdir(), "observe-blood-"));
  try {
    const directory = join(work, "observer");
    execFileSync(process.execPath, [
      path("observe-blood.ts"),
      "program",
      path("../generated/program/exchange.json"),
      path("../generated/blood/exchange.blood"),
      directory,
    ]);
    const source = readdirSync(directory)
      .map((name) => readFileSync(join(directory, name), "utf8"))
      .join("\n");
    assert.ok(source.includes('fn number_text(number: u64) -> str {\n    "${number}"\n}'));
    for (const [pattern, name] of [["AtMost", "at_most"], ["AttemptLimited", "attempt_limited"]]) {
      const arm = `.${pattern}(argument) => "(${name} \${atom(number_text(argument.get()))})",`;
      assert.ok(source.includes(arm), arm);
    }
    assert.doesNotMatch(source, /(?<!number_text)\([\w.]+\.get\(\)\)/);
  } finally {
    rmSync(work, { recursive: true });
  }
});
