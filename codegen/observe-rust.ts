import { IDENTIFIERS } from "./data.ts";
import { IDENTIFIER_MEANINGS } from "./declarations.ts";
import { assertRustDeclared } from "./inventory.ts";
import { rustReadName, rustTypeName, rustVariantName } from "./names.ts";
import { observe, type Dialect } from "./observe-native.ts";

const LIBRARY = "library";

const rust: Dialect = {
  number: (meaning, number) => `${LIBRARY}::${rustTypeName(meaning)}::new(${number})`,
  identifier: (meaning, number) => `${meaning}(${number})`,
  constant: (name) => `${LIBRARY}::${name}()`,
  table: (_key, _value, entries) =>
    entries.length === 0
      ? "std::collections::BTreeMap::new()"
      : `std::collections::BTreeMap::from([${entries
          .map(([key, entry]) => `(${key}, ${entry})`)
          .join(", ")}])`,
  record: (name, fields) => {
    const items = fields.map(([field, source]) => `${field}: ${source}`).join(", ");
    return `${LIBRARY}::${rustTypeName(name)} { ${items} }`;
  },
  variant: (type, constructor, argument) => {
    const name = `${LIBRARY}::${rustVariantName(type, constructor)}`;
    return argument === null ? name : `${name}(${argument})`;
  },
  shared: (name) => `${name}()`,
  definition: (name, type, body) =>
    [`fn ${name}() -> ${LIBRARY}::${rustTypeName(type)} {`, `    ${body}`, "}"].join("\n"),
  term: (name, source) => `term_${name}(&${source})`,
  numberTerm: (source) => `${source}.get().to_string()`,
  identifierTerm: (source) => `number_of(${source}.as_str())`,
  readName: rustReadName,
  call: (name, values) => `${LIBRARY}::${name}(${values.map((value) => `&${value}`).join(", ")})`,
  fallible: (call) => `${call}.expect("time overflow")`,
  keyCheck: (field, probes) => {
    const known = probes.map((probe) => JSON.stringify(probe)).join(", ");
    return `        assert!(result.${field}.keys().all(|key| [${known}].contains(&key.as_str())));`;
  },
  block: (call, checks, printed) =>
    [
      "    {",
      `        let result = ${call};`,
      ...checks,
      ...printed.map((source) => `        println!("{}", ${source});`),
      "    }",
    ].join("\n"),
  sumPrinter: (name, arms) => {
    const lines = arms.map(({ constructorName, inner }) => {
      const variant = `${LIBRARY}::${rustVariantName(name, constructorName)}`;
      if (inner === null) return `        ${variant} => "${constructorName}".to_string(),`;
      const source = inner("(*argument)");
      return `        ${variant}(argument) => format!("({} {})", "${constructorName}", atom(&${source})),`;
    });
    return [
      `fn term_${name}(value: &${LIBRARY}::${rustTypeName(name)}) -> String {`,
      "    match value {",
      ...lines,
      "    }",
      "}",
    ].join("\n");
  },
  recordPrinter: (name, fields) => {
    const items = fields.map((field) => `${field.name} := {}`).join(", ");
    const checks: string[] = [];
    const values = fields.map((field) => {
      const source = `value.${field.name}`;
      if (field.kind === "value") return field.printed(source);
      const entries = field.entries(source);
      const slots = entries.map(([probe]) => `${probe} {}`).join(", ");
      checks.push(`    assert!(${source}.keys().all(|key| PROBES.contains(&key.as_str())));`);
      return `format!("[${slots}]", ${entries.map(([, entry]) => entry).join(", ")})`;
    });
    return [
      `fn term_${name}(value: &${LIBRARY}::${rustTypeName(name)}) -> String {`,
      ...checks,
      "    format!(",
      `        "(${items})",`,
      ...values.map((value) => `        ${value},`),
      "    )",
      "}",
    ].join("\n");
  },
  program: ({ printers, inputs, groups, probes }) => {
    const identifiers = IDENTIFIER_MEANINGS.map((meaning) => {
      const type = `${LIBRARY}::${rustTypeName(meaning)}`;
      return [
        `fn ${meaning}(number: usize) -> ${type} {`,
        `    ${type}::new(IDENTIFIERS[number].to_string()).expect("empty identifier")`,
        "}",
      ].join("\n");
    });
    const functions = groups.map((group, index) =>
      [`fn cases_${index + 1}() {`, ...group, "}"].join("\n"),
    );
    const names = IDENTIFIERS.map((text) => JSON.stringify(text)).join(", ");
    const blocks = [
      `#![allow(dead_code)]\n\nuse saniwa_lyren_exchange as ${LIBRARY};`,
      `const IDENTIFIERS: [&str; ${IDENTIFIERS.length}] = [${names}];`,
      `const PROBES: [&str; ${probes.length}] = [${probes.map((probe) => JSON.stringify(probe)).join(", ")}];`,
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
    return [{ name: "main.rs", text: `${blocks.join("\n\n")}\n` }];
  },
};

observe({ language: "rust", dialect: () => rust, assertDeclared: assertRustDeclared });
