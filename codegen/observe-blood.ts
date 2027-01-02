import { IDENTIFIERS, identifier } from "./data.ts";
import type { Program } from "./declarations.ts";
import { assertBloodDeclared } from "./inventory.ts";
import {
  BLOOD_NAMESPACE,
  bloodReadName,
  bloodTypeName,
  bloodVariantName,
  bloodVariantPattern,
} from "./names.ts";
import { observe, type Dialect } from "./observe-native.ts";

const qualified = (name: string): string => `${BLOOD_NAMESPACE}.${name}`;

const blood = (program: Program): Dialect => {
  const overflows = program.declarations.some(
    (declaration) => declaration.kind === "function" && declaration.fallible,
  );
  const failures = ["EmptyIdentifier", ...(overflows ? ["TimeOverflow"] : [])].map(qualified);
  const failing = (...others: readonly string[]): string =>
    ` fails { ${[...others, ...failures].join(", ")} }`;
  const tables = new Map<string, { readonly name: string; readonly type: string }>();
  const typeSources = new Map(
    program.declarations.flatMap((declaration) =>
      declaration.kind === "type" || declaration.kind === "record"
        ? [[declaration.name, qualified(bloodTypeName(declaration.name))] as const]
        : [],
    ),
  );

  return {
    number: (meaning, number) => `${qualified(bloodTypeName(meaning))}.new(${number})`,
    identifier: (meaning, number) =>
      `${qualified(bloodTypeName(meaning))}.new(${JSON.stringify(identifier(number))})?`,
    constant: (name) => `${qualified(name)}()`,
    table: (key, value, entries) => {
      if (value.kind !== "sum") throw new Error("a table does not hold a sum type");
      const types = [qualified(bloodTypeName(key)), typeSources.get(value.name)];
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
      return `${qualified(bloodTypeName(name))} { ${items} }`;
    },
    variant: (type, constructor, argument) => {
      const name = qualified(bloodVariantName(type, constructor));
      return argument === null ? name : `${name}(${argument})`;
    },
    shared: (name) => `${name}()?`,
    definition: (name, type, body) =>
      [
        `fn ${name}() -> ${qualified(bloodTypeName(type))}${failing()} {`,
        `    ${body}`,
        "}",
      ].join("\n"),
    term: (name, source) => `term_${name}(${source})`,
    numberTerm: (source) => `${source}.get()`,
    identifierTerm: (source) => `number_of(${source}.as_str())`,
    readName: bloodReadName,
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
        const pattern = bloodVariantPattern(constructorName);
        if (inner === null) return `        ${pattern} => "${constructorName}",`;
        return `        ${pattern}(argument) => "(${constructorName} \${atom(${inner("argument")})})",`;
      });
      return [
        `fn term_${name}(value: ${qualified(bloodTypeName(name))}) -> str {`,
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
        `fn term_${name}(value: ${qualified(bloodTypeName(name))}) -> str {`,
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

observe({ language: "blood", dialect: blood, assertDeclared: assertBloodDeclared });
