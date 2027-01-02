import { IDENTIFIER_MEANINGS, MEANINGS, NUMBER_MEANINGS, type Program } from "./declarations.ts";
import { rustReadName, rustTypeName, typescriptName, typescriptReadName } from "./names.ts";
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
  const fallible = new Map<string, boolean>([
    ...program.tables.map((table) => [rustReadName(table), false] as const),
    ...values(program).map(
      (found) => [found.name, found.kind === "function" && found.fallible] as const,
    ),
  ]);
  const lines = source.split("\n");
  let implemented = "";
  for (const [index, line] of lines.entries()) {
    implemented = RUST_IMPL.exec(line)?.[1] ?? implemented;
    const method = RUST_METHOD.exec(line)?.[1];
    if (method !== undefined && !RUST_METHODS.has(`${implemented}::${method}`)) {
      throw new Error(`the generated Rust has an unknown method "${implemented}::${method}"`);
    }
    if (!line.startsWith("pub")) continue;
    const [, kind, name = ""] = RUST_ITEM.exec(line) ?? [];
    if (kind === undefined) throw new Error(`the generated Rust has an unknown item "${line}"`);
    if (kind !== "fn") continue;
    const expected = fallible.get(name);
    if (expected === undefined) {
      throw new Error(`the generated Rust has "${name}", which is not declared`);
    }
    const end = lines.findIndex((other, at) => at >= index && other.endsWith("{"));
    if (end < 0) throw new Error(`the signature of "${name}" in the generated Rust has no body`);
    const signature = lines.slice(index, end + 1).join(" ");
    if (signature.includes("-> Result<") !== expected) {
      throw new Error(`"${name}" is declared with another fallibility than the generated Rust`);
    }
  }
};
