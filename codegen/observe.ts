import { resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { pathToFileURL } from "node:url";
import type * as Exchange from "../generated/typescript/exchange.ts";
import { casesFor, type Case } from "./cases.ts";
import { identifier, natural, numberOf, PROBES, table, tagged, type Datum } from "./data.ts";
import {
  isEnumeration,
  isNumberMeaning,
  readProgram,
  type Meaning,
  type Program,
  type Table,
  type Type,
} from "./declarations.ts";
import { assertSpecExported, assertTypeScriptDeclared } from "./inventory.ts";
import { typescriptName, typescriptReadName } from "./names.ts";
import {
  assertAllObserved,
  declarationOf,
  inputsOf,
  parameterTypesOf,
  prover,
  selectorsFor,
  signatureOf,
  tableOf,
  updatedTableOf,
  writeModules,
  type Proof,
  type Selector,
} from "./proofs.ts";
import { specModules } from "./spec-modules.ts";

const USAGE = "usage: node codegen/observe.ts SPEC PROGRAM WORK MODULE";

type Generated = typeof Exchange;

const accept = <Value>(parsed: Exchange.Parsed<Value>): Value => {
  if (parsed.kind !== "ok") throw new Error("a case value was rejected");
  return parsed.value;
};

const adapter = (program: Program, generated: Generated) => {
  const exported = (name: string): unknown => {
    const found: unknown = Reflect.get(generated, name);
    if (found === undefined) throw new Error(`"${name}" is not exported`);
    return found;
  };

  const invoke = (name: string, values: readonly unknown[]): unknown => {
    const found = exported(name);
    if (typeof found !== "function") throw new Error(`"${name}" is not a function`);
    return Reflect.apply(found, undefined, values);
  };

  const scalar = (meaning: Meaning, number: number): unknown => {
    switch (meaning) {
      case "authorization_code":
        return accept(generated.authorizationCode(identifier(number)));
      case "client_id":
        return accept(generated.clientId(identifier(number)));
      case "token_id":
        return accept(generated.tokenId(identifier(number)));
      case "session_id":
        return accept(generated.sessionId(identifier(number)));
      case "user_id":
        return accept(generated.userId(identifier(number)));
      case "login_id":
        return accept(generated.loginId(identifier(number)));
      case "browser_id":
        return accept(generated.browserId(identifier(number)));
      case "time":
        return accept(generated.time(number));
      case "duration":
        return accept(generated.duration(number));
    }
  };

  const materialize = (type: Type, datum: Datum): unknown => {
    if (datum.kind === "constant") return exported(typescriptName(datum.name));
    const reject = (): Error => new Error("a case value does not fit its type");
    switch (type.kind) {
      case "number":
        if (datum.kind !== "natural") throw reject();
        return scalar(type.meaning, datum.value);
      case "table": {
        if (datum.kind !== "table") throw reject();
        const { key, value } = tableOf(program, type.record, type.field);
        return new Map(
          datum.entries.map(([at, entry]) => [scalar(key, at), materialize(value, entry)]),
        );
      }
      case "record": {
        if (datum.kind !== "record") throw reject();
        const { fields } = declarationOf(program, "record", type.name);
        if (datum.fields.size !== fields.length) throw reject();
        return Object.fromEntries(
          fields.map((field) => {
            const part = datum.fields.get(field.name);
            if (part === undefined) throw reject();
            return [typescriptName(field.name), materialize(field.type, part)];
          }),
        );
      }
      case "sum": {
        const declared = declarationOf(program, "type", type.name);
        if (datum.kind !== "constructor") throw reject();
        const constructor = declared.constructors.find(({ name }) => name === datum.name);
        if (constructor === undefined) throw reject();
        const { argument } = constructor;
        if ((argument === null) !== (datum.argument === null)) throw reject();
        if (isEnumeration(declared)) return datum.name;
        if (argument === null || datum.argument === null) return { kind: datum.name };
        return { kind: datum.name, value: materialize(argument, datum.argument) };
      }
    }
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

  const number = (meaning: Meaning, value: unknown): number => {
    if (isNumberMeaning(meaning)) {
      if (typeof value === "number" && Number.isSafeInteger(value) && value >= 0) return value;
    } else if (typeof value === "string") {
      return numberOf(value);
    }
    throw new Error(`${JSON.stringify(value)} is not a value of "${meaning}"`);
  };

  const entries = (type: Table, value: unknown): readonly (readonly [number, Datum])[] => {
    if (!(value instanceof Map)) throw new Error(`table "${type.field}" is not a Map`);
    return [...value].map(
      ([at, entry]) => [number(type.key, at), read(type.value, entry)] as const,
    );
  };

  const record = (type: string, value: unknown): object => {
    const { fields } = declarationOf(program, "record", type);
    return properties(
      value,
      fields.map((field) => typescriptName(field.name)),
      type,
    );
  };

  const read = (type: Type, value: unknown): Datum => {
    switch (type.kind) {
      case "number":
        return natural(number(type.meaning, value));
      case "table":
        return table(entries(tableOf(program, type.record, type.field), value));
      case "record": {
        const object = record(type.name, value);
        const { fields } = declarationOf(program, "record", type.name);
        return {
          kind: "record",
          fields: new Map(
            fields.map((field) => {
              const part: unknown = Reflect.get(object, typescriptName(field.name));
              return [field.name, read(field.type, part)];
            }),
          ),
        };
      }
      case "sum": {
        const { constructors } = declarationOf(program, "type", type.name);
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
        if (enumeration) return tagged(constructor.name);
        const object = properties(value, argument === null ? ["kind"] : ["kind", "value"], type.name);
        if (argument === null) return tagged(constructor.name);
        return tagged(constructor.name, read(argument, Reflect.get(object, "value")));
      }
    }
  };

  const extractor = (
    result: Type,
    output: unknown,
  ): ((selector: Selector) => unknown) => {
    return ({ field, probe }) => {
      if (field === null || result.kind !== "record") return output;
      const part: unknown = Reflect.get(record(result.name, output), typescriptName(field));
      if (probe === null) return part;
      const declared = tableOf(program, result.name, field);
      const unprobed = entries(declared, part).find(([key]) => !PROBES.includes(key));
      if (unprobed !== undefined) {
        throw new Error(`table "${declared.field}" has a key ${unprobed[0]} that is not compared`);
      }
      return invoke(typescriptReadName(declared), [part, identifier(probe)]);
    };
  };

  const resultType = (current: Case): Type =>
    current.kind === "update"
      ? updatedTableOf(program, current).value
      : signatureOf(program, current.name).result;

  const run = (current: Case, values: readonly unknown[]): unknown => {
    if (current.kind === "update") {
      const declared = updatedTableOf(program, current);
      const [base, value] = values;
      if (!(base instanceof Map)) throw new Error("the updated value is not a Map");
      const updated = generated.put(base, scalar(declared.key, current.key), value);
      return invoke(typescriptReadName(declared), [updated, scalar(declared.key, current.at)]);
    }
    const declared = program.declarations.find(
      (declaration) => declaration.kind !== "type" && declaration.name === current.name,
    );
    const name = typescriptName(current.name);
    return declared?.kind === "constant" ? exported(name) : invoke(name, values);
  };

  const prove = prover(program);

  return (current: Case): readonly Proof[] => {
    const types = parameterTypesOf(program, current);
    const given = inputsOf(current);
    const typeAt = (index: number): Type => {
      const type = types[index];
      if (type === undefined) throw new Error("a case has too many arguments");
      return type;
    };
    const values = given.map((datum, index) => materialize(typeAt(index), datum));
    const observed = (): readonly Datum[] =>
      values.map((value, index) => read(typeAt(index), value));
    const before = observed();
    const output = run(current, values);
    if (current.kind === "call" && !isDeepStrictEqual(observed(), before)) {
      throw new Error(`"${current.name}" changed its input`);
    }
    return prove(current, before, (lyren) => {
      const extract = extractor(resultType(current), output);
      return selectorsFor(program, current).map((selector) =>
        lyren.term(selector.type, read(selector.type, extract(selector))),
      );
    });
  };
};

const observe = async (args: readonly string[]): Promise<string> => {
  const [spec, programPath, work, modulePath, ...rest] = args;
  if (
    spec === undefined ||
    programPath === undefined ||
    work === undefined ||
    modulePath === undefined ||
    rest.length > 0
  ) {
    throw new Error(USAGE);
  }
  const program = readProgram(programPath);
  assertSpecExported(specModules(spec), program);
  const generated: Generated = await import(pathToFileURL(resolve(modulePath)).href);
  assertTypeScriptDeclared(Object.keys(generated), program);
  const selected = casesFor(program);
  assertAllObserved(program, selected);

  const proofs = selected.flatMap(adapter(program, generated));
  const written = writeModules(spec, work, program, proofs);
  process.stderr.write(`${selected.length} cases, ${proofs.length} proofs\n`);
  return written;
};

try {
  process.stdout.write(await observe(process.argv.slice(2)));
} catch (error) {
  process.stderr.write(`codegen: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
