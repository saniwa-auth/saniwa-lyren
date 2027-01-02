import { readFileSync } from "node:fs";

export const IDENTIFIER_MEANINGS = [
  "authorization_code",
  "client_id",
  "token_id",
  "nonce_value",
  "session_id",
  "user_id",
  "login_id",
  "logout_id",
  "browser_id",
  "attempt_source",
  "attempt_pair",
] as const;
export const NUMBER_MEANINGS = ["time", "duration", "count", "round"] as const;
export const MEANINGS = [...IDENTIFIER_MEANINGS, ...NUMBER_MEANINGS] as const;
export const MATCHED_MEANINGS = [...IDENTIFIER_MEANINGS, "round"] as const;

export type IdentifierMeaning = (typeof IDENTIFIER_MEANINGS)[number];
export type NumberMeaning = (typeof NUMBER_MEANINGS)[number];
export type Meaning = (typeof MEANINGS)[number];
export type MatchedMeaning = (typeof MATCHED_MEANINGS)[number];

export const isNumberMeaning = (meaning: Meaning): meaning is NumberMeaning =>
  NUMBER_MEANINGS.some((known) => known === meaning);

export type Type =
  | { readonly kind: "sum"; readonly name: string }
  | { readonly kind: "record"; readonly name: string }
  | { readonly kind: "number"; readonly meaning: Meaning }
  | { readonly kind: "table"; readonly record: string; readonly field: string };

export type Constructor = { readonly name: string; readonly argument: Type | null };

export type SumType = { readonly name: string; readonly constructors: readonly Constructor[] };

export type RecordType = {
  readonly name: string;
  readonly fields: readonly { readonly name: string; readonly type: Type }[];
};

export type Table = {
  readonly record: string;
  readonly field: string;
  readonly key: Meaning;
  readonly value: Type;
  readonly empty: string;
};

export type Operation =
  | {
      readonly kind: "identifier_match";
      readonly identifier: IdentifierMeaning;
      readonly same: string;
      readonly different: string;
    }
  | { readonly kind: "same_kind_match"; readonly same: string; readonly different: string }
  | { readonly kind: "time_before"; readonly before: string; readonly otherwise: string }
  | { readonly kind: "table_update" }
  | { readonly kind: "count_below"; readonly below: string; readonly otherwise: string }
  | { readonly kind: "count_previous" };

export type Declaration =
  | ({ readonly kind: "type" } & SumType)
  | ({ readonly kind: "record" } & RecordType)
  | {
      readonly kind: "primitive";
      readonly name: string;
      readonly operation: Operation;
      readonly result: Type | null;
    }
  | {
      readonly kind: "function";
      readonly name: string;
      readonly parameters: readonly Type[];
      readonly result: Type;
      readonly fallible: boolean;
    }
  | { readonly kind: "constant"; readonly name: string; readonly type: Type };

export type Program = {
  readonly declarations: readonly Declaration[];
  readonly tables: readonly Table[];
};

export const isEnumeration = (type: SumType): boolean =>
  type.constructors.every((constructor) => constructor.argument === null);

const NAME = /^[a-z][a-z0-9_]*$/;

const reject = (at: string, reason: string): Error => new Error(`${at} ${reason}`);

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const objectOf = <Key extends string>(
  value: unknown,
  keys: readonly Key[],
  at: string,
): Readonly<Record<Key, unknown>> => {
  const has = (found: unknown): found is Readonly<Record<Key, unknown>> =>
    isObject(found) && keys.every((key) => Object.hasOwn(found, key));
  if (!has(value)) throw reject(at, `is not an object with the keys ${keys.join(", ")}`);
  const known: readonly string[] = keys;
  const unknown = Object.keys(value).find((key) => !known.includes(key));
  if (unknown !== undefined) throw reject(at, `has an unknown key "${unknown}"`);
  return value;
};

const kindOf = (value: unknown, at: string): unknown => {
  if (!isObject(value)) throw reject(at, "is not an object");
  return value["kind"];
};

const listOf = <Item>(
  value: unknown,
  at: string,
  item: (value: unknown, at: string) => Item,
): readonly Item[] => {
  if (!Array.isArray(value)) throw reject(at, "is not a list");
  return value.map((found: unknown, index) => item(found, `${at}[${index}]`));
};

const nameOf = (value: unknown, at: string): string => {
  if (typeof value !== "string" || !NAME.test(value)) throw reject(at, "is not a name");
  return value;
};

