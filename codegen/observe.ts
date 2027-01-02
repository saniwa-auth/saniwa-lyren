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
      case "nonce_value":
        return accept(generated.nonceValue(identifier(number)));
      case "session_id":
        return accept(generated.sessionId(identifier(number)));
      case "user_id":
        return accept(generated.userId(identifier(number)));
      case "login_id":
        return accept(generated.loginId(identifier(number)));
      case "logout_id":
        return accept(generated.logoutId(identifier(number)));
      case "browser_id":
        return accept(generated.browserId(identifier(number)));
      case "attempt_source":
        return accept(generated.attemptSource(identifier(number)));
      case "attempt_pair":
        return accept(generated.attemptPair(identifier(number)));
      case "time":
        return accept(generated.time(number));
      case "duration":
        return accept(generated.duration(number));
      case "count":
        return accept(generated.count(number));
      case "round":
        return accept(generated.round(number));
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

  const mapOf = (type: Table, value: unknown): ReadonlyMap<unknown, unknown> => {
    if (!(value instanceof Map)) throw new Error(`table "${type.field}" is not a Map`);
    return value;
  };

  // An input is read as it is, to see that it did not change.
  const stored = (type: Table, value: unknown): readonly (readonly [number, Datum])[] =>
    [...mapOf(type, value)].map(
      ([at, entry]) => [number(type.key, at), read(type.value, entry, "input")] as const,
    );

  const assertProbed = (type: Table, value: unknown): void => {
    const keys = [...mapOf(type, value).keys()].map((at) => number(type.key, at));
    const unprobed = keys.find((key) => !PROBES.includes(key));
    if (unprobed !== undefined) {
      throw new Error(`table "${type.field}" has a key ${unprobed} that is not compared`);
    }
  };

  // An output is read through its generated function, which gives the value for missing keys.
  const looked = (type: Table, value: unknown): readonly (readonly [number, Datum])[] => {
    assertProbed(type, value);
    return PROBES.flatMap((probe) => {
      const found: unknown = invoke(typescriptReadName(type), [value, scalar(type.key, probe)]);
      const entry = read(type.value, found, "output");
      const missing =
        entry.kind === "constructor" && entry.name === type.empty && entry.argument === null;
      return missing ? [] : [[probe, entry] as const];
    });
  };

  const record = (type: string, value: unknown): object => {
    const { fields } = declarationOf(program, "record", type);
    return properties(
      value,
      fields.map((field) => typescriptName(field.name)),
      type,
    );
  };

  const read = (type: Type, value: unknown, role: "input" | "output"): Datum => {
    switch (type.kind) {
      case "number":
        return natural(number(type.meaning, value));
      case "table": {
        const declared = tableOf(program, type.record, type.field);
        return table(role === "input" ? stored(declared, value) : looked(declared, value));
      }
      case "record": {
        const object = record(type.name, value);
        const { fields } = declarationOf(program, "record", type.name);
        return {
          kind: "record",
          fields: new Map(
            fields.map((field) => {
              const part: unknown = Reflect.get(object, typescriptName(field.name));
              return [field.name, read(field.type, part, role)];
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
        return tagged(constructor.name, read(argument, Reflect.get(object, "value"), role));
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
      assertProbed(declared, part);
      return invoke(typescriptReadName(declared), [part, scalar(declared.key, probe)]);
    };
  };

  const resultType = (current: Case): Type =>
    current.kind === "update"
      ? updatedTableOf(program, current).value
      : signatureOf(program, current.name, current.identifier).result;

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
      values.map((value, index) => read(typeAt(index), value, "input"));
    const before = observed();
    const output = run(current, values);
    if (current.kind === "call" && !isDeepStrictEqual(observed(), before)) {
      throw new Error(`"${current.name}" changed its input`);
    }
    return prove(current, before, () => {
      const extract = extractor(resultType(current), output);
      return selectorsFor(program, current).map((selector) =>
        read(selector.type, extract(selector), "output"),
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
