import assert from "node:assert/strict";
import { test } from "node:test";
import { decide } from "../generated/typescript/redemption.ts";
import type { Declaration, Expression } from "./ir.ts";
import { emitTypeScript } from "./typescript.ts";

const enumeration = (name: string): Declaration => ({
  kind: "enumeration",
  name,
  constructors: [`${name}_value`],
});

const identity = (name: string, parameters: readonly string[]): Declaration => {
  const body: Expression = { kind: "argument", index: 0 };
  return { kind: "function", name, parameters, result: parameters[0] ?? "", body };
};

const rejects = (declarations: readonly Declaration[], message: RegExp): void => {
  assert.throws(() => emitTypeScript(declarations, "source.lyr"), message);
};

test("numbers all parameters that share a type", () => {
  const output = emitTypeScript(
    [enumeration("side"), enumeration("other"), identity("pick", ["side", "other", "side"])],
    "source.lyr",
  );
  assert.match(output, /\n  side1: Side,\n  other: Other,\n  side2: Side,\n/);
});

test("omits the unexpected helper when nothing matches", () => {
  const output = emitTypeScript(
    [enumeration("side"), identity("pick", ["side"])],
    "source.lyr",
  );
  assert.doesNotMatch(output, /unexpected/);
});

test("rejects types that convert to the same name", () => {
  rejects(
    [enumeration("client_match"), enumeration("client__match")],
    /types "client_match" and "client__match" both become "ClientMatch"/,
  );
});

test("rejects functions that convert to the same name", () => {
  rejects(
    [enumeration("side"), identity("pick_1", ["side"]), identity("pick1", ["side"])],
    /functions "pick_1" and "pick1" both become "pick1"/,
  );
});

test("rejects parameters that convert to the same name", () => {
  rejects(
    [enumeration("a"), enumeration("a1"), identity("pick", ["a", "a", "a1"])],
    /both become "a1"/,
  );
});

test("rejects a function named with a reserved word", () => {
  rejects(
    [enumeration("side"), identity("delete", ["side"])],
    /function "delete" becomes "delete", which is reserved/,
  );
});

test("rejects a function named unexpected", () => {
  rejects(
    [enumeration("side"), identity("unexpected", ["side"])],
    /becomes "unexpected", which is reserved/,
  );
});

test("rejects a parameter that becomes a reserved word", () => {
  rejects(
    [enumeration("default"), identity("pick", ["default"])],
    /becomes "default", which is reserved/,
  );
});

test("rejects a parameter that becomes unexpected", () => {
  rejects(
    [enumeration("unexpected"), identity("pick", ["unexpected"])],
    /becomes "unexpected", which is reserved/,
  );
});

test("generated decide throws on an unknown value instead of deciding", () => {
  assert.throws(
    () => Reflect.apply(decide, undefined, ["code_unused", "other_client", "in_time"]),
    TypeError,
  );
});
