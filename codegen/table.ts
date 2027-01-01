import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseExport } from "./export.ts";
import type { Declaration, SumType, Type } from "./ir.ts";
import { lowerStandalone } from "./lower.ts";
import { valueName } from "./typescript.ts";
import { isEnumeration } from "./walk.ts";

const USAGE = "usage: node codegen/table.ts MODULE [--spec NAME=EXPORT]... [FUNCTION=OBSERVED]...";
const NAME = /^[a-z][a-z0-9_]*$/;

type Spec = { readonly module: string; readonly program: readonly Declaration[] };
type Target = { readonly name: string; readonly observed: string };
type Value = string | { readonly kind: string; readonly value?: Value };
type Definition = Extract<Declaration, { readonly kind: "function" | "constant" }>;

const parsePair = (text: string): readonly [string, string] => {
  const at = text.indexOf("=");
  if (at < 1 || at === text.length - 1) throw new Error(USAGE);
  return [text.slice(0, at), text.slice(at + 1)];
};

const parseArguments = (args: readonly string[]) => {
  const [modulePath, ...rest] = args;
  const specs: Spec[] = [];
  const targets: Target[] = [];
  const tokens = rest[Symbol.iterator]();
  for (const token of tokens) {
    if (token === "--spec") {
      const [module, path] = parsePair(tokens.next().value ?? "");
      const nodes = parseExport(readFileSync(path, "utf8"));
      specs.push({ module, program: lowerStandalone(nodes).declarations });
    } else {
      const [name, observed] = parsePair(token);
      targets.push({ name, observed });
    }
  }
  const whole = specs.at(-1);
  if (modulePath === undefined || whole === undefined || targets.length === 0) {
    throw new Error(USAGE);
  }
  return { modulePath, specs, targets, program: whole.program };
};

const definitionsOf = (program: readonly Declaration[]): readonly Definition[] =>
  program.filter((declaration) => declaration.kind === "function" || declaration.kind === "constant");

const sumName = (type: Type): string => {
  if (type.kind !== "sum") throw new Error(`a table only compares sum types, not "${type.kind}"`);
  return type.name;
};

const definitionsToObserve = (
  program: readonly Declaration[],
  targets: readonly Target[],
): readonly (readonly [Definition, string])[] => {
  const definitions = definitionsOf(program);
  const missing = definitions.find(({ name }) => !targets.some((target) => target.name === name));
  if (missing !== undefined) {
    throw new Error(`"${missing.name}" is not compared with the specification`);
  }
  const seen = new Set<string>();
  return targets.map(({ name, observed }) => {
    const definition = definitions.find((declaration) => declaration.name === name);
    if (definition === undefined) {
      throw new Error(`"${name}" is not a function or constant in the export`);
    }
    if (!NAME.test(observed) || seen.has(observed)) {
      throw new Error(`"${observed}" is not a usable observed name`);
    }
    seen.add(observed);
    return [definition, observed];
  });
};

const atom = (term: string): string => (term.includes(" ") ? `(${term})` : term);

