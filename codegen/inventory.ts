import {
  IDENTIFIER_MEANINGS,
  MATCHED_MEANINGS,
  MEANINGS,
  NUMBER_MEANINGS,
  type Program,
} from "./declarations.ts";
import {
  BLOOD_NAMESPACE,
  bloodReadName,
  bloodTypeName,
  rustReadName,
  rustTypeName,
  typescriptName,
  typescriptReadName,
} from "./names.ts";
import type { SpecModule } from "./spec-modules.ts";

// These are expanded into their callers, so the export has no declaration of their own.
const EXPANDED: readonly string[] = ["choose", "judge"];

const TYPESCRIPT_HELPERS = MEANINGS.map(typescriptName);

const RUST_METHODS: ReadonlySet<string> = new Set([
  ...IDENTIFIER_MEANINGS.flatMap((meaning) => [
    `${rustTypeName(meaning)}::new`,
    `${rustTypeName(meaning)}::as_str`,
  ]),
  ...NUMBER_MEANINGS.flatMap((meaning) => [
    `${rustTypeName(meaning)}::new`,
    `${rustTypeName(meaning)}::get`,
  ]),
]);

const RUST_ITEM = /^pub (fn|struct|enum) ([A-Za-z0-9_]+)/;
const RUST_METHOD =
  /^\s+pub(?:\([^)]*\))?\s+(?:(?:const|async|unsafe|extern(?:\s+"[^"]*")?)\s+)*fn\s+(\w+)/;
const RUST_IMPL = /^impl(?:<[^>]*>)?\s+(?:.*\sfor\s+)?(\w+)/;

const BLOOD_METHODS: ReadonlyMap<string, boolean> = new Map([
  ...IDENTIFIER_MEANINGS.flatMap((meaning) => [
    [`${bloodTypeName(meaning)}.new`, true] as const,
    [`${bloodTypeName(meaning)}.as_str`, false] as const,
  ]),
  ...NUMBER_MEANINGS.flatMap((meaning) => [
    [`${bloodTypeName(meaning)}.new`, false] as const,
    [`${bloodTypeName(meaning)}.get`, false] as const,
  ]),
]);
const BLOOD_FUNCTION = /^pub fn ([A-Za-z0-9_.]+)[(<]/;
const BLOOD_OTHER_LINE = new RegExp(
  [
    "^$",
    "^\\s(?!\\s*pub fn )",
    "^//",
    `^namespace ${BLOOD_NAMESPACE}$`,
    "^@derive\\([A-Za-z, ]+\\)$",
    "^pub (?:struct|enum) \\w+ \\{\\}?$",
    "^impl std\\.Show for \\w+ \\{$",
    "^priv fn ",
    "^[)>}]",
  ].join("|"),
);

const markers = (program: Program, trait: string, typeName: (name: string) => string) => {
  const shared = program.declarations.some(
    (declaration) =>
      declaration.kind === "primitive" && declaration.operation.kind === "same_kind_match",
  );
  return new Set(
    shared
      ? [trait, ...MATCHED_MEANINGS.map((name) => `impl Identifier for ${typeName(name)} {}`)]
      : [],
  );
};

const values = (program: Program) =>
  program.declarations.filter(
    (declaration) => declaration.kind !== "type" && declaration.kind !== "record",
  );

// The names come from the sources of spec/, so a rule that the generator skips does not go unnoticed.
export const assertSpecExported = (modules: readonly SpecModule[], program: Program): void => {
  const exported = new Set(values(program).map(({ name }) => name));
  const listed = EXPANDED.find((name) => exported.has(name));
  if (listed !== undefined) {
    throw new Error(`"${listed}" is listed as expanded into its callers, but the export has it`);
  }
  for (const { name: module, definitions } of modules) {
    const missing = definitions.find((name) => !exported.has(name) && !EXPANDED.includes(name));
    if (missing !== undefined) {
      throw new Error(`the specification defines "${missing}" in "${module}", which is not exported`);
    }
  }
};

const fallibilityOf = (
  program: Program,
  readName: (table: Program["tables"][number]) => string,
): ReadonlyMap<string, boolean> =>
  new Map([
    ...program.tables.map((table) => [readName(table), false] as const),
    ...values(program).map(
      (found) => [found.name, found.kind === "function" && found.fallible] as const,
    ),
  ]);

const signatureAt = (lines: readonly string[], index: number): string | null => {
  const end = lines.findIndex((other, at) => at >= index && other.endsWith("{"));
  return end < 0 ? null : lines.slice(index, end + 1).join(" ");
};

export const assertTypeScriptDeclared = (
  exported: readonly string[],
  program: Program,
): void => {
  const declared = new Set([
    ...TYPESCRIPT_HELPERS,
    ...program.tables.map(typescriptReadName),
    ...values(program).map(({ name }) => typescriptName(name)),
  ]);
  const unknown = exported.find((name) => !declared.has(name));
  if (unknown !== undefined) {
    throw new Error(`the generated TypeScript exports "${unknown}", which is not declared`);
  }
};

export const assertRustDeclared = (source: string, program: Program): void => {
  const fallible = fallibilityOf(program, rustReadName);
  const marked = markers(program, "pub trait Identifier: Eq {}", rustTypeName);
  const lines = source.split("\n");
  let implemented = "";
  for (const [index, line] of lines.entries()) {
    implemented = RUST_IMPL.exec(line)?.[1] ?? implemented;
    const method = RUST_METHOD.exec(line)?.[1];
    if (method !== undefined && !RUST_METHODS.has(`${implemented}::${method}`)) {
      throw new Error(`the generated Rust has an unknown method "${implemented}::${method}"`);
    }
    if (!line.startsWith("pub") || marked.has(line)) continue;
    const [, kind, name = ""] = RUST_ITEM.exec(line) ?? [];
    if (kind === undefined) throw new Error(`the generated Rust has an unknown item "${line}"`);
    if (kind !== "fn") continue;
    const expected = fallible.get(name);
    if (expected === undefined) {
      throw new Error(`the generated Rust has "${name}", which is not declared`);
    }
    const signature = signatureAt(lines, index);
    if (signature === null) {
      throw new Error(`the signature of "${name}" in the generated Rust has no body`);
    }
    if (signature.includes("-> Result<") !== expected) {
      throw new Error(`"${name}" is declared with another fallibility than the generated Rust`);
    }
  }
};

export const assertBloodDeclared = (source: string, program: Program): void => {
  const fallible = new Map([...BLOOD_METHODS, ...fallibilityOf(program, bloodReadName)]);
  const marked = markers(program, "pub trait Identifier {}", bloodTypeName);
  const lines = source.split("\n");
  for (const [index, line] of lines.entries()) {
    const name = BLOOD_FUNCTION.exec(line)?.[1];
    if (name === undefined) {
      if (BLOOD_OTHER_LINE.test(line) || marked.has(line)) continue;
      throw new Error(`the generated Blood has an unknown item "${line}"`);
    }
    const expected = fallible.get(name);
    if (expected === undefined) {
      throw new Error(`the generated Blood has "${name}", which is not declared`);
    }
    const signature = signatureAt(lines, index);
    if (signature === null) {
      throw new Error(`the signature of "${name}" in the generated Blood has no body`);
    }
    if (signature.includes(" fails {") !== expected) {
      throw new Error(`"${name}" is declared with another fallibility than the generated Blood`);
    }
  }
};
