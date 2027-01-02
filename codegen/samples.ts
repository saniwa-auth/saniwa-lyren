import { natural, PROBES, record, table, tagged, type Datum } from "./data.ts";
import {
  isEnumeration,
  type Meaning,
  type Program,
  type RecordType,
  type Table,
  type Type,
} from "./declarations.ts";
import { declarationOf, holdsTable, tableOf } from "./proofs.ts";

// Identifiers stay within PROBES, and they are few so that equal ones are frequent.
// The first identifiers of different kinds differ, so that taking one for another is visible.
// The first time is the latest, so that an entry made from first values has not expired.
const NUMBERS: Readonly<Record<Meaning, readonly number[]>> = {
  authorization_code: [1, 2],
  client_id: [2, 1],
  token_id: [1, 2],
  session_id: [2, 1],
  user_id: [1, 2],
  login_id: [2, 1],
  browser_id: [1, 2],
  time: [3, 0, 1, 2],
  duration: [0, 1, 2],
};

// The sample entries of a table end at the first time, so these are before, at and after their end.
const TIMES_AROUND_THE_END = [2, 3, 4];

export const FULL_PRODUCT_LIMIT = 64;

export const product = <Value>(
  sets: readonly (readonly Value[])[],
): readonly (readonly Value[])[] =>
  sets.reduce<readonly (readonly Value[])[]>(
    (rows, set) => rows.flatMap((row) => set.map((value) => [...row, value])),
    [[]],
  );

const cycle = <Value>(values: readonly Value[], index: number): readonly Value[] =>
  values.slice(index % values.length, (index % values.length) + 1);

export const pairwise = <Value>(
  sets: readonly (readonly Value[])[],
  exhaustive: readonly number[] = [],
): readonly (readonly Value[])[] => {
  if (sets.length < 2) return product(sets);
  const key = (left: number, first: number, right: number, second: number): string =>
    left < right ? `${left}:${first} ${right}:${second}` : `${right}:${second} ${left}:${first}`;
  const pairs = sets.flatMap((set, left) =>
    sets.slice(left + 1).flatMap((other, offset) => {
      const right = left + 1 + offset;
      return set.flatMap((_, first) =>
        other.map((_, second) => [left, first, right, second] as const),
      );
    }),
  );
  const uncovered = new Set(pairs.map((pair) => key(...pair)));
  const rows: (readonly Value[])[] = [];
  const addRow = (chosen: Map<number, number>): void => {
    for (const [position, set] of sets.entries()) {
      if (chosen.has(position)) continue;
      let best = 0;
      let most = -1;
      for (const step of set.keys()) {
        // Starting at another value in each row keeps ties from repeating the first value.
        const candidate = (rows.length + step) % set.length;
        const gain = [...chosen].filter(([other, value]) =>
          uncovered.has(key(other, value, position, candidate)),
        ).length;
        if (gain > most) [best, most] = [candidate, gain];
      }
      chosen.set(position, best);
    }
    for (const [position, value] of chosen) {
      for (const [other, otherValue] of chosen) {
        if (position < other) uncovered.delete(key(position, value, other, otherValue));
      }
    }
    rows.push(sets.flatMap((set, position) => cycle(set, chosen.get(position) ?? 0)));
  };

  const seeded = exhaustive.map((position) =>
    (sets[position] ?? []).map((_, index) => [position, index] as const),
  );
  for (const seed of exhaustive.length > 0 ? product(seeded) : []) addRow(new Map(seed));
  for (const [left, first, right, second] of pairs) {
    if (!uncovered.has(key(left, first, right, second))) continue;
    addRow(
      new Map([
        [left, first],
        [right, second],
      ]),
    );
  }
  return rows;
};

const sizeOf = <Value>(sets: readonly (readonly Value[])[]): number =>
  sets.reduce((size, set) => size * set.length, 1);

const pairwiseWithin = <Value>(
  sets: readonly (readonly Value[])[],
  exhaustive: readonly number[],
): readonly (readonly Value[])[] => {
  const marked = exhaustive.map((position) => sets[position] ?? []);
  return pairwise(sets, sizeOf(marked) <= FULL_PRODUCT_LIMIT ? exhaustive : []);
};

export const combine = <Value>(
  sets: readonly (readonly Value[])[],
  exhaustive: readonly number[] = [],
): readonly (readonly Value[])[] =>
  sizeOf(sets) <= FULL_PRODUCT_LIMIT ? product(sets) : pairwiseWithin(sets, exhaustive);

const isTime = (type: Type): boolean => type.kind === "number" && type.meaning === "time";

const named = (name: string, values: readonly Datum[]) =>
  values.map((value) => [name, value] as const);

