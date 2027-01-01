import assert from "node:assert/strict";
import { test } from "node:test";
import { decide } from "../generated/typescript/exchange.ts";
import type { Declaration, Expression, Type } from "./ir.ts";
import { defaultBox, fallback, flip, openFlipped, pick, unbox, wrap } from "./testdata/mixed.ts";
import type { Choice, Nested, Side } from "./testdata/mixed.ts";
import { emitTypeScript } from "./typescript.ts";

const sum = (name: string): Type => ({ kind: "sum", name });

const enumeration = (name: string): Declaration => ({
  kind: "type",
  name,
  constructors: [{ name: `${name}_value`, argument: null }],
});

const argument = (index: number): Expression => ({ kind: "argument", index });

const matching = (target: Expression, matched: string, body: Expression): Expression => ({
  kind: "match",
  target,
  matched,
  result: sum("side"),
  branches: [{ constructorName: `${matched}_value`, binding: null, body }],
});

const defining = (name: string, parameters: readonly string[], body: Expression): Declaration => ({
  kind: "function",
  name,
  parameters: parameters.map(sum),
  result: sum(parameters[0] ?? ""),
  body,
});

const pickFirst = (name: string, parameters: readonly string[]): Declaration =>
  defining(
    name,
    parameters,
    parameters
      .slice(1)
      .reduce<Expression>(
        (rest, type, index) => matching(argument(index + 1), type, rest),
        argument(0),
      ),
  );

const emit = (declarations: readonly Declaration[]): string =>
  emitTypeScript({ declarations, tables: [] }, "source.lyr");

const rejects = (declarations: readonly Declaration[], message: RegExp): void => {
  assert.throws(() => emit(declarations), message);
};

const holder: Declaration = {
  kind: "type",
  name: "holder",
  constructors: [{ name: "hold", argument: sum("side") }],
};

test("numbers all parameters that share a type", () => {
  const output = emit([
    enumeration("side"),
    enumeration("other"),
    pickFirst("pick", ["side", "other", "side"]),
  ]);
  assert.match(output, /\n  side1: Side,\n  other: Other,\n  side2: Side,\n/);
});

test("omits the unexpected helper when nothing matches", () => {
  const output = emit([enumeration("side"), pickFirst("pick", ["side"])]);
  assert.doesNotMatch(output, /unexpected/);
});

test("omits identifier and time types that nothing uses", () => {
  const output = emit([enumeration("side"), pickFirst("pick", ["side"])]);
  assert.doesNotMatch(output, /brand|Parsed|requireTime/);
});

test("rejects an unused parameter", () => {
  rejects(
    [enumeration("side"), defining("pick", ["side", "side"], argument(0))],
    /function "pick" has an unused parameter "side2"/,
  );
});

test("rejects a parameter matched twice", () => {
  const body = matching(argument(0), "side", matching(argument(0), "side", argument(0)));
  rejects([enumeration("side"), defining("pick", ["side"], body)], /matched twice/);
});

test("rejects a parameter matched again inside a computed value", () => {
  const computed = matching(argument(0), "side", argument(0));
  const body = matching(argument(0), "side", matching(computed, "side", argument(0)));
  rejects([enumeration("side"), defining("pick", ["side"], body)], /matched twice/);
});

test("rejects a field of a parameter matched twice", () => {
  const field: Expression = { kind: "field", target: argument(0), record: "pair", field: "one" };
  const body = matching(field, "side", matching(field, "side", argument(0)));
  rejects(
    [enumeration("side"), { ...defining("pick", ["side"], body), name: "pick" }],
    /matched twice/,
  );
});

test("rejects a bound value matched twice", () => {
  const bound: Expression = { kind: "binding", binding: 1 };
  const body: Expression = {
    kind: "match",
    target: argument(0),
    matched: "holder",
    result: sum("side"),
    branches: [
      {
        constructorName: "hold",
        binding: 1,
        body: matching(bound, "side", matching(bound, "side", bound)),
      },
    ],
  };
  rejects(
    [enumeration("side"), holder, { ...defining("pick", ["holder"], body), name: "pick" }],
    /matched twice/,
  );
});

