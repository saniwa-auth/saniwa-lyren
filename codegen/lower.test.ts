import assert from "node:assert/strict";
import { test } from "node:test";
import { parseExport } from "./export.ts";
import { lowerStandalone } from "./lower.ts";
import { exportText, redemption, replaceLine, sideNodes } from "./testdata/exports.ts";

const rejects = (source: string, message: RegExp): void => {
  const nodes = parseExport(source);
  assert.throws(() => lowerStandalone(nodes), message);
};

const rejectsLine = (line: number, from: string, to: string, message: RegExp): void => {
  rejects(replaceLine(redemption, line, from, to), message);
};

const lastMethod = "elim_sum 108 1 60 110 2 67 70";
const settingsMatch = "elim_sum 19 1 9 21 1 24";

test("lowers the redemption export in declaration order", () => {
  const { declarations, tables } = lowerStandalone(parseExport(redemption));
  assert.deepEqual(tables, []);
  assert.deepEqual(
    declarations.map(({ kind, name }) => `${kind} ${name}`),
    [
      "type replay_by_other_client",
      "type settings",
      "constant default_settings",
      "function on_other_client_replay",
      "type client_authentication",
      "type client_match",
      "type code_status",
      "type redirect_match",
      "type verifier_match",
      "type timeliness",
      "type redemption",
      "function decide",
    ],
  );
});

test("lowers an applied constructor and the binder of its method", () => {
  const { declarations } = lowerStandalone(parseExport(redemption));
  const settings = { kind: "sum", name: "settings" };
  const choice = { kind: "sum", name: "replay_by_other_client" };
  assert.deepEqual(declarations[2], {
    kind: "constant",
    name: "default_settings",
    type: settings,
    value: {
      kind: "application",
      constructorName: "settings_of",
      argument: { kind: "constructor", name: "reject_only" },
    },
  });
  assert.deepEqual(declarations[3], {
    kind: "function",
    name: "on_other_client_replay",
    parameters: [settings],
    result: choice,
    body: {
      kind: "match",
      target: { kind: "argument", index: 0 },
      matched: "settings",
      result: choice,
      branches: [{ constructorName: "settings_of", binding: 1, body: { kind: "binding", binding: 1 } }],
    },
  });
});

test("restores a call to an earlier function", () => {
  const decide = lowerStandalone(parseExport(redemption)).declarations.at(-1);
  assert.match(JSON.stringify(decide), /"kind":"call","callee":"on_other_client_replay"/);
});

test("rejects a sum with parameters", () => {
  rejectsLine(
    4,
    "sum 0 2 replay_by_other_client",
    "sum 1 2 replay_by_other_client",
    /line 4: .*has parameters/,
  );
});

test("rejects a sum whose type is not a universe", () => {
  rejectsLine(
    4,
    "sum 0 2 replay_by_other_client",
    "sum 0 1 replay_by_other_client",
    /must be "univ"/,
  );
});

test("rejects a mutual sum group", () => {
  rejectsLine(14, "sumgroup 1 9 1 12", "sumgroup 2 9 3 1 12", /mutual or empty sum groups/);
});

test("rejects a sum without constructors", () => {
  rejectsLine(7, "sumgroup 1 3 2 4 5", "sumgroup 1 3 0", /has no constructors/);
});

test("rejects a sum in two sum groups", () => {
  rejectsLine(14, "sumgroup 1 9 1 12", "sumgroup 1 3 2 4 5", /in more than one sumgroup/);
});

test("rejects a sum outside any sum group", () => {
  const source = replaceLine(redemption, 14, "sumgroup 1 9 1 12", "lconst 0");
  rejects(
    replaceLine(source, 134, "end 132 12", "end 132 11"),
    /"settings" is not in any sumgroup/,
  );
});

test("rejects a constructor outside any sum group", () => {
  rejectsLine(
    7,
    "sumgroup 1 3 2 4 5",
    "sumgroup 1 3 1 4",
    /"revoke_tokens" is not in any sumgroup/,
  );
});

test("rejects a constructor listed twice", () => {
  rejectsLine(7, "sumgroup 1 3 2 4 5", "sumgroup 1 3 2 4 4", /is listed more than once/);
});

test("rejects a constructor of another sum", () => {
  rejectsLine(71, "ctor 66 66 reject_grant", "ctor 3 66 reject_grant", /belongs to another sum/);
});

test("rejects a constructor whose type is not its sum", () => {
  rejectsLine(
    71,
    "ctor 66 66 reject_grant",
    "ctor 66 3 reject_grant",
    /does not have its sum as type/,
  );
});

test("rejects a constructor argument binder with non-zero flags", () => {
  rejectsLine(11, "key 0", "key 2", /argument binder whose flags are not 0/);
});

test("rejects a constructor that does not return its sum", () => {
  rejectsLine(12, "pi 10 3 9", "pi 10 3 3", /does not return its sum/);
});

