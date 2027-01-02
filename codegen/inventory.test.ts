import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readProgram } from "./declarations.ts";
import { assertBloodDeclared } from "./inventory.ts";

const file = (path: string): string => fileURLToPath(new URL(path, import.meta.url));
const program = readProgram(file("../generated/program/exchange.json"));
const blood = readFileSync(file("../generated/blood/exchange.blood"), "utf8");

const replaced = (from: string, to: string): string => {
  assert.equal(blood.split(from).length, 2, from);
  return blood.replace(from, to);
};

test("accepts the committed Blood", () => {
  assertBloodDeclared(blood, program);
});

test("rejects Blood with a public function that is not declared", () => {
  const added = [
    ["pub fn extra() -> Time {", /has "extra", which is not declared/],
    ["pub fn extra<Key: std.Eq>(key: Key) -> Key {", /has "extra", which is not declared/],
    ["pub fn Time.raw(time: Time) -> u64 {", /has "Time.raw", which is not declared/],
    ["pub fn State.new() -> State {", /has "State.new", which is not declared/],
  ] as const;
  for (const [line, message] of added) {
    assert.throws(() => assertBloodDeclared(`${blood}\n${line}\n}\n`, program), message);
  }
});

test("rejects Blood with an item of an unknown form", () => {
  const added = [
    "fn extra() -> Time {",
    "pub const LIMIT: u64 = 1",
    "impl State {",
    "    pub fn extra() -> Time {",
    "namespace other",
  ];
  for (const line of added) {
    assert.throws(
      () => assertBloodDeclared(`${blood}\n${line}\n`, program),
      /has an unknown item/,
      line,
    );
  }
});

test("rejects Blood whose fallibility differs from the declarations", () => {
  const sources = [
    replaced(
      "pub fn apply(state: State, event: Event) -> State fails { TimeOverflow } {",
      "pub fn apply(state: State, event: Event) -> State {",
    ),
    replaced(
      "pub fn rule(state: State, command: Command) -> Verdict {",
      "pub fn rule(state: State, command: Command) -> Verdict fails { TimeOverflow } {",
    ),
    replaced(
      "pub fn initial() -> State {",
      "pub fn initial() -> State fails { TimeOverflow } {",
    ),
    replaced(
      "pub fn ClientId.new(text: str) -> ClientId fails { EmptyIdentifier } {",
      "pub fn ClientId.new(text: str) -> ClientId {",
    ),
  ];
  for (const source of sources) {
    assert.throws(() => assertBloodDeclared(source, program), /another fallibility/);
  }
});
