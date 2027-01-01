import assert from "node:assert/strict";
import { test } from "node:test";
import { parseExport } from "./export.ts";
import { lowerStandalone } from "./lower.ts";
import { exportText, mixed, redemption, replaceLine, sideNodes } from "./testdata/exports.ts";

const rejects = (source: string, message: RegExp): void => {
  const nodes = parseExport(source);
  assert.throws(() => lowerStandalone(nodes), message);
};

const rejectsLine = (line: number, from: string, to: string, message: RegExp): void => {
  rejects(replaceLine(redemption, line, from, to), message);
};

const rejectsMixedLine = (line: number, from: string, to: string, message: RegExp): void => {
  rejects(replaceLine(mixed, line, from, to), message);
};

const lastMethod = "elim_sum 211 1 74 213 2 81 84";
const boxMatch = "elim_sum 19 1 9 21 1 24";

test("lowers the redemption export in declaration order", () => {
  const { declarations, tables } = lowerStandalone(parseExport(redemption));
  assert.deepEqual(tables, []);
  assert.deepEqual(
    declarations.map(({ kind, name }) => `${kind} ${name}`),
    [
      "type client_kind",
      "type client_authentication",
      "type client_match",
      "type client_check",
      "type code_status",
      "type oauth_version",
      "type redirect_match",
      "type redirect_check",
      "type code_challenge",
      "type verifier_match",
      "type verifier_check",
      "type timeliness",
      "type redemption",
      "function check_redirect",
      "function check_client",
      "function check_absent_pair",
      "function check_verifier",
      "function decide",
    ],
  );
});

test("lowers the mixed export in declaration order", () => {
  const { declarations } = lowerStandalone(parseExport(mixed));
  assert.deepEqual(
    declarations.map(({ kind, name }) => `${kind} ${name}`),
    [
      "type side",
      "type box",
      "constant default_box",
      "function unbox",
      "type choice",
      "type nested",
      "constant fallback",
      "function flip",
      "function pick",
      "function wrap",
      "function open_flipped",
    ],
  );
});

test("lowers an applied constructor and the binder of its method", () => {
  const { declarations } = lowerStandalone(parseExport(mixed));
  const box = { kind: "sum", name: "box" };
  const side = { kind: "sum", name: "side" };
  assert.deepEqual(declarations[2], {
    kind: "constant",
    name: "default_box",
    type: box,
    value: {
      kind: "application",
      constructorName: "boxed",
      argument: { kind: "constructor", name: "left" },
    },
  });
  assert.deepEqual(declarations[3], {
    kind: "function",
    name: "unbox",
    parameters: [box],
    result: side,
    body: {
      kind: "match",
      target: { kind: "argument", index: 0 },
      matched: "box",
      result: side,
      branches: [{ constructorName: "boxed", binding: 1, body: { kind: "binding", binding: 1 } }],
    },
  });
});

test("restores a call to an earlier function", () => {
  const wrap = lowerStandalone(parseExport(mixed)).declarations.find(({ name }) => name === "wrap");
  assert.match(JSON.stringify(wrap), /"kind":"call","callee":"flip"/);
});

test("rejects a sum with parameters", () => {
  rejectsMixedLine(4, "sum 0 2 side", "sum 1 2 side", /line 4: .*has parameters/);
});

test("rejects a sum whose type is not a universe", () => {
  rejectsMixedLine(4, "sum 0 2 side", "sum 0 1 side", /must be "univ"/);
});

test("rejects a mutual sum group", () => {
  rejectsMixedLine(14, "sumgroup 1 9 1 12", "sumgroup 2 9 3 1 12", /mutual or empty sum groups/);
});

test("rejects a sum without constructors", () => {
  rejectsMixedLine(7, "sumgroup 1 3 2 4 5", "sumgroup 1 3 0", /has no constructors/);
});

test("rejects a sum in two sum groups", () => {
  rejectsMixedLine(14, "sumgroup 1 9 1 12", "sumgroup 1 3 2 4 5", /in more than one sumgroup/);
});

test("rejects a sum outside any sum group", () => {
  const source = replaceLine(mixed, 14, "sumgroup 1 9 1 12", "lconst 0");
  rejects(replaceLine(source, 104, "end 102 11", "end 102 10"), /"box" is not in any sumgroup/);
});

test("rejects a constructor outside any sum group", () => {
  rejectsMixedLine(7, "sumgroup 1 3 2 4 5", "sumgroup 1 3 1 4", /"right" is not in any sumgroup/);
});

test("rejects a constructor listed twice", () => {
  rejectsMixedLine(7, "sumgroup 1 3 2 4 5", "sumgroup 1 3 2 4 4", /is listed more than once/);
});

test("rejects a constructor of another sum", () => {
  rejectsLine(85, "ctor 80 80 reject_grant", "ctor 3 80 reject_grant", /belongs to another sum/);
});

test("rejects a constructor whose type is not its sum", () => {
  rejectsLine(
    85,
    "ctor 80 80 reject_grant",
    "ctor 80 3 reject_grant",
    /does not have its sum as type/,
  );
});

test("rejects a constructor argument binder with non-zero flags", () => {
  rejectsMixedLine(11, "key 0", "key 2", /argument binder whose flags are not 0/);
});

test("rejects a constructor that does not return its sum", () => {
  rejectsMixedLine(12, "pi 10 3 9", "pi 10 3 3", /does not return its sum/);
});

test("rejects a recursive constructor", () => {
  rejectsMixedLine(12, "pi 10 3 9", "pi 10 9 9", /"boxed" is recursive/);
});

test("rejects a constructor argument that is not a sum type", () => {
  rejectsMixedLine(12, "pi 10 3 9", "pi 10 1 9", /not a supported sum or record type declared earlier/);
});