export const sampler = (program: Program) => {
  const samples = (type: Type, enclosing: readonly string[] = []): readonly Datum[] => {
    switch (type.kind) {
      case "number":
        return NUMBERS[type.meaning].map(natural);
      case "table": {
        const declared = tableOf(program, type.record, type.field);
        const { uniform, mixed, empty } = tables(declared, enclosing);
        return [...mixed, ...uniform, empty];
      }
      case "record": {
        const within = enter(type.name, enclosing);
        const { fields } = declarationOf(program, "record", type.name);
        const rows = holdsTable(program, type)
          ? rowsWithTables(fields, within)
          : pairwise(fields.map((field) => named(field.name, samples(field.type, within))));
        return rows.map((row) => record(Object.fromEntries(row)));
      }
      case "sum":
        return constructorsOf(type.name, enclosing).flat();
    }
  };

  const enter = (name: string, enclosing: readonly string[]): readonly string[] => {
    if (enclosing.includes(name)) {
      throw new Error(`"${name}" is recursive, so no sample values can be made from it`);
    }
    return [...enclosing, name];
  };

  const constructorsOf = (
    name: string,
    enclosing: readonly string[],
  ): readonly (readonly Datum[])[] => {
    const { constructors } = declarationOf(program, "type", name);
    if (constructors.length === 0) {
      throw new Error(`"${name}" has no constructor, so no sample values can be made from it`);
    }
    const within = enter(name, enclosing);
    return constructors.map((constructor) =>
      constructor.argument === null
        ? [tagged(constructor.name)]
        : samples(constructor.argument, within).map((value) => tagged(constructor.name, value)),
    );
  };

  // A check of one field is visible only in a value that differs from an accepted one in that field.
  const variantsOf = (
    name: string,
    enclosing: readonly string[],
  ): readonly (readonly Datum[])[] => {
    const within = enter(name, enclosing);
    const { constructors } = declarationOf(program, "type", name);
    return constructorsOf(name, enclosing).map((values, index) => {
      const argument = constructors[index]?.argument;
      const [first] = values;
      if (argument?.kind !== "record" || first?.kind !== "constructor") return cycle(values, 0);
      const base = first.argument;
      if (base?.kind !== "record") return cycle(values, 0);
      const changed = declarationOf(program, "record", argument.name).fields.flatMap((field) =>
        field.type.kind === "sum"
          ? constructorsOf(field.type.name, within)
              .slice(1)
              .flatMap((held) => cycle(held, 0))
              .map((value) =>
                tagged(first.name, record({ ...Object.fromEntries(base.fields), [field.name]: value })),
              )
          : [],
      );
      return [first, ...changed];
    });
  };

  const tables = (declared: Table, enclosing: readonly string[]) => {
    if (declared.value.kind !== "sum") {
      throw new Error(`table "${declared.field}" does not hold a sum type`);
    }
    const choices = constructorsOf(declared.value.name, enclosing);
    const variants = variantsOf(declared.value.name, enclosing).flat();
    const filled = (valuesAt: (position: number) => readonly Datum[]): Datum =>
      table(
        PROBES.flatMap((key, position) =>
          valuesAt(position).map((value) => [key, value] as const),
        ),
      );
    return {
      // A branch that needs an entry is reached whichever identifier looks it up.
      uniform: variants.map((variant) => filled(() => [variant])),
      // Keys hold different constructors or none, so that a wrong key is visible.
      mixed: [0, 1].map((shift) =>
        filled((position) =>
          cycle(choices[(position + shift) % (choices.length + 1)] ?? [], position),
        ),
      ),
      empty: table([]),
    };
  };

  // Tables of one value are combined in full, because a branch can need one from each table.
  const rowsWithTables = (fields: RecordType["fields"], within: readonly string[]) => {
    const columns = fields.map((field) => {
      if (field.type.kind !== "table") {
        const values = named(field.name, samples(field.type, within));
        return {
          uniform: isTime(field.type)
            ? named(field.name, TIMES_AROUND_THE_END.map(natural))
            : cycle(values, 1),
          mixed: [...cycle(values, 2), ...cycle(values, 3)],
          empty: cycle(values, 0),
        };
      }
      const { uniform, mixed, empty } = tables(
        tableOf(program, field.type.record, field.type.field),
        within,
      );
      return {
        uniform: named(field.name, uniform),
        mixed: named(field.name, mixed),
        empty: named(field.name, [empty]),
      };
    });
    return [
      ...pairwiseWithin(
        columns.map((column) => column.uniform),
        fields.flatMap((field, position) => (field.type.kind === "table" ? [position] : [])),
      ),
      ...[0, 1].map((row) => columns.flatMap((column) => cycle(column.mixed, row))),
      columns.flatMap((column) => column.empty),
    ];
  };

  // A parameter of a sum type gets a few arguments per constructor, or the rows multiply.
  const choicesFor = (type: Type): readonly Datum[] =>
    type.kind === "sum"
      ? constructorsOf(type.name, []).flatMap((values, index) => [
          ...(variantsOf(type.name, [])[index] ?? []),
          ...values.slice(1).slice(-1),
        ])
      : samples(type);

  const parameters = (types: readonly Type[]): readonly (readonly Datum[])[] => {
    const sets = types.map(choicesFor);
    const enumerations = types.every(
      (type) => type.kind === "sum" && isEnumeration(declarationOf(program, "type", type.name)),
    );
    if (enumerations) return product(sets);
    return combine(
      sets,
      types.flatMap((type, position) => (type.kind === "sum" ? [position] : [])),
    );
  };

  return { samples, constructorsOf: (name: string) => constructorsOf(name, []), parameters };
};
