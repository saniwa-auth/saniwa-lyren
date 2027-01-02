import assert from "node:assert/strict";
import { test } from "node:test";
import { decide } from "../generated/typescript/exchange.ts";
import { defaultBox, fallback, flip, openFlipped, pick, unbox, wrap } from "./testdata/mixed.ts";
import type { Choice, Nested, Side } from "./testdata/mixed.ts";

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
