import { IDENTIFIERS } from "./data.ts";
import { observe, type Dialect } from "./observe-native.ts";
import { identifierTypeName, typeName, variantName } from "./rust.ts";
import type { IdentifierMeaning } from "./representation.ts";

const USAGE = "usage: node codegen/observe-rust.ts program|proofs SPEC WORK [OUTPUT]";
const LIBRARY = "library";
const IDENTIFIER_MEANINGS: readonly IdentifierMeaning[] = [
  "authorization_code",
  "client_id",
  "token_id",
];

const rust: Dialect = {
  time: (number) => `${LIBRARY}::Time::new(${number})`,
  identifier: (meaning, number) => `${meaning}(${number})`,
  constant: (name, fallible) => {
    const call = `${LIBRARY}::${name}()`;
    return fallible ? `${call}.expect("time overflow")` : call;
  },
  table: (_key, _value, entries) =>
    entries.length === 0
      ? "std::collections::BTreeMap::new()"
      : `std::collections::BTreeMap::from([${entries
          .map(([key, entry]) => `(${key}, ${entry})`)
          .join(", ")}])`,
  record: (name, fields) => {
    const items = fields.map(([field, source]) => `${field}: ${source}`).join(", ");
    return `${LIBRARY}::${typeName(name)} { ${items} }`;
  },
  variant: (type, constructor, argument) => {
    const name = `${LIBRARY}::${variantName(type, constructor)}`;
    return argument === null ? name : `${name}(${argument})`;
  },
  shared: (name) => `${name}()`,
  definition: (name, type, body) =>
    [`fn ${name}() -> ${LIBRARY}::${typeName(type)} {`, `    ${body}`, "}"].join("\n"),
  term: (name, source) => `term_${name}(&${source})`,
  timeTerm: (source) => `${source}.get().to_string()`,
  identifierTerm: (source) => `number_of(${source}.as_str())`,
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
      const variant = `${LIBRARY}::${variantName(name, constructorName)}`;
      if (inner === null) return `        ${variant} => "${constructorName}".to_string(),`;
      const source = inner("(*argument)");
      return `        ${variant}(argument) => format!("({} {})", "${constructorName}", atom(&${source})),`;
    });
    return [
      `fn term_${name}(value: &${LIBRARY}::${typeName(name)}) -> String {`,
      "    match value {",
      ...lines,
      "    }",
      "}",
    ].join("\n");
  },
  recordPrinter: (name, fields) => {
    const items = fields.map(([field]) => `${field} := {}`).join(", ");
    return [
      `fn term_${name}(value: &${LIBRARY}::${typeName(name)}) -> String {`,
      "    format!(",
      `        "(${items})",`,
      ...fields.map(([field, printed]) => `        ${printed(`value.${field}`)},`),
      "    )",
      "}",
    ].join("\n");
  },
  program: ({ printers, inputs, groups }) => {
    const identifiers = IDENTIFIER_MEANINGS.map((meaning) => {
      const type = `${LIBRARY}::${identifierTypeName(meaning)}`;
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
  },
};

observe(USAGE, () => rust);