const oneOf = <Value extends string>(
  value: unknown,
  allowed: readonly Value[],
  at: string,
): Value => {
  const found = allowed.find((candidate) => candidate === value);
  if (found === undefined) throw reject(at, `is not one of ${allowed.join(", ")}`);
  return found;
};

const typeOf = (value: unknown, at: string): Type => {
  const kind = kindOf(value, at);
  switch (kind) {
    case "sum":
    case "record": {
      const { name } = objectOf(value, ["kind", "name"], at);
      return { kind, name: nameOf(name, `${at}.name`) };
    }
    case "number": {
      const { meaning } = objectOf(value, ["kind", "meaning"], at);
      return { kind, meaning: oneOf(meaning, MEANINGS, `${at}.meaning`) };
    }
    case "table": {
      const { record, field } = objectOf(value, ["kind", "record", "field"], at);
      return {
        kind,
        record: nameOf(record, `${at}.record`),
        field: nameOf(field, `${at}.field`),
      };
    }
    default:
      throw reject(at, `has an unknown kind ${JSON.stringify(kind)}`);
  }
};

const optionalTypeOf = (value: unknown, at: string): Type | null =>
  value === null ? null : typeOf(value, at);

const operationOf = (value: unknown, at: string): Operation => {
  const kind = kindOf(value, at);
  switch (kind) {
    case "identifier_match": {
      const found = objectOf(value, ["kind", "identifier", "same", "different"], at);
      return {
        kind,
        identifier: oneOf(found.identifier, IDENTIFIER_MEANINGS, `${at}.identifier`),
        same: nameOf(found.same, `${at}.same`),
        different: nameOf(found.different, `${at}.different`),
      };
    }
    case "same_kind_match": {
      const { same, different } = objectOf(value, ["kind", "same", "different"], at);
      return {
        kind,
        same: nameOf(same, `${at}.same`),
        different: nameOf(different, `${at}.different`),
      };
    }
    case "time_before": {
      const { before, otherwise } = objectOf(value, ["kind", "before", "otherwise"], at);
      return {
        kind,
        before: nameOf(before, `${at}.before`),
        otherwise: nameOf(otherwise, `${at}.otherwise`),
      };
    }
    case "table_update":
    case "count_previous":
      objectOf(value, ["kind"], at);
      return { kind };
    case "count_below": {
      const { below, otherwise } = objectOf(value, ["kind", "below", "otherwise"], at);
      return {
        kind,
        below: nameOf(below, `${at}.below`),
        otherwise: nameOf(otherwise, `${at}.otherwise`),
      };
    }
    default:
      throw reject(at, `has an unknown kind ${JSON.stringify(kind)}`);
  }
};

const declarationOf = (value: unknown, at: string): Declaration => {
  const kind = kindOf(value, at);
  switch (kind) {
    case "type": {
      const found = objectOf(value, ["kind", "name", "constructors"], at);
      return {
        kind,
        name: nameOf(found.name, `${at}.name`),
        constructors: listOf(found.constructors, `${at}.constructors`, (item, within) => {
          const { name, argument } = objectOf(item, ["name", "argument"], within);
          return {
            name: nameOf(name, `${within}.name`),
            argument: optionalTypeOf(argument, `${within}.argument`),
          };
        }),
      };
    }
    case "record": {
      const found = objectOf(value, ["kind", "name", "fields"], at);
      return {
        kind,
        name: nameOf(found.name, `${at}.name`),
        fields: listOf(found.fields, `${at}.fields`, (item, within) => {
          const { name, type } = objectOf(item, ["name", "type"], within);
          return { name: nameOf(name, `${within}.name`), type: typeOf(type, `${within}.type`) };
        }),
      };
    }
    case "primitive": {
      const found = objectOf(value, ["kind", "name", "operation", "result"], at);
      return {
        kind,
        name: nameOf(found.name, `${at}.name`),
        operation: operationOf(found.operation, `${at}.operation`),
        result: optionalTypeOf(found.result, `${at}.result`),
      };
    }
    case "function": {
      const found = objectOf(value, ["kind", "name", "parameters", "result", "fallible"], at);
      const { fallible } = found;
      if (typeof fallible !== "boolean") throw reject(`${at}.fallible`, "is not a boolean");
      return {
        kind,
        name: nameOf(found.name, `${at}.name`),
        parameters: listOf(found.parameters, `${at}.parameters`, typeOf),
        result: typeOf(found.result, `${at}.result`),
        fallible,
      };
    }
    case "constant": {
      const found = objectOf(value, ["kind", "name", "type"], at);
      return {
        kind,
        name: nameOf(found.name, `${at}.name`),
        type: typeOf(found.type, `${at}.type`),
      };
    }
    default:
      throw reject(at, `has an unknown kind ${JSON.stringify(kind)}`);
  }
};