test("rejects a constructor that takes a function", () => {
  const source = exportText(2, [
    ...sideNodes,
    "lconst 0",
    "univ 7",
    "sum 0 8 held",
    "key 0",
    "pi 10 3 3",
    "key 0",
    "pi 12 11 9",
    "ctor 9 13 hold",
    "sumgroup 1 9 1 14",
  ]);
  rejects(source, /"hold" takes a function/);
});

test("rejects a constructor with two arguments", () => {
  const source = exportText(2, [
    ...sideNodes,
    "lconst 0",
    "univ 7",
    "sum 0 8 held",
    "key 0",
    "pi 10 3 9",
    "key 0",
    "pi 12 3 11",
    "ctor 9 13 hold",
    "sumgroup 1 9 1 14",
  ]);
  rejects(source, /"hold" takes more than one argument/);
});

test("rejects an application of something that is not a constructor", () => {
  rejectsMixedLine(15, "app 12 4", "app 3 4", /only a constructor or a table can be applied/);
});

test("rejects an application of a constructor without an argument", () => {
  const source = exportText(2, [...sideNodes, "app 4 5", "def 3 7 bad"]);
  rejects(source, /"left" takes no argument/);
});

test("rejects an application argument of another type", () => {
  rejectsMixedLine(15, "app 12 4", "app 12 12", /"boxed" is used without its argument/);
});

test("rejects a constructor with an argument that is not applied", () => {
  rejectsMixedLine(
    16,
    "def 9 14 default_box",
    "def 9 12 default_box",
    /"boxed" is used without its argument/,
  );
});

test("rejects a constant whose value has another type", () => {
  rejectsMixedLine(
    16,
    "def 9 14 default_box",
    "def 3 14 default_box",
    /expected "side" but found "box"/,
  );
});

test("rejects a constant that is not closed", () => {
  const source = exportText(2, [...sideNodes, "key 0", "var 7", "def 3 8 bad"]);
  rejects(source, /variable is not bound/);
});

test("rejects a method that is not a lambda", () => {
  rejectsMixedLine(26, boxMatch, "elim_sum 19 1 9 21 1 23", /method for "boxed" must be a lambda/);
});

test("rejects a method that binds another type", () => {
  rejectsMixedLine(25, "lam 22 3 23", "lam 22 9 23", /binds another type/);
});

test("rejects an implicit method binder", () => {
  rejectsMixedLine(23, "key 0", "key 1", /line 23: a value binder must not be implicit/);
});

test("rejects a method binder that is bound twice", () => {
  rejectsMixedLine(25, "lam 22 3 23", "lam 18 3 23", /binder key is bound twice/);
});

test("rejects a use of a bound value outside its method", () => {
  rejectsMixedLine(27, "lam 18 9 25", "lam 18 9 23", /variable is not bound/);
});

test("rejects a computed value of another type", () => {
  rejectsMixedLine(
    100,
    "elim_sum 96 1 3 98 2 5 4",
    "elim_sum 31 1 3 98 2 5 4",
    /expected "side" but found "choice"/,
  );
});

test("rejects an implicit parameter binder", () => {
  rejectsLine(191, "key 0", "key 1", /line 191: a value binder must not be implicit/);
});

test("rejects a lambda that differs from the parameter type", () => {
  rejectsLine(229, "lam 190 22 227", "lam 190 9 227", /binds another type/);
});

test("rejects a value with fewer lambdas than parameters", () => {
  rejectsLine(230, "def 189 228 decide", "def 189 222 decide", /one lambda per parameter/);
});

test("rejects an unbound variable", () => {
  rejectsLine(197, "var 190", "var 178", /line 197: variable is not bound/);
});

test("rejects a variable of another type", () => {
  rejectsLine(
    215,
    lastMethod,
    "elim_sum 211 1 74 213 2 81 196",
    /expected "redemption" but found "[a-z_]+"/,
  );
});

test("rejects a branch with a constructor of another type", () => {
  rejectsLine(
    215,
    lastMethod,
    "elim_sum 211 1 74 213 2 81 75",
    /expected "redemption" but found "timeliness"/,
  );
});

test("rejects a method count that differs from the constructor count", () => {
  rejectsLine(215, lastMethod, "elim_sum 211 1 74 213 1 81", /must have 2 methods/);
});

test("rejects two motives", () => {
  rejectsMixedLine(26, boxMatch, "elim_sum 19 2 9 21 9 21 1 24", /exactly one motive/);
});

test("rejects a motive that returns another type", () => {
  rejectsMixedLine(22, "lam 20 9 3", "lam 20 9 9", /motive must return "side"/);
});

test("rejects a motive over another type", () => {
  rejectsMixedLine(22, "lam 20 9 3", "lam 20 3 3", /motive does not take the matched type/);
});

test("rejects an unsupported expression", () => {
  rejectsLine(215, lastMethod, "elim_sum 211 1 74 213 2 81 79", /unsupported expression "univ"/);
});

test("rejects a duplicate constructor name", () => {
  rejectsLine(85, "ctor 80 80 reject_grant", "ctor 80 80 redeem", /duplicate name "redeem"/);
});

test("rejects a function named like a type", () => {
  rejectsLine(
    230,
    "def 189 228 decide",
    "def 189 228 timeliness",
    /duplicate name "timeliness"/,
  );
});

test("rejects a name outside the accepted pattern", () => {
  rejectsLine(230, "def 189 228 decide", "def 189 228 Decide", /invalid name "Decide"/);
});

test("rejects an anonymous declaration", () => {
  const source = exportText(1, [
    "lconst 0",
    "univ 1",
    "sum 0 2 _",
    "ctor 3 3 only",
    "sumgroup 1 3 1 4",
  ]);
  rejects(source, /invalid name "_"/);
});
