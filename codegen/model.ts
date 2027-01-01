import type {
  Declaration,
  Expression,
  Program,
  RecordType,
  SumType,
  Table,
  Type,
} from "./ir.ts";
import type { IdentifierMeaning, Meaning } from "./representation.ts";
import {
  bodyOf,
  isEnumeration,
  numberRepeated,
  pascalName,
  some,
  usedMeanings,
} from "./walk.ts";

const WIDTH = 100;
export const STEP = "    ";
export const NEXT_TIME = "next_time";
export const EMPTY_IDENTIFIER = "EmptyIdentifier";
export const TIME_OVERFLOW = "TimeOverflow";

const MEANINGS: readonly {
  readonly meaning: Meaning;
  readonly type: string;
  readonly variable: string;
}[] = [
  { meaning: "authorization_code", type: "AuthorizationCode", variable: "code" },
  { meaning: "client_id", type: "ClientId", variable: "client" },
  { meaning: "token_id", type: "TokenId", variable: "token" },
  { meaning: "time", type: "Time", variable: "current_time" },
];

export const meaningOf = (meaning: Meaning) => {
  const found = MEANINGS.find((candidate) => candidate.meaning === meaning);
  if (found === undefined) throw new Error(`unknown meaning "${meaning}"`);
  return found;
};

export const identifierTypeName = (meaning: IdentifierMeaning): string => meaningOf(meaning).type;

export const typeName = (name: string): string => pascalName(name);

export const readName = (table: { readonly record: string; readonly field: string }): string =>
  `${table.record}_${table.field}_at`;

export const fallibleNames = (program: Program): ReadonlySet<string> => {
  const fallible = new Set<string>();
  const fails = (node: Expression): boolean =>
    node.kind === "successor" || (node.kind === "call" && fallible.has(node.callee));
  let size = -1;
  while (size < fallible.size) {
    size = fallible.size;
    for (const declaration of program.declarations) {
      if (declaration.kind !== "function" && declaration.kind !== "constant") continue;
      const body = bodyOf(declaration);
      if (body !== null && some(body, fails)) fallible.add(declaration.name);
    }
  }
  return fallible;
};

export type Model = {
  readonly sums: ReadonlyMap<string, SumType>;
  readonly records: ReadonlyMap<string, RecordType>;
  readonly tables: readonly Table[];
  readonly constructors: ReadonlyMap<string, string>;
  readonly fallible: ReadonlySet<string>;
};

export type Binding = { readonly name: string; readonly type: Type };

export type Environment = {
  readonly model: Model;
  readonly parameters: readonly Binding[];
  readonly bindings: ReadonlyMap<number, Binding>;
  readonly fresh: (base: string) => string;
};

export type Prelude = { readonly lines: string[]; readonly indent: string };

export const modelOf = (program: Program): Model => {
  const sums = program.declarations.filter((declaration) => declaration.kind === "type");
  const records = program.declarations.filter((declaration) => declaration.kind === "record");
  return {
    sums: new Map(sums.map((type) => [type.name, type])),
    records: new Map(records.map((type) => [type.name, type])),
    tables: program.tables,
    constructors: new Map(
      sums.flatMap((type) => type.constructors.map(({ name }) => [name, type.name] as const)),
    ),
    fallible: fallibleNames(program),
  };
};

export const sumOf = (model: Model, name: string): SumType => {
  const type = model.sums.get(name);
  if (type === undefined) throw new Error(`type "${name}" does not exist`);
  return type;
};

export const recordOf = (model: Model, name: string): RecordType => {
  const type = model.records.get(name);
  if (type === undefined) throw new Error(`record "${name}" does not exist`);
  return type;
};

export const tableOf = (model: Model, record: string, field: string): Table => {
  const table = model.tables.find(
    (candidate) => candidate.record === record && candidate.field === field,
  );
  if (table === undefined) throw new Error(`table "${record}.${field}" does not exist`);
  return table;
};

export const variableOf = (type: Type): string => {
  switch (type.kind) {
    case "sum":
    case "record":
      return type.name;
    case "number":
      return meaningOf(type.meaning).variable;
    case "table":
      return type.field;
  }
};

export const isCopy = (model: Model, type: Type): boolean => {
  if (type.kind === "sum") return isEnumeration(sumOf(model, type.name));
  return type.kind === "number" && type.meaning === "time";
};