const renderTable = (
  program: readonly Declaration[],
  specs: readonly Spec[],
  observations: readonly (readonly [Definition, string])[],
  implementationOf: (definition: Definition) => unknown,
): string => {
  const types = new Map(
    program
      .filter((declaration) => declaration.kind === "type")
      .map((type) => [type.name, type]),
  );
  const imported = new Set<string>();
  const binders = new Set<string>();
  let eliminates = false;

  const use = (name: string): string => {
    imported.add(name);
    return name;
  };
  const binder = (prefix: string, index: number): string => {
    const name = `${prefix}${index}`;
    binders.add(name);
    return name;
  };
  const typeAt = (name: string): SumType => {
    const type = types.get(name);
    if (type === undefined) throw new Error(`type "${name}" is not in the export`);
    return type;
  };

  const term = (typeName: string, value: unknown, context: string): string => {
    const type = typeAt(typeName);
    const reject = (reason: string): Error =>
      new Error(`${context} gave ${JSON.stringify(value)}, ${reason} "${typeName}"`);
    if (isEnumeration(type)) {
      const found = type.constructors.find(({ name }) => name === value);
      if (found === undefined) throw reject("which is not a constructor of");
      return use(found.name);
    }
    if (typeof value !== "object" || value === null) throw reject("which is not a value of");
    const kind: unknown = Reflect.get(value, "kind");
    const constructor = type.constructors.find(({ name }) => name === kind);
    if (constructor === undefined) throw reject("whose kind is not a constructor of");
    const { argument } = constructor;
    const expected = argument === null ? ["kind"] : ["kind", "value"];
    const keys = Reflect.ownKeys(value);
    if (keys.length !== expected.length || !expected.every((key) => keys.includes(key))) {
      throw reject("whose properties do not match");
    }
    if (argument === null) return use(constructor.name);
    const inner = term(sumName(argument), Reflect.get(value, "value"), context);
    return `${use(constructor.name)} ${atom(inner)}`;
  };

  const split = (
    typeName: string,
    variable: string,
    result: string,
    depth: number,
    rest: (value: Value, depth: number) => string,
  ): string => {
    const type = typeAt(typeName);
    const methods = type.constructors.map(({ name, argument }) => {
      if (argument === null) {
        return atom(rest(isEnumeration(type) ? name : { kind: name }, depth + 1));
      }
      const bound = binder("z", depth);
      const received = sumName(argument);
      const inner = split(received, bound, result, depth + 1, (value, next) =>
        rest({ kind: name, value }, next),
      );
      return `(| (${bound} : ${use(received)}) -> ${inner})`;
    });
    eliminates = true;
    const motive = `(| (${binder("y", depth)} : ${use(typeName)}) -> ${use(result)})`;
    return `elim ${motive} ${methods.join(" ")} ${variable}`;
  };

  const functionBlock = (
    definition: Extract<Definition, { readonly kind: "function" }>,
    observed: string,
  ): string => {
    const implementation = implementationOf(definition);
    if (typeof implementation !== "function") {
      throw new Error(`function "${valueName(definition.name)}" is not exported by the module`);
    }
    const types = definition.parameters.map(sumName);
    const result = sumName(definition.result);
    const parameters = types.map((_, index) => binder("x", index + 1));
    const rows = (values: readonly Value[], depth: number): string => {
      const type = types[values.length];
      const variable = parameters[values.length];
      if (type === undefined || variable === undefined) {
        const context = `"${definition.name}" for ${JSON.stringify(values)}`;
        const output: unknown = Reflect.apply(implementation, undefined, values);
        return term(result, output, context);
      }
      return split(type, variable, result, depth, (value, next) =>
        rows([...values, value], next),
      );
    };
    const signature = [...types, result].map(use).join(" -> ");
    return [
      `let {pub} ${observed} : ${signature} :=`,
      `  | ${parameters.join(" ")} ->`,
      `    ${rows([], 1)}`,
    ].join("\n");
  };

  const blocks = observations.map(([definition, observed]) => {
    if (definition.kind === "function") return functionBlock(definition, observed);
    const type = sumName(definition.type);
    const value = term(type, implementationOf(definition), `"${definition.name}"`);
    return `let {pub} ${observed} : ${use(type)} := ${value}`;
  });

  const reserved = new Set(["elim", ...binders]);
  const collision =
    [...imported].find(
      (name) => reserved.has(name) || observations.some(([, observed]) => observed === name),
    ) ?? observations.find(([, observed]) => reserved.has(observed))?.[1];
  if (collision !== undefined) {
    throw new Error(`name "${collision}" collides with a name used by the table module`);
  }

  const declaredBy = (spec: Spec): readonly string[] =>
    spec.program.flatMap((declaration) =>
      declaration.kind === "type"
        ? [declaration.name, ...declaration.constructors.map(({ name }) => name)]
        : [declaration.name],
    );
  const remaining = new Set(imported);
  const imports = specs.flatMap((spec) => {
    const names = declaredBy(spec)
      .filter((name) => remaining.delete(name))
      .sort();
    return names.length === 0 ? [] : [`let env.${spec.module}.(\n  ${names.join(", ")},\n)`];
  });
  const header = [...(eliminates ? ["let env.core.proof.(elim)"] : []), ...imports].join("\n");

  return `${[header, ...blocks].join("\n\n")}\n`;
};

const table = async (args: readonly string[]): Promise<string> => {
  const { modulePath, specs, targets, program } = parseArguments(args);
  const observations = definitionsToObserve(program, targets);
  const loaded: object = await import(pathToFileURL(resolve(modulePath)).href);
  return renderTable(program, specs, observations, (definition) =>
    Reflect.get(loaded, valueName(definition.name)),
  );
};

try {
  process.stdout.write(await table(process.argv.slice(2)));
} catch (error) {
  process.stderr.write(`codegen: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
