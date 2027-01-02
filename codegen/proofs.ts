import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Case } from "./cases.ts";
import { natural, PROBES, type Datum } from "./data.ts";
import type { Declaration, MatchedMeaning, Program, Table, Type } from "./declarations.ts";
import { specModules } from "./spec-modules.ts";

const MODULE_CAPACITY = 600;
const TABLE_WEIGHT = 5;
const UPDATE_WEIGHT = 4;

// The weight ignores the observed value, so that a mutated observation splits at the same places.
export type Slot = { readonly index: number; readonly weight: number };

export type Proof = {
  readonly label: string;
  readonly statement: string;
  readonly names: ReadonlySet<string>;
  readonly inputs: ReadonlySet<string>;
  readonly slot: Slot;
};

export type Selector = {
  readonly field: string | null;
  readonly probe: number | null;
  readonly type: Type;
};

export type Signature = { readonly parameters: readonly Type[]; readonly result: Type };

export const declarationOf = <K extends Declaration["kind"]>(
  program: Program,
  kind: K,
  name: string,
): Extract<Declaration, { readonly kind: K }> => {
  const found = program.declarations.find(
    (declaration): declaration is Extract<Declaration, { readonly kind: K }> =>
      declaration.kind === kind && declaration.name === name,
  );
  if (found === undefined) throw new Error(`no ${kind} "${name}" in the specification`);
  return found;
};

export const tableOf = (program: Program, record: string, field: string): Table => {
  const table = program.tables.find(
    (candidate) => candidate.record === record && candidate.field === field,
  );
  if (table === undefined) throw new Error(`table "${record}.${field}" does not exist`);
  return table;
};

export const updatedTableOf = (
  program: Program,
  { table }: Extract<Case, { readonly kind: "update" }>,
): Table => tableOf(program, table.record, table.field);

export const holdsTable = (program: Program, type: Type): boolean =>
  type.kind === "record" &&
  declarationOf(program, "record", type.name).fields.some((field) => field.type.kind === "table");

export const tableDepth = (program: Program, type: Type, enclosing: readonly string[] = []): number => {
  if (type.kind === "number") return 0;
  if (type.kind === "table") {
    return 1 + tableDepth(program, tableOf(program, type.record, type.field).value, enclosing);
  }
  if (enclosing.includes(type.name)) {
    throw new Error(`"${type.name}" is recursive, which is not supported`);
  }
  const parts =
    type.kind === "record"
      ? declarationOf(program, "record", type.name).fields.map((field) => field.type)
      : declarationOf(program, "type", type.name).constructors.flatMap(
          ({ argument }) => argument ?? [],
        );
  return Math.max(0, ...parts.map((part) => tableDepth(program, part, [...enclosing, type.name])));
};

const outermostTables = (datum: Datum): readonly Extract<Datum, { readonly kind: "table" }>[] => {
  switch (datum.kind) {
    case "natural":
      return [];
    case "table":
      return [datum];
    case "record":
      return [...datum.fields.values()].flatMap(outermostTables);
    case "constructor":
      return datum.argument === null ? [] : outermostTables(datum.argument);
    case "constant":
      throw new Error(`the observed value names the constant "${datum.name}"`);
  }
};

// An entry without a table is compared as a whole, so it needs no further key.
export const keyTuples = (datum: Datum): readonly (readonly number[])[] => {
  const tables = outermostTables(datum);
  if (tables.length === 0) return [[]];
  return PROBES.flatMap((key) => {
    const inner = new Map(
      tables
        .flatMap(({ entries }) => keyTuples(entries.find(([at]) => at === key)?.[1] ?? natural(0)))
        .filter((rest) => rest.length > 0)
        .map((rest) => [rest.join(" "), rest]),
    );
    return inner.size === 0 ? [[key]] : [...inner.values()].map((rest) => [key, ...rest]);
  });
};