test("rejects types that convert to the same name", () => {
  rejects(
    [enumeration("client_match"), enumeration("client__match")],
    /types "client_match" and "client__match" both become "ClientMatch"/,
  );
});

test("rejects functions that convert to the same name", () => {
  rejects(
    [enumeration("side"), pickFirst("pick_1", ["side"]), pickFirst("pick1", ["side"])],
    /values "pick_1" and "pick1" both become "pick1"/,
  );
});

test("rejects a constant and a function that convert to the same name", () => {
  rejects(
    [
      enumeration("side"),
      {
        kind: "constant",
        name: "pick_1",
        type: sum("side"),
        value: { kind: "constructor", name: "side_value" },
      },
      pickFirst("pick1", ["side"]),
    ],
    /values "pick_1" and "pick1" both become "pick1"/,
  );
});

test("rejects parameters that convert to the same name", () => {
  rejects(
    [enumeration("a"), enumeration("a1"), pickFirst("pick", ["a", "a", "a1"])],
    /both become "a1"/,
  );
});

test("rejects a function named with a reserved word", () => {
  rejects(
    [enumeration("side"), pickFirst("delete", ["side"])],
    /value "delete" becomes "delete", which is reserved/,
  );
});

test("rejects a function named unexpected", () => {
  rejects(
    [enumeration("side"), pickFirst("unexpected", ["side"])],
    /becomes "unexpected", which is reserved/,
  );
});

test("rejects a parameter that becomes a reserved word", () => {
  rejects(
    [enumeration("default"), pickFirst("pick", ["default"])],
    /becomes "default", which is reserved/,
  );
});

test("rejects a parameter that becomes unexpected", () => {
  rejects(
    [enumeration("unexpected"), pickFirst("pick", ["unexpected"])],
    /becomes "unexpected", which is reserved/,
  );
});

const sides: readonly Side[] = ["left", "right"];
const choices: readonly Choice[] = [
  { kind: "nothing" },
  ...sides.map((value): Choice => ({ kind: "some_side", value })),
];
const nestedValues: readonly Nested[] = [
  { kind: "empty" },
  ...choices.map((value): Nested => ({ kind: "wrapped", value })),
];
const other = (side: Side): Side => (side === "left" ? "right" : "left");
const chosen = (choice: Choice, side: Side): Side =>
  choice.kind === "some_side" ? choice.value : side;

test("generated code builds nested values", () => {
  assert.deepEqual(fallback, { kind: "wrapped", value: { kind: "some_side", value: "right" } });
  for (const side of sides) {
    assert.equal(flip(side), other(side));
    assert.deepEqual(wrap(side), {
      kind: "wrapped",
      value: { kind: "some_side", value: other(side) },
    });
  }
});

test("generated code reads the argument of a constructor", () => {
  for (const choice of choices) {
    for (const side of sides) assert.equal(pick(choice, side), chosen(choice, side));
  }
  assert.equal(unbox(defaultBox), "left");
  for (const side of sides) assert.equal(unbox({ kind: "boxed", value: side }), side);
});

test("generated code matches on a computed value", () => {
  for (const nested of nestedValues) {
    for (const side of sides) {
      const inner = nested.kind === "wrapped" ? chosen(nested.value, side) : side;
      assert.equal(openFlipped(nested, side), other(inner));
    }
  }
});

test("generated code names the unknown value of an object", () => {
  assert.throws(
    () => Reflect.apply(pick, undefined, [{ kind: "surprise" }, "left"]),
    { name: "TypeError", message: "unexpected Choice" },
  );
});

test("generated decide throws on an unknown value instead of deciding", () => {
  const facts = [
    "client_accepted",
    "other_client",
    "code_unused",
    "redirect_allowed",
    "verifier_allowed",
    "in_time",
  ];
  assert.throws(() => Reflect.apply(decide, undefined, facts), TypeError);
});