export const typeOf = (expression: Expression, environment: Environment): Type => {
  const { model } = environment;
  const sum = (constructor: string): Type => ({
    kind: "sum",
    name: model.constructors.get(constructor) ?? "",
  });
  switch (expression.kind) {
    case "argument": {
      const found = environment.parameters[expression.index];
      if (found === undefined) throw new Error(`argument ${expression.index} does not exist`);
      return found.type;
    }
    case "binding": {
      const found = environment.bindings.get(expression.binding);
      if (found === undefined) throw new Error(`binding ${expression.binding} is not in scope`);
      return found.type;
    }
    case "constructor":
      return sum(expression.name);
    case "application":
      return sum(expression.constructorName);
    case "match":
    case "call":
      return expression.result;
    case "record":
      return { kind: "record", name: expression.name };
    case "field": {
      const { fields } = recordOf(model, expression.record);
      const found = fields.find(({ name }) => name === expression.field);
      if (found === undefined) throw new Error(`no field "${expression.field}"`);
      return found.type;
    }
    case "read":
      return tableOf(model, expression.record, expression.field).value;
    case "empty":
      return { kind: "table", record: expression.record, field: expression.field };
    case "time":
    case "successor":
      return { kind: "number", meaning: "time" };
  }
};

export const checkNames = (
  reserved: ReadonlySet<string>,
  scope: string,
  names: readonly (readonly [string, string])[],
): void => {
  const seen = new Map<string, string>();
  for (const [original, converted] of names) {
    if (reserved.has(converted)) {
      throw new Error(`${scope} "${original}" becomes "${converted}", which is reserved`);
    }
    const previous = seen.get(converted);
    if (previous !== undefined) {
      throw new Error(`${scope}s "${previous}" and "${original}" both become "${converted}"`);
    }
    seen.set(converted, original);
  }
};

export const allocator = (
  reserved: ReadonlySet<string>,
  taken: readonly string[],
): ((base: string) => string) => {
  const used = new Set([...reserved, ...taken]);
  return (base) => {
    let name = base;
    for (let suffix = 2; used.has(name); suffix += 1) name = `${base}${suffix}`;
    used.add(name);
    return name;
  };
};

export const parameterNames = (
  reserved: ReadonlySet<string>,
  name: string,
  types: readonly Type[],
): readonly string[] => {
  const names = numberRepeated(types.map(variableOf));
  checkNames(
    reserved,
    `parameter of "${name}" with type`,
    types.map((type, index) => [variableOf(type), names[index] ?? ""]),
  );
  return names;
};

export const layout = (
  open: string,
  items: readonly string[],
  close: string,
  padding: string,
  indent: string,
): string => {
  const single = `${open}${padding}${items.join(", ")}${padding}${close}`;
  if (!single.includes("\n") && indent.length + single.length <= WIDTH) return single;
  const [only, ...others] = items;
  if (close === ")" && others.length === 0 && only?.includes("\n")) {
    return `${open}${only.replaceAll(`\n${STEP}`, "\n")}${close}`;
  }
  return [open, ...items.map((item) => `${indent}${STEP}${item},`), `${indent}${close}`].join("\n");
};

export const fits = (line: string): boolean => line.length <= WIDTH;

const isType = (
  declaration: Declaration,
): declaration is Extract<Declaration, { readonly kind: "type" | "record" }> =>
  declaration.kind === "type" || declaration.kind === "record";

export const surveyOf = (program: Program) => {
  const used = usedMeanings(program);
  const meanings = MEANINGS.filter(({ meaning }) => used.has(meaning));
  const identifiers = meanings.filter(({ meaning }) => meaning !== "time");
  const uses = (test: (node: Expression) => boolean): boolean =>
    program.declarations.some((declaration) => {
      const body = bodyOf(declaration);
      return body !== null && some(body, test);
    });
  const updating = program.declarations.some(
    (declaration) =>
      declaration.kind === "primitive" && declaration.operation.kind === "table_update",
  );
  const successor = uses((node) => node.kind === "successor");
  const tabled =
    program.tables.length > 0 || uses((node) => node.kind === "empty") || updating;
  const types = program.declarations.filter(isType);
  const values = program.declarations.filter(
    (declaration) => declaration.kind !== "type" && declaration.kind !== "record",
  );
  const errors = [
    ...(identifiers.length > 0 ? [EMPTY_IDENTIFIER] : []),
    ...(successor ? [TIME_OVERFLOW] : []),
  ];
  const typeNames: readonly (readonly [string, string])[] = [
    ...types.map(({ name }) => [name, typeName(name)] as const),
    ...meanings.map(({ type }) => [type, type] as const),
    ...errors.map((name) => [name, name] as const),
  ];
  const valueNames: readonly (readonly [string, string])[] = [
    ...values.map(({ name }) => [name, name] as const),
    ...program.tables.map(
      (table) => [`${table.record}.${table.field}`, readName(table)] as const,
    ),
    ...(successor ? [[NEXT_TIME, NEXT_TIME] as const] : []),
  ];
  return {
    identifiers,
    timed: used.has("time"),
    successor,
    tabled,
    updating,
    types,
    values,
    errors,
    typeNames,
    valueNames,
  };
};
