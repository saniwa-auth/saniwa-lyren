import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { cases, numberOf, PROBES, identifier, type Case, type Generated } from "./cases.ts";
import type { Declaration, Program, Table, Type } from "./ir.ts";
import { loadProgram, scanSpec } from "./modules.ts";
import { representation } from "./representation.ts";
import { readName, valueName } from "./typescript.ts";

const USAGE = "usage: node codegen/observe.ts SPEC WORK MODULE";
const MODULE_CAPACITY = 100;
const WEIGHTS: ReadonlyMap<string, number> = new Map([
  ["rule", 7],
  ["present_at", 7],
  ["ruled", 7],
  ["apply", 7],
]);
const UPDATE_WEIGHT = 4;

type Proof = {
  readonly statement: string;
  readonly names: ReadonlySet<string>;
  readonly inputs: ReadonlySet<string>;
  readonly weight: number;
};

const renderer = (program: Program, generated: object) => {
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

  const declarationOf = <K extends Declaration["kind"]>(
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

  const tableOf = (record: string, field: string): Table => {
    const table = program.tables.find(
      (candidate) => candidate.record === record && candidate.field === field,
    );
    if (table === undefined) throw new Error(`table "${record}.${field}" does not exist`);
    return table;
  };

  const properties = (value: unknown, expected: readonly string[], type: string): object => {
    if (typeof value === "object" && value !== null) {
      const keys = Reflect.ownKeys(value);
      if (keys.length === expected.length && expected.every((key) => keys.includes(key))) {
        return value;
      }
    }
    throw new Error(`${JSON.stringify(value)} is not a value of "${type}"`);
  };

  const atom = (term: string): string =>
    term.includes(" ") && !term.startsWith("(") ? `(${term})` : term;

  const number = (type: Extract<Type, { readonly kind: "number" }>, value: unknown): number => {
    if (type.meaning === "time") {
      if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return value;
    } else if (typeof value === "string") {
      return numberOf(value);
    }
    throw new Error(`${JSON.stringify(value)} is not a value of "${type.meaning}"`);
  };

  const emptyTable = (table: Table): string => `(| (k : nat) -> ${use(table.empty)})`;

  const entries = (table: Table, value: unknown): readonly (readonly [number, string])[] => {
    if (!(value instanceof Map)) throw new Error(`table "${table.field}" is not a Map`);
    const key = { kind: "number", meaning: table.key } as const;
    return [...value]
      .map(([at, entry]) => [number(key, at), term(table.value, entry)] as const)
      .sort(([left], [right]) => left - right);
  };

  const tableTerm = (table: Table, value: unknown): string =>
    entries(table, value).reduce(
      (rest, [key, entry]) => `(${use("put")} ${rest} ${key} ${atom(entry)})`,
      emptyTable(table),
    );

  const term = (type: Type, value: unknown): string => {
    switch (type.kind) {
      case "number":
        return `${number(type, value)}`;
      case "table":
        return tableTerm(tableOf(type.record, type.field), value);
      case "record": {
        const { fields } = declarationOf("record", type.name);
        use(type.name);
        const keys = fields.map((field) => valueName(field.name));
        const object = properties(value, keys, type.name);
        const values = fields.map((field) => {
          const part: unknown = Reflect.get(object, valueName(field.name));
          return `${field.name} := ${term(field.type, part)}`;
        });
        const written = `(${values.join(", ")})`;
        return fields.some((field) => field.type.kind === "table")
          ? share(type.name, written)
          : written;
      }
      case "sum": {
        const { constructors } = declarationOf("type", type.name);
        const enumeration = constructors.every((constructor) => constructor.argument === null);
        const kind: unknown =
          enumeration || typeof value !== "object" || value === null
            ? value
            : Reflect.get(value, "kind");
        const constructor = constructors.find(({ name }) => name === kind);
        if (constructor === undefined) {
          throw new Error(`${JSON.stringify(value)} is not a value of "${type.name}"`);
        }
        const { argument } = constructor;
        if (enumeration) return use(constructor.name);
        const object = properties(value, argument === null ? ["kind"] : ["kind", "value"], type.name);
        if (argument === null) return use(constructor.name);
        const inner = term(argument, Reflect.get(object, "value"));
        return `(${use(constructor.name)} ${atom(inner)})`;
      }
    }
  };

  const equations = (
    left: string,
    type: Type,
    value: unknown,
  ): readonly (readonly [string, string])[] => {
    if (type.kind !== "record") return [[left, term(type, value)]];
    const { fields } = declarationOf("record", type.name);
    if (!fields.some((field) => field.type.kind === "table")) return [[left, term(type, value)]];
    const object = properties(
      value,
      fields.map((field) => valueName(field.name)),
      type.name,
    );
    return fields.flatMap((field): readonly (readonly [string, string])[] => {
      const part: unknown = Reflect.get(object, valueName(field.name));
      if (field.type.kind !== "table") {
        return [[`(${left}).${field.name}`, term(field.type, part)]];
      }
      const table = tableOf(field.type.record, field.type.field);
      const unprobed = entries(table, part).find(([key]) => !PROBES.includes(key));
      if (unprobed !== undefined) {
        throw new Error(`table "${table.field}" has a key ${unprobed[0]} that is not compared`);
      }
      const read: unknown = Reflect.get(generated, readName(table));
      if (typeof read !== "function") throw new Error(`"${readName(table)}" is not exported`);
      return PROBES.map((key) => {
        const found: unknown = Reflect.apply(read, undefined, [part, identifier(key)]);
        return [`(${left}).${field.name} ${key}`, term(table.value, found)];
      });
    });
  };

  const signature = (name: string): { parameters: readonly Type[]; result: Type } => {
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

  const compare = (current: Case): readonly (readonly [string, string])[] => {
    if (current.kind === "update") {
      const table = tableOf("state", current.table);
      const base = tableTerm(table, current.base());
      const value = atom(term(table.value, current.value));
      const updated = `${use("put")} ${base} ${current.key} ${value} ${current.at}`;
      return [[updated, term(table.value, current.run())]];
    }
    const { name } = current;
    const { parameters, result } = signature(name);
    const render = (): readonly string[] =>
      parameters.map((type, index) => atom(term(type, current.arguments[index])));
    const before = render();
    const output = current.run();
    if (render().join() !== before.join()) throw new Error(`"${name}" changed its input`);
    const applied = [use(name), ...before].join(" ");
    return equations(applied, result, output);
  };

  return (current: Case): readonly Proof[] => {
    names = new Set<string>();
    inputs = new Set<string>();
    const found = compare(current);
    const used = { names, inputs };
    const weight = current.kind === "update" ? UPDATE_WEIGHT : (WEIGHTS.get(current.name) ?? 1);
    return found.map(([left, right]) => ({ statement: `${left} = ${right}`, weight, ...used }));
  };
};

const observe = async (args: readonly string[]): Promise<string> => {
  const [spec, work, modulePath, ...rest] = args;
  if (spec === undefined || work === undefined || modulePath === undefined || rest.length > 0) {
    throw new Error(USAGE);
  }
  const program = loadProgram(work, representation);
  const generated: Generated = await import(pathToFileURL(resolve(modulePath)).href);
  const selected = cases(generated);

  const observed = new Set(
    selected.map((current) => (current.kind === "update" ? "put" : current.name)),
  );
  for (const declaration of program.declarations) {
    if (declaration.kind === "type" || declaration.kind === "record") continue;
    if (!observed.has(declaration.name)) {
      throw new Error(`"${declaration.name}" is not compared with the specification`);
    }
  }

  const render = renderer(program, generated);
  const proofs = selected.flatMap(render);

  const moduleOf = new Map(
    scanSpec(spec).flatMap(({ name, names }) => names.map((declared) => [declared, name] as const)),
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
  process.stderr.write(`${selected.length} cases, ${proofs.length} proofs\n`);
  return `${written.join("\n")}\n`;
};

try {
  process.stdout.write(await observe(process.argv.slice(2)));
} catch (error) {
  process.stderr.write(`codegen: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
