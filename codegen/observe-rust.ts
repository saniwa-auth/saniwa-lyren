import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { casesFor, type Case } from "./cases.ts";
import { IDENTIFIERS, identifier, PROBES, type Datum } from "./data.ts";
import {
  IDENTIFIER_MEANINGS,
  isNumberMeaning,
  readProgram,
  type Meaning,
  type Program,
  type RecordType,
  type SumType,
  type Type,
} from "./declarations.ts";
import { assertRustDeclared, assertSpecExported } from "./inventory.ts";
import { rustReadName, rustTypeName, rustVariantName } from "./names.ts";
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

const USAGE =
  "usage: node codegen/observe-rust.ts program PROGRAM RUST, " +
  "or proofs SPEC PROGRAM WORK OUTPUT";
const CASES_PER_FUNCTION = 50;
const LIBRARY = "library";

const writer = (program: Program) => {
  const shared = new Map<string, { readonly name: string; readonly type: string }>();
  const fallible = new Set(
    program.declarations.flatMap((declaration) =>
      declaration.kind === "function" && declaration.fallible ? [declaration.name] : [],
    ),
  );

  const scalar = (meaning: Meaning, number: number): string => {
    if (isNumberMeaning(meaning)) return `${LIBRARY}::${rustTypeName(meaning)}::new(${number})`;
    identifier(number);
    return `${meaning}(${number})`;
  };

  const value = (type: Type, datum: Datum): string => {
    const reject = (): Error => new Error("a case value does not fit its type");
    if (datum.kind === "constant") return `${LIBRARY}::${datum.name}()`;
    switch (type.kind) {
      case "number":
        if (datum.kind !== "natural") throw reject();
        return scalar(type.meaning, datum.value);
      case "table": {
        if (datum.kind !== "table") throw reject();
        const declared = tableOf(program, type.record, type.field);
        const entries = datum.entries.map(
          ([key, entry]) => `(${scalar(declared.key, key)}, ${value(declared.value, entry)})`,
        );
        return entries.length === 0
          ? "std::collections::BTreeMap::new()"
          : `std::collections::BTreeMap::from([${entries.join(", ")}])`;
      }
      case "record": {
        if (datum.kind !== "record") throw reject();
        const { fields } = declarationOf(program, "record", type.name);
        if (datum.fields.size !== fields.length) throw reject();
        const items = fields.map((field) => {
          const part = datum.fields.get(field.name);
          if (part === undefined) throw reject();
          return `${field.name}: ${value(field.type, part)}`;
        });
        const written = `${LIBRARY}::${rustTypeName(type.name)} { ${items.join(", ")} }`;
        if (!holdsTable(program, type)) return written;
        const known = shared.get(written) ?? {
          name: `input_${shared.size + 1}`,
          type: rustTypeName(type.name),
        };
        shared.set(written, known);
        return `${known.name}()`;
      }
      case "sum": {
        if (datum.kind !== "constructor") throw reject();
        const { constructors } = declarationOf(program, "type", type.name);
        const constructor = constructors.find(({ name }) => name === datum.name);
        if (constructor === undefined) throw reject();
        const { argument } = constructor;
        if ((argument === null) !== (datum.argument === null)) throw reject();
        const name = `${LIBRARY}::${rustVariantName(type.name, datum.name)}`;
        if (argument === null || datum.argument === null) return name;
        return `${name}(${value(argument, datum.argument)})`;
      }
    }
  };

  const printed = (type: Type, source: string): string => {
    switch (type.kind) {
      case "sum":
      case "record":
        return `term_${type.name}(&${source})`;
      case "number":
        return isNumberMeaning(type.meaning)
          ? `${source}.get().to_string()`
          : `number_of(${source}.as_str())`;
      case "table":
        throw new Error("a table is only printed through its entries");
    }
  };

  const sumPrinter = (type: SumType): string => {
    const arms = type.constructors.map(({ name, argument }) => {
      const variant = `${LIBRARY}::${rustVariantName(type.name, name)}`;
      if (argument === null) return `        ${variant} => "${name}".to_string(),`;
      const inner = printed(argument, "(*argument)");
      return `        ${variant}(argument) => format!("({} {})", "${name}", atom(&${inner})),`;
    });
    return [
      `fn term_${type.name}(value: &${LIBRARY}::${rustTypeName(type.name)}) -> String {`,
      "    match value {",
      ...arms,
      "    }",
      "}",
    ].join("\n");
  };

  const recordPrinter = (type: RecordType): string => {
    const items = type.fields.map((field) => `${field.name} := {}`).join(", ");
    return [
      `fn term_${type.name}(value: &${LIBRARY}::${rustTypeName(type.name)}) -> String {`,
      "    format!(",
      `        "(${items})",`,
      ...type.fields.map((field) => `        ${printed(field.type, `value.${field.name}`)},`),
      "    )",
      "}",
    ].join("\n");
  };

  const selected = (current: Case, { field, probe }: Selector): string => {
    if (field === null) return "result";
    if (probe === null) return `result.${field}`;
    if (current.kind !== "call") throw new Error("only a call gives a record");
    const type = signatureOf(program, current.name).result;
    if (type.kind !== "record") throw new Error(`"${current.name}" does not give a record`);
    const declared = tableOf(program, type.name, field);
    return `${LIBRARY}::${rustReadName(declared)}(&result.${field}, &${scalar(declared.key, probe)})`;
  };

  const keyChecks = (selectors: readonly Selector[]): readonly string[] => {
    const tables = new Set(
      selectors.flatMap(({ field, probe }) => (field !== null && probe !== null ? [field] : [])),
    );
    const probes = PROBES.map((probe) => JSON.stringify(identifier(probe))).join(", ");
    return [...tables].map(
      (field) =>
        `        assert!(result.${field}.keys().all(|key| [${probes}].contains(&key.as_str())));`,
    );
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
      const updated = `${LIBRARY}::put(&${base}, &${key}, &${entry})`;
      call = `${LIBRARY}::${rustReadName(declared)}(&${updated}, &${scalar(declared.key, current.at)})`;
    } else {
      const references = values.map((source) => `&${source}`).join(", ");
      call = `${LIBRARY}::${current.name}(${references})`;
      if (fallible.has(current.name)) call = `${call}.expect("time overflow")`;
    }
    const selectors = selectorsFor(program, current);
    return [
      "    {",
      `        let result = ${call};`,
      ...keyChecks(selectors),
      ...selectors.map(
        (selector) =>
          `        println!("{}", ${printed(selector.type, selected(current, selector))});`,
      ),
      "    }",
    ].join("\n");
  };

  return (selectedCases: readonly Case[]): string => {
    const groups: (readonly Case[])[] = [];
    for (let start = 0; start < selectedCases.length; start += CASES_PER_FUNCTION) {
      groups.push(selectedCases.slice(start, start + CASES_PER_FUNCTION));
    }
    const functions = groups.map((group, index) =>
      [`fn cases_${index + 1}() {`, ...group.map(block), "}"].join("\n"),
    );
    const printers = program.declarations.flatMap((declaration) => {
      if (declaration.kind === "type") return [sumPrinter(declaration)];
      if (declaration.kind !== "record") return [];
      const type: Type = { kind: "record", name: declaration.name };
      return holdsTable(program, type) ? [] : [recordPrinter(declaration)];
    });
    const identifiers = IDENTIFIER_MEANINGS.map((meaning) => {
      const type = `${LIBRARY}::${rustTypeName(meaning)}`;
      return [
        `fn ${meaning}(number: usize) -> ${type} {`,
        `    ${type}::new(IDENTIFIERS[number].to_string()).expect("empty identifier")`,
        "}",
      ].join("\n");
    });
    const inputs = [...shared].map(([written, { name, type }]) =>
      [`fn ${name}() -> ${LIBRARY}::${type} {`, `    ${written}`, "}"].join("\n"),
    );
    const names = IDENTIFIERS.map((text) => JSON.stringify(text)).join(", ");
    const blocks = [
      `#![allow(dead_code)]\n\nuse saniwa_lyren_exchange as ${LIBRARY};`,
      `const IDENTIFIERS: [&str; ${IDENTIFIERS.length}] = [${names}];`,
      [
        "fn number_of(text: &str) -> String {",
        "    IDENTIFIERS",
        "        .iter()",
        "        .position(|known| *known == text)",
        '        .expect("unknown identifier")',
        "        .to_string()",
        "}",
      ].join("\n"),
      [
        "fn atom(term: &str) -> String {",
        "    if term.contains(' ') && !term.starts_with('(') {",
        '        format!("({term})")',
        "    } else {",
        "        term.to_string()",
        "    }",
        "}",
      ].join("\n"),
      ...identifiers,
      ...printers,
      ...inputs,
      ...functions,
      ["fn main() {", ...groups.map((_, index) => `    cases_${index + 1}();`), "}"].join("\n"),
    ];
    return `${blocks.join("\n\n")}\n`;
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

const observedProgram = (path: string) => {
  const program = readProgram(path);
  const selected = casesFor(program);
  assertAllObserved(program, selected);
  return { program, selected };
};

const observer = (args: readonly string[]): string => {
  const [programPath, sourcePath, ...rest] = args;
  if (programPath === undefined || sourcePath === undefined || rest.length > 0) {
    throw new Error(USAGE);
  }
  const { program, selected } = observedProgram(programPath);
  assertRustDeclared(readFileSync(sourcePath, "utf8"), program);
  return writer(program)(selected);
};

const run = (args: readonly string[]): string => {
  const [command, ...operands] = args;
  if (command === "program") return observer(operands);
  const [spec, programPath, work, output, ...rest] = operands;
  if (
    command !== "proofs" ||
    spec === undefined ||
    programPath === undefined ||
    work === undefined ||
    output === undefined ||
    rest.length > 0
  ) {
    throw new Error(USAGE);
  }
  const { program, selected } = observedProgram(programPath);
  assertSpecExported(specModules(spec), program);
  const proofs = proofsFrom(program, selected, readFileSync(output, "utf8"));
  const written = writeModules(spec, work, program, proofs);
  writeFileSync(join(work, "proofs.count"), `${proofs.length}\n`);
  process.stderr.write(`${selected.length} cases, ${proofs.length} proofs\n`);
  return written;
};

try {
  process.stdout.write(run(process.argv.slice(2)));
} catch (error) {
  process.stderr.write(`codegen: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
