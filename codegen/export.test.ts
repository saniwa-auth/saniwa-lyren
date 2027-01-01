import assert from "node:assert/strict";
import { test } from "node:test";
import { parseExport } from "./export.ts";
import { redemption, replaceLine } from "./testdata/exports.ts";

const rejects = (source: string, message: RegExp): void => {
  assert.throws(() => parseExport(source), message);
};

const broken = (line: number, from: string, to: string): string =>
  replaceLine(redemption, line, from, to);

const methods = "elim_sum 19 1 9 21 1 24";

test("parses the redemption export", () => {
  const nodes = parseExport(redemption);
  assert.equal(nodes.length, 132);
  assert.equal(nodes[0]?.line, 2);
});

test("rejects an unknown header", () => {
  rejects(broken(1, "lyren export 1", "lyren export 2"), /line 1: expected header/);
});

test("rejects an export without an end line", () => {
  rejects(redemption.replace("end 132 12\n", ""), /truncated export, missing end line/);
});

test("rejects an export cut in the middle of a line", () => {
  rejects(redemption.slice(0, redemption.indexOf("def 85") + 6), /wrong number of arguments/);
});

test("rejects an end line without a newline", () => {
  rejects(redemption.slice(0, -1), /exactly one newline after the end line/);
});

test("rejects a wrong node count", () => {
  rejects(broken(134, "end 132 12", "end 131 12"), /line 134: expected "end 132 12"/);
});

test("rejects a wrong declaration count", () => {
  rejects(broken(134, "end 132 12", "end 132 11"), /line 134: expected "end 132 12"/);
});

test("rejects content after the end line", () => {
  rejects(`${redemption}lconst 0\n`, /exactly one newline after the end line/);
});

test("rejects a forward reference", () => {
  rejects(broken(12, "pi 10 3 9", "pi 10 3 40"), /line 12: reference 40 is not an earlier node/);
});

test("rejects a self reference", () => {
  rejects(broken(12, "pi 10 3 9", "pi 10 3 11"), /reference 11 is not an earlier node/);
});

test("rejects a forward reference in an application", () => {
  rejects(broken(15, "app 12 4", "app 12 99"), /line 15: reference 99 is not an earlier node/);
});

test("rejects a zero reference", () => {
  rejects(broken(3, "univ 1", "univ 0"), /reference 0 is not an earlier node/);
});

test("rejects an unknown node kind", () => {
  rejects(broken(2, "lconst 0", "effrow"), /line 2: unsupported node "effrow" in "effrow"/);
});

test("says that natural numbers are not supported", () => {
  rejects(broken(2, "lconst 0", "nat"), /unsupported node "nat", natural numbers/);
});

test("says that records are not supported", () => {
  rejects(broken(12, "pi 10 3 9", "sigma 10 3 9"), /unsupported node "sigma", records and pairs/);
});

test("rejects an implicit binder key", () => {
  rejects(broken(11, "key 0", "key 1"), /line 11: unsupported binder key/);
});

test("rejects a binder key with a usage", () => {
  rejects(broken(11, "key 0", "key 0 5"), /unsupported binder key/);
});

test("rejects extra arguments", () => {
  rejects(broken(3, "univ 1", "univ 1 1"), /line 3: wrong number of arguments/);
});

test("rejects a malformed integer", () => {
  rejects(broken(2, "lconst 0", "lconst 00"), /"00" is not a decimal integer/);
});

test("rejects a method count larger than the arguments", () => {
  rejects(broken(26, methods, "elim_sum 19 1 9 21 2 24"), /line 26: wrong number of arguments/);
});

test("rejects arguments left after the declared methods", () => {
  rejects(broken(26, methods, "elim_sum 19 1 9 21 0 24"), /line 26: wrong number of arguments/);
});

test("rejects a constructor count that does not match the sum group", () => {
  rejects(broken(7, "sumgroup 1 3 2 4 5", "sumgroup 1 3 3 4 5"), /wrong number of arguments/);
});
