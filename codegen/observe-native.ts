import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { casesFor, type Case } from "./cases.ts";
import { identifier, PROBES, type Datum } from "./data.ts";
import {
  isNumberMeaning,
  readProgram,
  type IdentifierMeaning,
  type Meaning,
  type NumberMeaning,
  type Program,
  type RecordType,
  type SumType,
  type Table,
  type Type,
} from "./declarations.ts";
import { assertSpecExported } from "./inventory.ts";
import {
  assertAllObserved,
  declarationOf,
  holdsTable,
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

const CASES_PER_FUNCTION = 50;

export type Pair = readonly [string, string];

export type Arm = { readonly constructorName: string; readonly inner: Printed | null };

export type Printed = (source: string) => string;

export type Dialect = {
  readonly number: (meaning: NumberMeaning, number: number) => string;
  readonly identifier: (meaning: IdentifierMeaning, number: number) => string;
  readonly constant: (name: string) => string;
  readonly table: (key: Meaning, value: Type, entries: readonly Pair[]) => string;
  readonly record: (name: string, fields: readonly Pair[]) => string;
  readonly variant: (type: string, constructor: string, argument: string | null) => string;
  readonly shared: (name: string) => string;
  readonly definition: (name: string, type: string, body: string) => string;
  readonly term: (name: string, source: string) => string;
  readonly numberTerm: (source: string) => string;
  readonly identifierTerm: (source: string) => string;
  readonly readName: (table: Table) => string;
  readonly call: (name: string, values: readonly string[]) => string;
  readonly fallible: (call: string) => string;
  readonly keyCheck: (field: string, probes: readonly string[]) => string;
  readonly block: (call: string, checks: readonly string[], printed: readonly string[]) => string;
  readonly sumPrinter: (name: string, arms: readonly Arm[]) => string;
  readonly recordPrinter: (name: string, fields: readonly (readonly [string, Printed])[]) => string;
  readonly program: (parts: {
    readonly printers: readonly string[];
    readonly inputs: readonly string[];
    readonly groups: readonly (readonly string[])[];
    readonly probes: readonly string[];
  }) => string;
};

export type Target = {
  readonly language: string;
  readonly dialect: (program: Program) => Dialect;
  readonly assertDeclared: (source: string, program: Program) => void;
};

const writer = (program: Program, dialect: Dialect) => {
  const shared = new Map<string, { readonly name: string; readonly type: string }>();
  const fallible = new Set(
    program.declarations.flatMap((declaration) =>
      declaration.kind === "function" && declaration.fallible ? [declaration.name] : [],
    ),
  );

  const scalar = (meaning: Meaning, number: number): string => {
    if (isNumberMeaning(meaning)) return dialect.number(meaning, number);
    identifier(number);
    return dialect.identifier(meaning, number);
  };

  const value = (type: Type, datum: Datum): string => {
    const reject = (): Error => new Error("a case value does not fit its type");
    if (datum.kind === "constant") return dialect.constant(datum.name);
    switch (type.kind) {
      case "number":
        if (datum.kind !== "natural") throw reject();
        return scalar(type.meaning, datum.value);
      case "table": {
        if (datum.kind !== "table") throw reject();
        const declared = tableOf(program, type.record, type.field);
        const entries = datum.entries.map(
          ([key, entry]): Pair => [scalar(declared.key, key), value(declared.value, entry)],
        );
        return dialect.table(declared.key, declared.value, entries);
      }
      case "record": {
        if (datum.kind !== "record") throw reject();
        const { fields } = declarationOf(program, "record", type.name);
        if (datum.fields.size !== fields.length) throw reject();
        const items = fields.map((field): Pair => {
          const part = datum.fields.get(field.name);
          if (part === undefined) throw reject();
          return [field.name, value(field.type, part)];
        });
        const written = dialect.record(type.name, items);
        if (!holdsTable(program, type)) return written;
        const known = shared.get(written) ?? {
          name: `input_${shared.size + 1}`,
          type: type.name,
        };
        shared.set(written, known);
        return dialect.shared(known.name);
      }
      case "sum": {
        if (datum.kind !== "constructor") throw reject();
        const { constructors } = declarationOf(program, "type", type.name);
        const constructor = constructors.find(({ name }) => name === datum.name);
        if (constructor === undefined) throw reject();
        const { argument } = constructor;
        if ((argument === null) !== (datum.argument === null)) throw reject();
        if (argument === null || datum.argument === null) {
          return dialect.variant(type.name, datum.name, null);
        }
        return dialect.variant(type.name, datum.name, value(argument, datum.argument));
      }
    }
  };

  const printed = (type: Type, source: string): string => {
    switch (type.kind) {
      case "sum":
      case "record":
        return dialect.term(type.name, source);
      case "number":
        return isNumberMeaning(type.meaning)
          ? dialect.numberTerm(source)
          : dialect.identifierTerm(source);
      case "table":
        throw new Error("a table is only printed through its entries");
    }
  };

  const sumPrinter = (type: SumType): string =>
    dialect.sumPrinter(
      type.name,
      type.constructors.map(({ name, argument }) => ({
        constructorName: name,
        inner: argument === null ? null : (source) => printed(argument, source),
      })),
    );

  const recordPrinter = (type: RecordType): string =>
    dialect.recordPrinter(
      type.name,
      type.fields.map((field) => [field.name, (source) => printed(field.type, source)]),
    );

  const selected = (current: Case, { field, probe }: Selector): string => {
    if (field === null) return "result";
    if (probe === null) return `result.${field}`;
    if (current.kind !== "call") throw new Error("only a call gives a record");
    const type = signatureOf(program, current.name).result;
    if (type.kind !== "record") throw new Error(`"${current.name}" does not give a record`);
    const declared = tableOf(program, type.name, field);
    return dialect.call(dialect.readName(declared), [`result.${field}`, scalar(declared.key, probe)]);
  };

  const probes = PROBES.map((probe) => identifier(probe));

  const keyChecks = (selectors: readonly Selector[]): readonly string[] => {
    const tables = new Set(
      selectors.flatMap(({ field, probe }) => (field !== null && probe !== null ? [field] : [])),
    );
    return [...tables].map((field) => dialect.keyCheck(field, probes));
  };

  const block = (current: Case): string => {
    const types = parameterTypesOf(program, current);
    const values = inputsOf(current).map((datum, index) => {
      const type = types[index];
      if (type === undefined) throw new Error("a case has too many arguments");
      return value(type, datum);
    });
    let call: string;
    if (current.kind === "update") {
      const declared = updatedTableOf(program, current);
      const [base = "", entry = ""] = values;
      const key = scalar(declared.key, current.key);
      const updated = dialect.call("put", [base, key, entry]);
      call = dialect.call(dialect.readName(declared), [updated, scalar(declared.key, current.at)]);
    } else {
      call = dialect.call(current.name, values);
      if (fallible.has(current.name)) call = dialect.fallible(call);
    }
    const selectors = selectorsFor(program, current);
    return dialect.block(
      call,
      keyChecks(selectors),
      selectors.map((selector) => printed(selector.type, selected(current, selector))),
    );
  };

  return (selectedCases: readonly Case[]): string => {
    const groups: (readonly Case[])[] = [];
    for (let start = 0; start < selectedCases.length; start += CASES_PER_FUNCTION) {
      groups.push(selectedCases.slice(start, start + CASES_PER_FUNCTION));
    }
    const blocks = groups.map((group) => group.map(block));
    const printers = program.declarations.flatMap((declaration) => {
      if (declaration.kind === "type") return [sumPrinter(declaration)];
      if (declaration.kind !== "record") return [];
      const type: Type = { kind: "record", name: declaration.name };
      return holdsTable(program, type) ? [] : [recordPrinter(declaration)];
    });
    const inputs = [...shared].map(([written, { name, type }]) =>
      dialect.definition(name, type, written),
    );
    return dialect.program({ printers, inputs, groups: blocks, probes });
  };
};

const proofsFrom = (
  program: Program,
  selected: readonly Case[],
  output: string,
): readonly Proof[] => {
  const lines = output.split("\n");
  if (lines.pop() !== "") throw new Error("the observed output is cut off");
  let next = 0;
  const prove = prover(program);
  const proofs = selected.flatMap((current) =>
    prove(current, inputsOf(current), (lyren) =>
      selectorsFor(program, current).map(() => {
        const line = lines[next];
        next += 1;
        if (line === undefined) throw new Error("the observed output has too few results");
        for (const [name] of line.matchAll(/[a-z][a-z0-9_]*(?![a-z0-9_]| :=)/g)) lyren.use(name);
        return line;
      }),
    ),
  );
  if (next !== lines.length) throw new Error("the observed output has too many results");
  return proofs;
};

const run = (args: readonly string[], target: Target): string => {
  const usage =
    `usage: node codegen/observe-${target.language}.ts program PROGRAM SOURCE, ` +
    "or proofs SPEC PROGRAM WORK OUTPUT";
  const observed = (path: string) => {
    const program = readProgram(path);
    const selected = casesFor(program);
    assertAllObserved(program, selected);
    return { program, selected };
  };

  const [command, ...operands] = args;
  if (command === "program") {
    const [programPath, sourcePath, ...rest] = operands;
    if (programPath === undefined || sourcePath === undefined || rest.length > 0) {
      throw new Error(usage);
    }
    const { program, selected } = observed(programPath);
    target.assertDeclared(readFileSync(sourcePath, "utf8"), program);
    return writer(program, target.dialect(program))(selected);
  }
  const [spec, programPath, work, output, ...rest] = operands;
  if (
    command !== "proofs" ||
    spec === undefined ||
    programPath === undefined ||
    work === undefined ||
    output === undefined ||
    rest.length > 0
  ) {
    throw new Error(usage);
  }
  const { program, selected } = observed(programPath);
  assertSpecExported(specModules(spec), program);
  const proofs = proofsFrom(program, selected, readFileSync(output, "utf8"));
  const written = writeModules(spec, work, program, proofs);
  writeFileSync(join(work, "proofs.count"), `${proofs.length}\n`);
  process.stderr.write(`${selected.length} cases, ${proofs.length} proofs\n`);
  return written;
};

export const observe = (target: Target): void => {
  try {
    process.stdout.write(run(process.argv.slice(2), target));
  } catch (error) {
    process.stderr.write(`codegen: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  }
};
