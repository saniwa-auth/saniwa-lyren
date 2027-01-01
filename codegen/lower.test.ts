import assert from "node:assert/strict";
import { test } from "node:test";
import { parseExport } from "./export.ts";
import { lower } from "./lower.ts";
import {
  computedMatch,
  constructorWithArgument,
  exportText,
  redemption,
  replaceLine,
} from "./testdata/exports.ts";

const rejects = (source: string, message: RegExp): void => {
  const nodes = parseExport(source);
  assert.throws(() => lower(nodes), message);
};

const rejectsLine = (line: number, from: string, to: string, message: RegExp): void => {
  rejects(replaceLine(redemption, line, from, to), message);
};

const outerMethod = "elim_sum 41 1 15 43 2 22 24";

test("lowers the redemption export in declaration order", () => {
  const program = lower(parseExport(redemption));
  assert.deepEqual(
    program.map(({ kind, name }) => [kind, name]),
    [
      ["enumeration", "code_status"],
      ["enumeration", "client_match"],
      ["enumeration", "timeliness"],
      ["enumeration", "redemption"],
      ["function", "decide"],
    ],
  );
});

test("rejects a sum with parameters", () => {
  rejectsLine(4, "sum 0 2 code_status", "sum 1 2 code_status", /line 4: .*has parameters/);
});

test("rejects a sum whose type is not a universe", () => {
  rejectsLine(4, "sum 0 2 code_status", "sum 0 1 code_status", /must be "univ"/);
});

test("rejects a mutual sum group", () => {
  rejectsLine(13, "sumgroup 1 9 2 10 11", "sumgroup 2 9 3 2 10 11", /mutual or empty sum groups/);
});

test("rejects a sum without constructors", () => {
  rejectsLine(7, "sumgroup 1 3 2 4 5", "sumgroup 1 3 0", /has no constructors/);
});

test("rejects a sum in two sum groups", () => {
  rejectsLine(13, "sumgroup 1 9 2 10 11", "sumgroup 1 3 2 4 5", /in more than one sumgroup/);
});

test("rejects a sum outside any sum group", () => {
  const source = replaceLine(redemption, 7, "sumgroup 1 3 2 4 5", "lconst 0");
  rejects(replaceLine(source, 52, "end 50 5", "end 50 4"), /"code_status" is not in any sumgroup/);
});

test("rejects a constructor outside any sum group", () => {
  rejectsLine(7, "sumgroup 1 3 2 4 5", "sumgroup 1 3 1 4", /"code_redeemed" is not in any sumgroup/);
});

test("rejects a constructor listed twice", () => {
  rejectsLine(7, "sumgroup 1 3 2 4 5", "sumgroup 1 3 2 4 4", /is listed more than once/);
});

test("rejects a constructor of another sum", () => {
  rejectsLine(11, "ctor 9 9 same_client", "ctor 3 9 same_client", /belongs to another sum/);
});

test("rejects a constructor whose type is not its sum", () => {
  rejectsLine(11, "ctor 9 9 same_client", "ctor 9 3 same_client", /does not have its sum as type/);
});

test("rejects a constructor with an argument", () => {
  rejects(constructorWithArgument, /constructor "wrap" takes an argument/);
});

test("rejects a match on a computed value", () => {
  rejects(computedMatch, /match on a computed value/);
});

test("rejects a function without parameters", () => {
  rejectsLine(51, "def 31 49 decide", "def 21 22 decide", /"decide" has no parameters/);
});

test("rejects a value with fewer lambdas than parameters", () => {
  rejectsLine(51, "def 31 49 decide", "def 31 46 decide", /one lambda per parameter/);
});

test("rejects a lambda domain that differs from the parameter type", () => {
  rejectsLine(50, "lam 32 3 48", "lam 32 9 48", /lambda domain differs/);
});

test("rejects a parameter binder with non-zero flags", () => {
  rejectsLine(33, "key 0", "key 2", /line 33: a parameter binder must have flags 0/);
});

test("rejects a binder key bound twice", () => {
  rejectsLine(49, "lam 33 9 47", "lam 32 9 47", /binder key is bound twice/);
});

test("rejects an unbound variable", () => {
  rejectsLine(36, "var 33", "var 26", /line 36: variable is not a bound parameter/);
});

test("rejects a variable of another type", () => {
  rejectsLine(
    46,
    "elim_sum 38 1 3 40 2 44 23",
    "elim_sum 38 1 3 40 2 44 35",
    /type mismatch, expected "redemption"/,
  );
});

test("rejects a branch with a constructor of another type", () => {
  rejectsLine(
    45,
    outerMethod,
    "elim_sum 41 1 15 43 2 22 17",
    /constructor "expired" is not of type "redemption"/,
  );
});

test("rejects a method count that differs from the constructor count", () => {
  rejectsLine(45, outerMethod, "elim_sum 41 1 15 43 1 22", /must have 2 methods/);
});

test("rejects two motives", () => {
  rejectsLine(
    45,
    outerMethod,
    "elim_sum 41 2 15 43 15 43 2 22 24",
    /exactly one motive/,
  );
});

test("rejects a motive that returns another type", () => {
  rejectsLine(44, "lam 42 15 21", "lam 42 15 3", /motive must return "redemption"/);
});

test("rejects a motive over another type", () => {
  rejectsLine(44, "lam 42 15 21", "lam 42 3 21", /motive does not take the matched type/);
});

test("rejects an unsupported expression", () => {
  rejectsLine(45, outerMethod, "elim_sum 41 1 15 43 2 22 20", /unsupported expression "univ"/);
});

test("rejects a duplicate constructor name", () => {
  rejectsLine(25, "ctor 21 21 reject", "ctor 21 21 redeem", /duplicate name "redeem"/);
});

test("rejects a function named like an enumeration", () => {
  rejectsLine(51, "def 31 49 decide", "def 31 49 timeliness", /duplicate name "timeliness"/);
});

test("rejects a name outside the accepted pattern", () => {
  rejectsLine(51, "def 31 49 decide", "def 31 49 Decide", /invalid name "Decide"/);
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