test("rejects a recursive constructor", () => {
  rejectsLine(12, "pi 10 3 9", "pi 10 9 9", /"settings_of" is recursive/);
});

test("rejects a constructor argument that is not a sum type", () => {
  rejectsLine(12, "pi 10 3 9", "pi 10 1 9", /not a supported sum or record type declared earlier/);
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
  rejectsLine(15, "app 12 4", "app 3 4", /only a constructor or a table can be applied/);
});

test("rejects an application of a constructor without an argument", () => {
  const source = exportText(2, [...sideNodes, "app 4 5", "def 3 7 bad"]);
  rejects(source, /"left" takes no argument/);
});

test("rejects an application argument of another type", () => {
  rejectsLine(
    15,
    "app 12 4",
    "app 12 12",
    /"settings_of" is used without its argument/,
  );
});

test("rejects a constructor with an argument that is not applied", () => {
  rejectsLine(
    16,
    "def 9 14 default_settings",
    "def 9 12 default_settings",
    /"settings_of" is used without its argument/,
  );
});

test("rejects a constant whose value has another type", () => {
  rejectsLine(
    16,
    "def 9 14 default_settings",
    "def 3 14 default_settings",
    /expected "replay_by_other_client" but found "settings"/,
  );
});

test("rejects a constant that is not closed", () => {
  const source = exportText(2, [...sideNodes, "key 0", "var 7", "def 3 8 bad"]);
  rejects(source, /variable is not bound/);
});

test("rejects a method that is not a lambda", () => {
  rejectsLine(
    26,
    settingsMatch,
    "elim_sum 19 1 9 21 1 23",
    /method for "settings_of" must be a lambda/,
  );
});

test("rejects a method that binds another type", () => {
  rejectsLine(25, "lam 22 3 23", "lam 22 9 23", /binds another type/);
});

test("rejects an implicit method binder", () => {
  rejectsLine(23, "key 0", "key 1", /line 23: a value binder must not be implicit/);
});

test("rejects a method binder that is bound twice", () => {
  rejectsLine(25, "lam 22 3 23", "lam 18 3 23", /binder key is bound twice/);
});

test("rejects a use of a bound value outside its method", () => {
  rejectsLine(27, "lam 18 9 25", "lam 18 9 23", /variable is not bound/);
});

test("rejects a computed value of another type", () => {
  rejectsLine(
    122,
    "elim_sum 118 1 3 120 2 70 68",
    "elim_sum 67 1 3 120 2 70 68",
    /expected "replay_by_other_client" but found "redemption"/,
  );
});

test("rejects an implicit parameter binder", () => {
  rejectsLine(87, "key 0", "key 1", /line 87: a value binder must not be implicit/);
});

test("rejects a lambda that differs from the parameter type", () => {
  rejectsLine(132, "lam 86 9 130", "lam 86 3 130", /binds another type/);
});

test("rejects a value with fewer lambdas than parameters", () => {
  rejectsLine(133, "def 85 131 decide", "def 85 124 decide", /one lambda per parameter/);
});

test("rejects an unbound variable", () => {
  rejectsLine(94, "var 87", "var 16", /line 94: variable is not bound/);
});

test("rejects a variable of another type", () => {
  rejectsLine(
    112,
    lastMethod,
    "elim_sum 108 1 60 110 2 67 93",
    /expected "redemption" but found "client_authentication"/,
  );
});

test("rejects a branch with a constructor of another type", () => {
  rejectsLine(
    112,
    lastMethod,
    "elim_sum 108 1 60 110 2 67 61",
    /expected "redemption" but found "timeliness"/,
  );
});

test("rejects a method count that differs from the constructor count", () => {
  rejectsLine(112, lastMethod, "elim_sum 108 1 60 110 1 67", /must have 2 methods/);
});

test("rejects two motives", () => {
  rejectsLine(26, settingsMatch, "elim_sum 19 2 9 21 9 21 1 24", /exactly one motive/);
});

test("rejects a motive that returns another type", () => {
  rejectsLine(22, "lam 20 9 3", "lam 20 9 9", /motive must return "replay_by_other_client"/);
});

test("rejects a motive over another type", () => {
  rejectsLine(22, "lam 20 9 3", "lam 20 3 3", /motive does not take the matched type/);
});

test("rejects an unsupported expression", () => {
  rejectsLine(112, lastMethod, "elim_sum 108 1 60 110 2 67 65", /unsupported expression "univ"/);
});

test("rejects a duplicate constructor name", () => {
  rejectsLine(71, "ctor 66 66 reject_grant", "ctor 66 66 redeem", /duplicate name "redeem"/);
});

test("rejects a function named like a type", () => {
  rejectsLine(
    133,
    "def 85 131 decide",
    "def 85 131 timeliness",
    /duplicate name "timeliness"/,
  );
});

test("rejects a name outside the accepted pattern", () => {
  rejectsLine(133, "def 85 131 decide", "def 85 131 Decide", /invalid name "Decide"/);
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
