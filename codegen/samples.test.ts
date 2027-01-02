import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { casesFor } from "./cases.ts";
import { fieldOf, PROBES, type Datum } from "./data.ts";
import { parseProgram, readProgram, type Program } from "./declarations.ts";
import { combine, FULL_PRODUCT_LIMIT, pairwise, sampler } from "./samples.ts";

const range = (size: number): readonly number[] => [...Array(size).keys()];

const sum = (name: string) => ({ kind: "sum", name });
const record = (name: string) => ({ kind: "record", name });
const sumType = (name: string, ...constructors: readonly (readonly [string, object?])[]) => ({
  kind: "type",
  name,
  constructors: constructors.map(([constructor, argument]) => ({
    name: constructor,
    argument: argument ?? null,
  })),
});
const recordType = (name: string, fields: Readonly<Record<string, object>>) => ({
  kind: "record",
  name,
  fields: Object.entries(fields).map(([field, type]) => ({ name: field, type })),
});
const number = (meaning: string) => ({ kind: "number", meaning });
const tableType = (field: string) => ({ kind: "table", record: "world", field });
const tableOf = (field: string, value: string, empty: string) => ({
  record: "world",
  field,
  key: "token_id",
  value: sum(value),
  empty,
});

const program = (declarations: readonly object[], tables: readonly object[] = []): Program =>
  parseProgram(JSON.stringify({ declarations, tables }));

const constructorName = (datum: Datum): string => {
  assert.ok(datum.kind === "constructor");
  return datum.name;
};

const assertPairs = (
  sets: readonly (readonly number[])[],
  rows: readonly (readonly number[])[],
): void => {
  for (const [left, first] of sets.entries()) {
    for (const [right, second] of sets.entries()) {
      if (left >= right) continue;
      const found = new Set(rows.map((row) => `${row[left]} ${row[right]}`));
      assert.equal(found.size, first.length * second.length, `sets ${left} and ${right}`);
    }
  }
};

test("pairwise rows cover every pair of values with far fewer rows than the product", () => {
  const sets = [3, 4, 2, 5, 3].map(range);
  const rows = pairwise(sets);
  assertPairs(sets, rows);
  assert.ok(rows.length <= 30, `${rows.length} rows`);
  assert.deepEqual(pairwise(sets), rows);
});

test("the marked sets are combined in full", () => {
  const sets = [3, 2, 3, 12].map(range);
  const rows = pairwise(sets, [0, 1, 2]);
  assertPairs(sets, rows);
  assert.equal(new Set(rows.map((row) => row.slice(0, 3).join(" "))).size, 3 * 2 * 3);
  assert.ok(rows.length <= 40, `${rows.length} rows`);
});

test("a small product is taken in full and a single set keeps every value", () => {
  assert.equal(combine([3, 4].map(range)).length, 12);
  assert.equal(combine([range(FULL_PRODUCT_LIMIT + 1)]).length, FULL_PRODUCT_LIMIT + 1);
  assert.deepEqual(pairwise([range(3)]), [[0], [1], [2]]);
});

const small = program([
  sumType("colour", ["red"], ["green"], ["blue"]),
  recordType("ticket", {
    owner: number("client_id"),
    holder: number("client_id"),
    ends: number("time"),
    colour: sum("colour"),
  }),
  sumType("slot", ["vacant"], ["held", record("ticket")]),
]);

test("the values of a type include every constructor", () => {
  const { samples, parameters } = sampler(small);
  assert.deepEqual(
    [...new Set(samples({ kind: "sum", name: "slot" }).map(constructorName))],
    ["vacant", "held"],
  );
  const rows = parameters([
    { kind: "sum", name: "colour" },
    { kind: "sum", name: "slot" },
    { kind: "record", name: "ticket" },
  ]);
  const shapes = rows.map(([colour, slot]) => {
    assert.ok(colour !== undefined && slot !== undefined);
    return `${constructorName(colour)} ${constructorName(slot)}`;
  });
  assert.equal(new Set(shapes).size, 3 * 2);
});

test("a function of enumerations gets every combination", () => {
  const colours = { kind: "sum", name: "colour" } as const;
  assert.equal(sampler(small).parameters([colours, colours, colours, colours]).length, 3 ** 4);
});

test("the values of a record stay far below the product of its fields", () => {
  const rows = sampler(small).samples({ kind: "record", name: "ticket" });
  assert.ok(rows.length >= 4 * 3 && rows.length <= 2 * 4 * 3, `${rows.length} rows`);
});