const tableOf = (value: unknown, at: string): Table => {
  const found = objectOf(value, ["record", "field", "key", "value", "empty"], at);
  return {
    record: nameOf(found.record, `${at}.record`),
    field: nameOf(found.field, `${at}.field`),
    key: oneOf(found.key, MEANINGS, `${at}.key`),
    value: typeOf(found.value, `${at}.value`),
    empty: nameOf(found.empty, `${at}.empty`),
  };
};

const assertUnique = (names: readonly string[], scope: string): void => {
  const repeated = names.find((name, index) => names.indexOf(name) !== index);
  if (repeated !== undefined) throw reject(scope, `repeats the name "${repeated}"`);
};

const assertReferences = ({ declarations, tables }: Program): void => {
  const sums = new Map(
    declarations.flatMap((found) => (found.kind === "type" ? [[found.name, found]] : [])),
  );
  const records = new Map(
    declarations.flatMap((found) => (found.kind === "record" ? [[found.name, found]] : [])),
  );
  const tableKeys = tables.map(({ record, field }) => `${record}.${field}`);

  assertUnique(
    declarations.flatMap((found) =>
      found.kind === "type"
        ? [found.name, ...found.constructors.map(({ name }) => name)]
        : [found.name],
    ),
    "the program",
  );
  assertUnique(tableKeys, "the list of tables");

  const resolve = (type: Type, at: string): void => {
    if (type.kind === "sum" && !sums.has(type.name)) {
      throw reject(at, `refers to the missing type "${type.name}"`);
    }
    if (type.kind === "record" && !records.has(type.name)) {
      throw reject(at, `refers to the missing record "${type.name}"`);
    }
    if (type.kind === "table" && !tableKeys.includes(`${type.record}.${type.field}`)) {
      throw reject(at, `refers to the missing table "${type.record}.${type.field}"`);
    }
  };

  const nullary = (sum: string, constructor: string, at: string): void => {
    const found = sums.get(sum)?.constructors.find(({ name }) => name === constructor);
    if (found === undefined || found.argument !== null) {
      throw reject(at, `refers to "${constructor}", which is not a constant of "${sum}"`);
    }
  };

  for (const found of declarations) {
    const at = `"${found.name}"`;
    switch (found.kind) {
      case "type":
        for (const { argument } of found.constructors) {
          if (argument !== null) resolve(argument, at);
        }
        break;
      case "record":
        assertUnique(
          found.fields.map(({ name }) => name),
          at,
        );
        for (const { type } of found.fields) resolve(type, at);
        break;
      case "function":
        for (const type of [...found.parameters, found.result]) resolve(type, at);
        break;
      case "constant":
        resolve(found.type, at);
        break;
      case "primitive": {
        const { operation, result } = found;
        if (operation.kind === "table_update") {
          if (result !== null) throw reject(at, "updates a table and must have no result");
          break;
        }
        if (operation.kind === "count_previous") {
          if (result?.kind !== "number" || result.meaning !== "count") {
            throw reject(at, "must give a count");
          }
          break;
        }
        if (result?.kind !== "sum") throw reject(at, "must give a sum type");
        resolve(result, at);
        const values =
          operation.kind === "time_before"
            ? [operation.before, operation.otherwise]
            : operation.kind === "count_below"
              ? [operation.below, operation.otherwise]
              : [operation.same, operation.different];
        for (const value of values) nullary(result.name, value, at);
        break;
      }
    }
  }

  for (const table of tables) {
    const at = `table "${table.record}.${table.field}"`;
    const declared = records.get(table.record)?.fields.find(({ name }) => name === table.field);
    const type = declared?.type;
    if (type?.kind !== "table" || type.record !== table.record || type.field !== table.field) {
      throw reject(at, "is not a table field of a record");
    }
    if (table.value.kind !== "sum") throw reject(at, "does not hold a sum type");
    resolve(table.value, at);
    nullary(table.value.name, table.empty, at);
  }
};

export const parseProgram = (text: string): Program => {
  const value: unknown = JSON.parse(text);
  const found = objectOf(value, ["declarations", "tables"], "the program");
  const program = {
    declarations: listOf(found.declarations, "declarations", declarationOf),
    tables: listOf(found.tables, "tables", tableOf),
  };
  assertReferences(program);
  return program;
};

export const readProgram = (path: string): Program => {
  try {
    return parseProgram(readFileSync(path, "utf8"));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${path}: ${message}`);
  }
};
