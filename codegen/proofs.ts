import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { PROBES, type Case } from "./cases.ts";
import type { Datum } from "./data.ts";
import type { Declaration, Program, Table, Type } from "./declarations.ts";
import { specModules } from "./spec-modules.ts";

const MODULE_CAPACITY = 100;
const WEIGHTS: ReadonlyMap<string, number> = new Map([
  ["rule", 7],
  ["present_at", 7],
  ["ruled", 7],
  ["apply", 7],
  ["judge_access", 4],
  ["grant_access", 4],
  ["apply_grant", 4],
]);
const UPDATE_WEIGHT = 4;

export type Proof = {
  readonly statement: string;
  readonly names: ReadonlySet<string>;
  readonly inputs: ReadonlySet<string>;
  readonly weight: number;
};

export type Selector = {
  readonly field: string | null;
  readonly probe: number | null;
  readonly type: Type;
};

export type Lyren = {
  readonly term: (type: Type, datum: Datum) => string;
  readonly use: (name: string) => string;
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

export const signatureOf = (program: Program, name: string): Signature => {
  for (const declaration of program.declarations) {
    if (declaration.kind === "constant" && declaration.name === name) {
      return { parameters: [], result: declaration.type };
    }
    if (declaration.kind === "function" && declaration.name === name) return declaration;
    if (declaration.kind !== "primitive" || declaration.name !== name) continue;
    const { operation, result } = declaration;
    if (operation.kind === "table_update" || result === null) break;
    const meaning = operation.kind === "identifier_match" ? operation.identifier : "time";
    const operand = { kind: "number", meaning } as const;
    return { parameters: [operand, operand], result };
  }
  throw new Error(`"${name}" is not a function, constant or primitive of the specification`);
};

export const parameterTypesOf = (program: Program, current: Case): readonly Type[] => {
  if (current.kind === "call") return signatureOf(program, current.name).parameters;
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
  return selectorsOf(program, signatureOf(program, current.name).result);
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
  const shared = new Map<string, string>();

  const share = (type: string, value: string): string => {
    const definition = `${type} := ${value}`;
    const name = shared.get(definition) ?? `input_${shared.size + 1}`;
    shared.set(definition, name);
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

  const lyren: Lyren = { term, use };

  return (
    current: Case,
    given: readonly Datum[],
    results: (lyren: Lyren) => readonly string[],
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
    const rights = results(lyren);
    if (rights.length !== selectors.length) throw new Error("a case has missing results");
    const used = { names, inputs };
    const weight = current.kind === "update" ? UPDATE_WEIGHT : (WEIGHTS.get(current.name) ?? 1);
    return selectors.map(({ field, probe }, index) => {
      const selected = field === null ? applied : `(${applied}).${field}`;
      const left = probe === null ? selected : `${selected} ${probe}`;
      return { statement: `${left} = ${rights[index]}`, weight, ...used };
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

  const chunks: (readonly [number, Proof[]])[] = [];
  let filled = MODULE_CAPACITY;
  for (const [index, proof] of proofs.entries()) {
    if (filled + proof.weight > MODULE_CAPACITY) {
      chunks.push([index, []]);
      filled = 0;
    }
    filled += proof.weight;
    chunks.at(-1)?.[1].push(proof);
  }

  const written: string[] = [];
  for (const [start, chunk] of chunks) {
    const imports = new Map<string, Set<string>>();
    for (const name of chunk.flatMap((proof) => [...proof.names])) {
      const module = moduleOf.get(name);
      if (module === undefined) throw new Error(`no module declares "${name}"`);
      imports.set(module, (imports.get(module) ?? new Set()).add(name));
    }
    const header = [
      "let env.core.num.(nat)",
      "let env.core.proof.(refl)",
      ...[...imports]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([module, names]) => `let env.${module}.(\n  ${[...names].sort().join(", ")},\n)`),
    ].join("\n");
    const blocks = chunk.map(
      (proof, index) => `let {pub} case_${start + index} : ${proof.statement} := opaque refl`,
    );
    const module = `cases_${written.length + 1}`;
    const definitions = [...new Set(chunk.flatMap((proof) => [...proof.inputs]))];
    const text = [header, ...definitions, ...blocks].join("\n\n");
    writeFileSync(join(work, `${module}.lyr`), `${text}\n`);
    written.push(module);
  }
  return `${written.join("\n")}\n`;
};