export const selectorsOf = (program: Program, type: Type): readonly Selector[] => {
  if (type.kind !== "record" || !holdsTable(program, type)) {
    return [{ field: null, probe: null, type }];
  }
  return declarationOf(program, "record", type.name).fields.flatMap(
    (field): readonly Selector[] => {
      if (field.type.kind !== "table") {
        return [{ field: field.name, probe: null, type: field.type }];
      }
      const { value } = tableOf(program, field.type.record, field.type.field);
      return PROBES.map((probe) => ({ field: field.name, probe, type: value }));
    },
  );
};

export const signatureOf = (
  program: Program,
  name: string,
  identifier?: MatchedMeaning,
): Signature => {
  for (const declaration of program.declarations) {
    if (declaration.kind === "constant" && declaration.name === name) {
      return { parameters: [], result: declaration.type };
    }
    if (declaration.kind === "function" && declaration.name === name) return declaration;
    if (declaration.kind !== "primitive" || declaration.name !== name) continue;
    const { operation, result } = declaration;
    if (operation.kind === "table_update" || result === null) break;
    if (operation.kind === "count_previous") {
      return { parameters: [{ kind: "number", meaning: "count" }], result };
    }
    let meaning: MatchedMeaning | "time" | "count";
    switch (operation.kind) {
      case "identifier_match":
        meaning = operation.identifier;
        break;
      case "time_before":
        meaning = "time";
        break;
      case "count_below":
        meaning = "count";
        break;
      case "same_kind_match":
        if (identifier === undefined) {
          throw new Error(`"${name}" takes more than one kind of value, so a case has to name the kind`);
        }
        meaning = identifier;
        break;
    }
    const operand = { kind: "number", meaning } as const;
    return { parameters: [operand, operand], result };
  }
  throw new Error(`"${name}" is not a function, constant or primitive of the specification`);
};

export const parameterTypesOf = (program: Program, current: Case): readonly Type[] => {
  if (current.kind === "call") {
    return signatureOf(program, current.name, current.identifier).parameters;
  }
  const { record, field, value } = updatedTableOf(program, current);
  return [{ kind: "table", record, field }, value];
};

export const inputsOf = (current: Case): readonly Datum[] =>
  current.kind === "update" ? [current.base, current.value] : current.arguments;

export const selectorsFor = (program: Program, current: Case): readonly Selector[] => {
  if (current.kind === "update") {
    const { value } = updatedTableOf(program, current);
    return [{ field: null, probe: null, type: value }];
  }
  return selectorsOf(program, signatureOf(program, current.name, current.identifier).result);
};

export const assertAllObserved = (program: Program, selected: readonly Case[]): void => {
  const observed = new Set(
    selected.map((current) => (current.kind === "update" ? "put" : current.name)),
  );
  for (const declaration of program.declarations) {
    if (declaration.kind === "type" || declaration.kind === "record") continue;
    if (!observed.has(declaration.name)) {
      throw new Error(`"${declaration.name}" is not compared with the specification`);
    }
  }
};

