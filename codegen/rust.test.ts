import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseExport } from "./export.ts";
import type { Declaration, Expression, Program, Type } from "./ir.ts";
import { lowerStandalone } from "./lower.ts";
import { BASE, FIELDS } from "./modules.ts";
import { emitRust, fallibleNames } from "./rust.ts";
import { mixed } from "./testdata/exports.ts";

const root = mkdtempSync(join(tmpdir(), "codegen-rust-"));
after(() => rmSync(root, { recursive: true, force: true }));

const file = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

const sum = (name: string): Type => ({ kind: "sum", name });
const time: Type = { kind: "number", meaning: "time" };
const holder: Type = { kind: "record", name: "holder" };

const enumeration = (name: string, ...constructors: readonly string[]): Declaration => ({
  kind: "type",
  name,
  constructors: (constructors.length === 0 ? [`${name}_value`] : constructors).map(
    (constructor) => ({ name: constructor, argument: null }),
  ),
});

const record = (name: string, ...fields: readonly string[]): Declaration => ({
  kind: "record",
  name,
  fields: fields.map((field) => ({ name: field, type: time })),
});

const argument = (index: number): Expression => ({ kind: "argument", index });

const identity = (name: string, ...parameters: readonly string[]): Declaration => ({
  kind: "function",
  name,
  parameters: parameters.map(sum),
  result: sum(parameters[0] ?? ""),
  body: parameters.slice(1).reduce<Expression>(
    (rest, type, index) => ({
      kind: "match",
      target: argument(index + 1),
      matched: type,
      result: sum(parameters[0] ?? ""),
      branches: [{ constructorName: `${type}_value`, binding: null, body: rest }],
    }),
    argument(0),
  ),
});

const emit = (...declarations: readonly Declaration[]): string =>
  emitRust({ declarations, tables: [] }, "source.lyr");

const rejects = (message: RegExp, ...declarations: readonly Declaration[]): void => {
  assert.throws(() => emit(...declarations), message);
};

const reading: Expression = { kind: "field", target: argument(0), record: "holder", field: "at" };

const stamped = (at: Expression): Expression => ({
  kind: "record",
  name: "holder",
  fields: [at, { kind: "time", value: 0 }],
});

const calling = (callee: string, value: Expression): Expression => ({
  kind: "call",
  callee,
  arguments: [value],
  result: holder,
});

const onHolder = (name: string, body: Expression): Declaration => ({
  kind: "function",
  name,
  parameters: [holder],
  result: holder,
  body,
});

const clocks: Program = {
  declarations: [
    record("holder", "at", "since"),
    onHolder("tick", stamped({ kind: "successor", argument: reading })),
    onHolder("relay", calling("tick", argument(0))),
    onHolder("twice", calling("tick", calling("relay", argument(0)))),
    onHolder("kept", stamped(reading)),
  ],
  tables: [],
};

test("rejects names that become keywords", () => {
  rejects(/type "self" becomes "Self", which is reserved/, enumeration("self"));
  rejects(
    /value "match" becomes "match", which is reserved/,
    enumeration("side"),
    identity("match", "side"),
  );
  rejects(/field of "pair" "type" becomes "type"/, record("pair", "type", "other"));
  rejects(
    /parameter of "pick" with type "gen" becomes "gen"/,
    enumeration("gen"),
    identity("pick", "gen"),
  );
});

test("rejects names that the standard prelude already uses", () => {
  rejects(/type "option" becomes "Option", which is reserved/, enumeration("option"));
  rejects(
    /variant of "outcome" "some" becomes "Some"/,
    enumeration("outcome", "some", "nothing"),
  );
  rejects(
    /value "drop" becomes "drop"/,
    enumeration("side"),
    identity("drop", "side"),
  );
  assert.throws(
    () => emitRust(lowerStandalone(parseExport(mixed)), "codegen/testdata/mixed.lyr"),
    /type "box" becomes "Box", which is reserved/,
  );
});

test("rejects names that collide after conversion", () => {
  rejects(
    /types "client_match" and "client__match" both become "ClientMatch"/,
    enumeration("client_match"),
    enumeration("client__match"),
  );
  rejects(
    /variant of "side"s "a_b" and "a__b" both become "AB"/,
    enumeration("side", "a_b", "a__b"),
  );
  rejects(
    /parameter of "pick" with types "a" and "a1" both become "a1"/,
    enumeration("a"),
    enumeration("a1"),
    identity("pick", "a", "a", "a1"),
  );
  rejects(/types "time" and "Time" both become "Time"/, enumeration("time"), record("r", "x", "y"), {
    kind: "constant",
    name: "start",
    type: { kind: "record", name: "r" },
    value: {
      kind: "record",
      name: "r",
      fields: [
        { kind: "time", value: 0 },
        { kind: "time", value: 0 },
      ],
    },
  });
  assert.throws(
    () =>
      emitRust(
        {
          declarations: [...clocks.declarations, onHolder("next_time", argument(0))],
          tables: [],
        },
        "source.lyr",
      ),
    /values "next_time" and "next_time" both become "next_time"/,
  );
});

test("rejects an unused parameter", () => {
  rejects(
    /function "pick" has an unused parameter "side2"/,
    enumeration("side"),
    {
      kind: "function",
      name: "pick",
      parameters: [sum("side"), sum("side")],
      result: sum("side"),
      body: argument(0),
    },
  );
});

test("marks the functions that add to a time directly or through a call", () => {
  assert.deepEqual([...fallibleNames(clocks)].sort(), ["relay", "tick", "twice"]);
  const output = emitRust(clocks, "source.lyr");
  assert.match(
    output,
    /\n\npub fn tick\(holder: &Holder\) -> Result<Holder, TimeOverflow> \{\n    Ok\(/,
  );
  assert.match(output, /at: next_time\(&holder\.at\)\?/);
  assert.match(output, /-> Result<Holder, TimeOverflow> \{\n    tick\(holder\)\n\}/);
  assert.match(output, /\n    tick\(&relay\(holder\)\?\)\n/);
  assert.match(output, /#\[must_use\]\npub fn kept\(holder: &Holder\) -> Holder \{/);
});

test("omits the helpers that nothing uses", () => {
  const output = emit(enumeration("side"), identity("pick", "side"));
  assert.doesNotMatch(output, /BTreeMap|Time|EmptyIdentifier|next_time/);
});

test("generates the committed Rust from the exchange export", () => {
  copyFileSync(file("testdata/exchange.exp"), join(root, `${FIELDS}.exp`));
  copyFileSync(file("testdata/standard.exp"), join(root, `${BASE}.exp`));
  const result = spawnSync(
    process.execPath,
    [file("main.ts"), "rust", file("../spec"), root],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    result.stdout,
    readFileSync(file("../generated/rust/src/exchange.rs"), "utf8"),
  );
});