const withTables = program(
  [
    sumType("seat", ["free"], ["taken"]),
    sumType("lamp", ["off"], ["dim"], ["lit"]),
    recordType("world", {
      clock: number("time"),
      seats: tableType("seats"),
      lamps: tableType("lamps"),
    }),
  ],
  [tableOf("seats", "seat", "free"), tableOf("lamps", "lamp", "off")],
);

test("tables that hold one constructor are combined in full, at every key", () => {
  const held = (datum: Datum | undefined): string => {
    assert.ok(datum?.kind === "table");
    const names = datum.entries.map(([, value]) => constructorName(value));
    return names.length === PROBES.length && new Set(names).size === 1 ? `${names[0]}` : "";
  };
  const combined = new Set(
    sampler(withTables)
      .samples({ kind: "record", name: "world" })
      .map((world) => {
        assert.ok(world.kind === "record");
        return [held(world.fields.get("seats")), held(world.fields.get("lamps"))].join(" ");
      }),
  );
  for (const seat of ["free", "taken"]) {
    for (const lamp of ["off", "dim", "lit"]) assert.ok(combined.has(`${seat} ${lamp}`));
  }
});

test("some tables hold different values per key and leave a key out", () => {
  const tables = sampler(withTables).samples({ kind: "table", record: "world", field: "lamps" });
  const mixed = tables.filter((datum) => {
    assert.ok(datum.kind === "table");
    const names = new Set(datum.entries.map(([, value]) => constructorName(value)));
    return names.size > 1 && datum.entries.length < PROBES.length;
  });
  assert.ok(mixed.length > 0);
});

const exchange = readProgram(
  fileURLToPath(new URL("../generated/program/exchange.json", import.meta.url)),
);

const argumentsOf = (name: string): readonly (readonly Datum[])[] =>
  casesFor(exchange).flatMap((current) =>
    current.kind === "call" && current.name === name ? [current.arguments] : [],
  );

const numberIn = (datum: Datum | undefined): number => {
  assert.ok(datum?.kind === "natural");
  return datum.value;
};

const entryAt = (holder: Datum, field: string, key: number): Datum | undefined => {
  const held = fieldOf(holder, field);
  assert.ok(held.kind === "table");
  return held.entries.find(([at]) => at === key)?.[1];
};

const argumentOf = (datum: Datum | undefined): Datum | null =>
  datum?.kind === "constructor" ? datum.argument : null;

const isOngoing = (access: Datum, session: number): boolean => {
  const status = entryAt(access, "sessions", session);
  return status !== undefined && constructorName(status) === "session_ongoing";
};

test("judge_access gets tokens that are refused only for their end or only for their status", () => {
  const found = new Set(
    argumentsOf("judge_access").flatMap(([state, access, token]) => {
      assert.ok(state !== undefined && access !== undefined);
      if (state.kind === "constant" || access.kind === "constant") return [];
      const terms = argumentOf(entryAt(access, "terms", numberIn(token)));
      const issued = argumentOf(entryAt(state, "tokens", numberIn(token)));
      if (terms === null || issued === null) return [];
      if (!isOngoing(access, numberIn(fieldOf(terms, "session")))) return [];
      const status = constructorName(fieldOf(issued, "status"));
      const late = numberIn(fieldOf(state, "clock")) - numberIn(fieldOf(terms, "expires_at"));
      return [`${status} ${late}`];
    }),
  );
  for (const expected of ["active -1", "active 0", "active 1", "revoked -1"]) {
    assert.ok(found.has(expected), expected);
  }
});

test("grant_access gets lifetimes at the limit and just over it, with no other reason to refuse", () => {
  const found = new Set(
    argumentsOf("grant_access").flatMap(([state, access, grant]) => {
      assert.ok(state !== undefined && access !== undefined && grant !== undefined);
      if (state.kind === "constant" || access.kind === "constant") return [];
      if (argumentOf(entryAt(access, "terms", numberIn(fieldOf(grant, "token")))) !== null) return [];
      if (!isOngoing(access, numberIn(fieldOf(grant, "session")))) return [];
      const lifetime =
        numberIn(fieldOf(grant, "expires_at")) - numberIn(fieldOf(state, "clock"));
      return lifetime > 0 ? [lifetime - numberIn(fieldOf(grant, "longest"))] : [];
    }),
  );
  for (const over of [0, 1]) assert.ok(found.has(over), `${over}`);
});

test("a type without sample values is an error", () => {
  const recursive = program([sumType("chain", ["end"], ["link", sum("chain")])]);
  assert.throws(
    () => sampler(recursive).samples({ kind: "sum", name: "chain" }),
    /"chain" is recursive/,
  );
  const hollow = program([sumType("nothing")]);
  assert.throws(
    () => sampler(hollow).samples({ kind: "sum", name: "nothing" }),
    /"nothing" has no constructor/,
  );
});
