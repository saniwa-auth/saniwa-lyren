import { NAMESPACE, variantName } from "./blood.ts";
import { IDENTIFIERS, identifier } from "./data.ts";
import type { Program } from "./ir.ts";
import { identifierTypeName, meaningOf, surveyOf, typeName } from "./model.ts";
import { observe, type Dialect } from "./observe-native.ts";
import { pascalName } from "./walk.ts";

const USAGE = "usage: node codegen/observe-blood.ts program|proofs SPEC WORK [OUTPUT]";

const qualified = (name: string): string => `${NAMESPACE}.${name}`;

const blood = (program: Program): Dialect => {
  const failures = surveyOf(program).errors.map(qualified);
  const failing = (...others: readonly string[]): string => {
    const names = [...others, ...failures];
    return names.length === 0 ? "" : ` fails { ${names.join(", ")} }`;
  };
  const tables = new Map<string, { readonly name: string; readonly type: string }>();
  const typeSources = new Map(
    program.declarations.flatMap((declaration) =>
      declaration.kind === "type" || declaration.kind === "record"
        ? [[declaration.name, qualified(typeName(declaration.name))] as const]
        : [],
    ),
  );

  return {
    time: (number) => `${qualified("Time")}.new(${number})`,
    identifier: (meaning, number) =>
      `${qualified(identifierTypeName(meaning))}.new(${JSON.stringify(identifier(number))})?`,
    constant: (name, fallible) => `${qualified(name)}()${fallible ? "?" : ""}`,
    table: (key, value, entries) => {
      if (value.kind !== "sum") throw new Error("a table does not hold a sum type");
      const types = [qualified(meaningOf(key).type), typeSources.get(value.name)];
      const empty = `Map.new<${types.join(", ")}>()`;
      if (entries.length === 0) return empty;
      const body = [
        `    let table = ${empty}`,
        ...entries.map(([entryKey, entry]) => `    table.insert(${entryKey}, ${entry})`),
        "    table",
      ].join("\n");
      const known = tables.get(body) ?? {
        name: `table_${tables.size + 1}`,
        type: `Map<${types.join(", ")}>`,
      };
      tables.set(body, known);
      return `${known.name}()?`;
    },
    record: (name, fields) => {
      const items = fields.map(([field, source]) => `${field}: ${source}`).join(", ");
      return `${qualified(typeName(name))} { ${items} }`;
    },
    variant: (type, constructor, argument) => {
      const name = qualified(variantName(type, constructor));
      return argument === null ? name : `${name}(${argument})`;
    },
    shared: (name) => `${name}()?`,
    definition: (name, type, body) =>
      [
        `fn ${name}() -> ${qualified(typeName(type))}${failing()} {`,
        `    ${body}`,
        "}",
      ].join("\n"),
    term: (name, source) => `term_${name}(${source})`,
    timeTerm: (source) => `${source}.get()`,
    identifierTerm: (source) => `number_of(${source}.as_str())`,
    call: (name, values) => `${qualified(name)}(${values.join(", ")})`,
    fallible: (call) => `${call}?`,
    keyCheck: (field) =>
      [
        `        for key in result.${field}.keys_view() {`,
        "            assert probed(key.as_str())",
        "        }",
      ].join("\n"),
    block: (call, checks, printed) =>
      [
        "    {",
        `        let result = ${call}`,
        ...checks,
        ...printed.map((source) => `        out.push("\${${source}}\\n")`),
        "    }",
      ].join("\n"),
    sumPrinter: (name, arms) => {
      const lines = arms.map(({ constructorName, inner }) => {
        const pattern = `.${pascalName(constructorName)}`;
        if (inner === null) return `        ${pattern} => "${constructorName}",`;
        return `        ${pattern}(argument) => "(${constructorName} \${atom(${inner("argument")})})",`;
      });
      return [
        `fn term_${name}(value: ${qualified(typeName(name))}) -> str {`,
        "    match value {",
        ...lines,
        "    }",
        "}",
      ].join("\n");
    },
    recordPrinter: (name, fields) => {
      const items = fields
        .map(([field, printed]) => `${field} := \${${printed(`value.${field}`)}}`)
        .join(", ");
      return [
        `fn term_${name}(value: ${qualified(typeName(name))}) -> str {`,
        `    "(${items})"`,
        "}",
      ].join("\n");
    },
    program: ({ printers, inputs, groups, probes }) => {
      const functions = groups.map((group, index) =>
        [`fn cases_${index + 1}(mut out: str)${failing()} {`, ...group, "}"].join("\n"),
      );
      const definitions = [...tables].map(([body, { name, type }]) =>
        [`fn ${name}() -> ${type}${failing()} {`, body, "}"].join("\n"),
      );
      const blocks = [
        "namespace observer",
        [
          "fn number_of(text: str) -> str {",
          "    match text {",
          ...IDENTIFIERS.map((text, number) => `        ${JSON.stringify(text)} => "${number}",`),
          "        _ => {",
          "            assert false",
          '            ""',
          "        },",
          "    }",
          "}",
        ].join("\n"),
        [
          "fn probed(text: str) -> bool {",
          `    ${probes.map((probe) => `text == ${JSON.stringify(probe)}`).join(" || ")}`,
          "}",
        ].join("\n"),
        [
          "fn atom(term: str) -> str {",
          '    if term.contains(" ") && !term.starts_with("(") {',
          '        "($term)"',
          "    } else {",
          "        term.clone()",
          "    }",
          "}",
        ].join("\n"),
        ...printers,
        ...definitions,
        ...inputs,
        ...functions,
        [
          `pub fn main()${failing("std.sys.IoError")} {`,
          "    provide { std.sys.Host } {",
          '        let out = ""',
          ...groups.map((_, index) => `        cases_${index + 1}(mut out)?`),
          "        std.sys.Stdio.write_out(out)?",
          "    }",
          "}",
        ].join("\n"),
      ];
      return `${blocks.join("\n\n")}\n`;
    },
  };
};

observe(USAGE, blood);
