import assert from "node:assert/strict";
import { test } from "node:test";
import { parseExport } from "./export.ts";
import { redemption, replaceLine } from "./testdata/exports.ts";

const rejects = (source: string, message: RegExp): void => {
  assert.throws(() => parseExport(source), message);
};

const broken = (line: number, from: string, to: string): string =>
  replaceLine(redemption, line, from, to);

test("parses the redemption export", () => {
  const nodes = parseExport(redemption);
  assert.equal(nodes.length, 50);
  assert.equal(nodes[0]?.line, 2);
});

test("rejects an unknown header", () => {
  rejects(broken(1, "lyren export 1", "lyren export 2"), /line 1: expected header/);
});

test("rejects an export without an end line", () => {
  rejects(redemption.replace("end 50 5\n", ""), /truncated export, missing end line/);
});

test("rejects an export cut in the middle of a line", () => {
  rejects(redemption.slice(0, redemption.indexOf("def 31") + 6), /wrong number of arguments/);
});

test("rejects an end line without a newline", () => {
  rejects(redemption.slice(0, -1), /exactly one newline after the end line/);
});

test("rejects a wrong node count", () => {
  rejects(broken(52, "end 50 5", "end 49 5"), /line 52: expected "end 50 5"/);
});

test("rejects a wrong declaration count", () => {
  rejects(broken(52, "end 50 5", "end 50 4"), /line 52: expected "end 50 5"/);
});

test("rejects content after the end line", () => {
  rejects(`${redemption}lconst 0\n`, /exactly one newline after the end line/);
});

test("rejects a forward reference", () => {
  rejects(broken(30, "pi 28 15 21", "pi 28 15 40"), /line 30: reference 40 is not an earlier node/);
});

test("rejects a self reference", () => {
  rejects(broken(30, "pi 28 15 21", "pi 28 15 29"), /reference 29 is not an earlier node/);
});

test("rejects a zero reference", () => {
  rejects(broken(3, "univ 1", "univ 0"), /reference 0 is not an earlier node/);
});

test("rejects an unknown node kind", () => {
  rejects(broken(2, "lconst 0", "nat"), /line 2: unsupported node "nat" in "nat"/);
});

test("rejects an implicit binder key", () => {
  rejects(broken(27, "key 0", "key 1"), /line 27: unsupported binder key/);
});

test("rejects a binder key with a usage", () => {
  rejects(broken(27, "key 0", "key 0 5"), /unsupported binder key/);
});

test("rejects extra arguments", () => {
  rejects(broken(3, "univ 1", "univ 1 1"), /line 3: wrong number of arguments/);
});

test("rejects a malformed integer", () => {
  rejects(broken(2, "lconst 0", "lconst 00"), /"00" is not a decimal integer/);
});

test("rejects a method count larger than the arguments", () => {
  rejects(
    broken(45, "elim_sum 41 1 15 43 2 22 24", "elim_sum 41 1 15 43 3 22 24"),
    /line 45: wrong number of arguments/,
  );
});

test("rejects arguments left after the declared methods", () => {
  rejects(
    broken(45, "elim_sum 41 1 15 43 2 22 24", "elim_sum 41 1 15 43 1 22 24"),
    /line 45: wrong number of arguments/,
  );
});

test("rejects a constructor count that does not match the sum group", () => {
  rejects(broken(7, "sumgroup 1 3 2 4 5", "sumgroup 1 3 3 4 5"), /wrong number of arguments/);
});