export const prover = (program: Program) => {
  let names = new Set<string>();
  let inputs = new Set<string>();
  let slots = 0;

  // Named by content, so that another observed value leaves the other modules as they were.
  const share = (type: string, value: string): string => {
    const definition = `${type} := ${value}`;
    const name = `input_${createHash("sha256").update(definition).digest("hex").slice(0, 16)}`;
    inputs.add(`let {pub} ${name} : ${definition}`);
    return name;
  };

  const use = (name: string): string => {
    names.add(name);
    return name;
  };

  const atom = (term: string): string =>
    term.includes(" ") && !term.startsWith("(") ? `(${term})` : term;

  const emptyTable = (table: Table): string => `(| (k : nat) -> ${use(table.empty)})`;

  const tableTerm = (table: Table, datum: Datum): string => {
    if (datum.kind !== "table") throw new Error(`table "${table.field}" is given no table`);
    return [...datum.entries]
      .sort(([left], [right]) => left - right)
      .reduce(
        (rest, [key, entry]) => `(${use("put")} ${rest} ${key} ${atom(term(table.value, entry))})`,
        emptyTable(table),
      );
  };

  const term = (type: Type, datum: Datum): string => {
    if (datum.kind === "constant") return use(datum.name);
    const reject = (expected: string): Error => new Error(`a case value is not a "${expected}"`);
    switch (type.kind) {
      case "number":
        if (datum.kind !== "natural") throw reject(type.meaning);
        return `${datum.value}`;
      case "table":
        return tableTerm(tableOf(program, type.record, type.field), datum);
      case "record": {
        const { fields } = declarationOf(program, "record", type.name);
        use(type.name);
        if (datum.kind !== "record" || datum.fields.size !== fields.length) throw reject(type.name);
        const values = fields.map((field) => {
          const part = datum.fields.get(field.name);
          if (part === undefined) throw reject(type.name);
          return `${field.name} := ${term(field.type, part)}`;
        });
        const written = `(${values.join(", ")})`;
        return holdsTable(program, type) ? share(type.name, written) : written;
      }
      case "sum": {
        const { constructors } = declarationOf(program, "type", type.name);
        if (datum.kind !== "constructor") throw reject(type.name);
        const constructor = constructors.find(({ name }) => name === datum.name);
        if (constructor === undefined) throw reject(type.name);
        const { argument } = constructor;
        if (argument === null) {
          if (datum.argument !== null) throw reject(type.name);
          return use(constructor.name);
        }
        if (datum.argument === null) throw reject(type.name);
        const inner = term(argument, datum.argument);
        return `(${use(constructor.name)} ${atom(inner)})`;
      }
    }
  };

  // refl cannot compare tables built in different ways, so each is replaced by its entry at one key.
  const probeOf = (type: Type): string => {
    if (type.kind !== "sum" && type.kind !== "record") {
      throw new Error(`a value of kind "${type.kind}" cannot be compared as a whole`);
    }
    const name = `probe_${type.name}`;
    const keys = Array.from({ length: tableDepth(program, type) }, (_, index) => `k${index + 1}`);
    const probed = (part: Type, chosen: readonly string[], value: string): string => {
      const depth = tableDepth(program, part);
      return depth === 0 ? value : `(${probeOf(part)} ${chosen.slice(0, depth).join(" ")} ${value})`;
    };
    let body: string;
    if (type.kind === "record") {
      const fields = declarationOf(program, "record", type.name).fields.map((field) => {
        if (field.type.kind !== "table") {
          return `${field.name} := ${probed(field.type, keys, `x.${field.name}`)}`;
        }
        const { value } = tableOf(program, field.type.record, field.type.field);
        const entry = probed(value, keys.slice(1), `(x.${field.name} k1)`);
        return `${field.name} := (| (i : nat) -> ${entry})`;
      });
      body = `(${fields.join(", ")})`;
    } else {
      const { constructors } = declarationOf(program, "type", type.name);
      const methods = constructors.map(({ name: constructor, argument }) => {
        if (argument === null) return use(constructor);
        if (argument.kind === "table") {
          throw new Error(`constructor "${constructor}" holds a table, which is not supported`);
        }
        const taken = argument.kind === "number" ? "nat" : use(argument.name);
        return `(| (v : ${taken}) -> ${use(constructor)} ${probed(argument, keys, "v")})`;
      });
      body = `elim (| (y : ${type.name}) -> ${type.name}) ${methods.join(" ")} x`;
    }
    const signature = [...keys.map(() => "nat"), use(type.name), type.name].join(" -> ");
    inputs.add(`let {pub} ${name} : ${signature} :=\n  | ${keys.join(" ")} x -> ${body}`);
    return name;
  };

  const compared = (left: string, type: Type, datum: Datum): readonly string[] => {
    const right = term(type, datum);
    const tuples = keyTuples(datum);
    if (tuples.every((tuple) => tuple.length === 0)) return [`${left} = ${right}`];
    const depth = tableDepth(program, type);
    const probe = probeOf(type);
    return tuples.map((tuple) => {
      const keys = Array.from({ length: depth }, (_, index) => tuple[index] ?? PROBES[0]);
      const applied = `${probe} ${keys.join(" ")}`;
      return `${applied} (${left}) = ${applied} ${atom(right)}`;
    });
  };

  return (
    current: Case,
    given: readonly Datum[],
    results: () => readonly Datum[],
  ): readonly Proof[] => {
    names = new Set<string>();
    inputs = new Set<string>();
    const types = parameterTypesOf(program, current);
    const written = types.map((type, index) => {
      const datum = given[index];
      if (datum === undefined) throw new Error("a case lacks an argument");
      return atom(term(type, datum));
    });
    let applied: string;
    if (current.kind === "update") {
      const [base = "", value = ""] = written;
      applied = `${use("put")} ${base} ${current.key} ${value} ${current.at}`;
    } else {
      applied = [use(current.name), ...written].join(" ");
    }
    const selectors = selectorsFor(program, current);
    const observed = results();
    if (observed.length !== selectors.length) throw new Error("a case has missing results");
    const used = { names, inputs };
    const weight =
      current.kind === "update"
        ? UPDATE_WEIGHT
        : types.some((type) => tableDepth(program, type) > 0)
          ? TABLE_WEIGHT
          : 1;
    return selectors.flatMap(({ field, probe, type }, index) => {
      const selected = field === null ? applied : `(${applied}).${field}`;
      const left = probe === null ? selected : `${selected} ${probe}`;
      const datum = observed[index];
      if (datum === undefined) throw new Error("a case has missing results");
      const fanout = tableDepth(program, type) > 0 ? PROBES.length : 1;
      const slot = { index: slots, weight: weight * fanout };
      slots += 1;
      return compared(left, type, datum).map((statement, at) => ({
        label: `case_${slot.index}_${at}`,
        statement,
        slot,
        ...used,
      }));
    });
  };
};

export const writeModules = (
  spec: string,
  work: string,
  program: Program,
  proofs: readonly Proof[],
): string => {
  const moduleOf = new Map(
    specModules(spec).flatMap(({ name, names }) => names.map((declared) => [declared, name] as const)),
  );
  for (const declaration of program.declarations) {
    if (declaration.kind !== "type") continue;
    const module = moduleOf.get(declaration.name);
    if (module === undefined) continue;
    for (const { name } of declaration.constructors) moduleOf.set(name, module);
  }

  const chunks: Proof[][] = [];
  let filled = MODULE_CAPACITY;
  let slot: Slot | null = null;
  for (const proof of proofs) {
    if (proof.slot !== slot) {
      slot = proof.slot;
      if (filled + slot.weight > MODULE_CAPACITY) {
        chunks.push([]);
        filled = 0;
      }
      filled += slot.weight;
    }
    chunks.at(-1)?.push(proof);
  }

  const written: string[] = [];
  for (const chunk of chunks) {
    const imports = new Map<string, Set<string>>();
    for (const name of chunk.flatMap((proof) => [...proof.names])) {
      const module = moduleOf.get(name);
      if (module === undefined) throw new Error(`no module declares "${name}"`);
      imports.set(module, (imports.get(module) ?? new Set()).add(name));
    }
    const definitions = [...new Set(chunk.flatMap((proof) => [...proof.inputs]))];
    const eliminates = definitions.some((definition) => definition.includes("elim ("));
    const header = [
      "let env.core.num.(nat)",
      `let env.core.proof.(${eliminates ? "elim, refl" : "refl"})`,
      ...[...imports]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([module, names]) => `let env.${module}.(\n  ${[...names].sort().join(", ")},\n)`),
    ].join("\n");
    const blocks = chunk.map(
      (proof) => `let {pub} ${proof.label} : ${proof.statement} := opaque refl`,
    );
    const module = `cases_${written.length + 1}`;
    const text = [header, ...definitions, ...blocks].join("\n\n");
    writeFileSync(join(work, `${module}.lyr`), `${text}\n`);
    written.push(module);
  }
  return `${written.join("\n")}\n`;
};
