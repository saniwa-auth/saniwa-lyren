import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseExport } from "./export.ts";
import type { Program } from "./ir.ts";
import { accessorName, lower } from "./lower.ts";
import type { FieldType, Representation } from "./representation.ts";

export const FIELDS = "representation_fields";
export const BASE = "representation_base";
export const READBACK = "readback";

export type Imports = ReadonlyMap<string, readonly string[]>;

export type SpecModule = {
  readonly name: string;
  readonly names: readonly string[];
  readonly imports: Imports;
};

const DECLARATION = /^let \{pub\} ([a-z][a-z0-9_]*)/gm;
const IMPORT = /^let env\.([a-z][a-z0-9_.]*)\.\(([^)]*)\)/gm;

export const scanSpec = (directory: string): readonly SpecModule[] => {
  const files = readdirSync(directory)
    .filter((file) => file.endsWith(".lyr"))
    .sort();
  return files.map((file) => {
    const name = file.slice(0, -".lyr".length);
    if ([FIELDS, BASE, READBACK].includes(name)) {
      throw new Error(`module name "${name}" is used by the generator`);
    }
    const source = readFileSync(join(directory, file), "utf8");
    const names = [...source.matchAll(DECLARATION)].map(([, declared = ""]) => declared);
    if (names.length === 0) throw new Error(`module "${name}" declares no public name`);
    const imports = new Map(
      [...source.matchAll(IMPORT)].map(([, module = "", list = ""]) => [
        module,
        list
          .split(",")
          .map((item) => item.trim())
          .filter((item) => item !== ""),
      ]),
    );
    return { name, names, imports };
  });
};

const importLine = (module: string, names: readonly string[]): string =>
  `let env.${module}.(\n  ${names.join(", ")},\n)`;

const standardImports = (modules: readonly SpecModule[]): readonly string[] => {
  const local = new Set(modules.map(({ name }) => name));
  const merged = new Map<string, Set<string>>([["core.num", new Set(["nat"])]]);
  for (const { imports } of modules) {
    for (const [module, names] of imports) {
      if (local.has(module)) continue;
      const known = merged.get(module) ?? new Set();
      for (const name of names) known.add(name);
      merged.set(module, known);
    }
  }
  return [...merged].map(([module, names]) => importLine(module, [...names].sort()));
};

export const baseModule = (modules: readonly SpecModule[]): string =>
  `${standardImports(modules).join("\n")}\n`;

const fieldTypeSource = (type: FieldType): string => {
  switch (type.kind) {
    case "number":
      return "nat";
    case "named":
      return type.name;
    case "table":
      return `nat -> ${type.value}`;
  }
};

export const fieldModule = (
  modules: readonly SpecModule[],
  representation: Representation,
): string => {
  const imports = modules.map(({ name, names }) => importLine(name, names));
  const accessors = representation.records.flatMap((record, index) =>
    record.fields.map(
      (field, position) =>
        `let {pub} ${accessorName(index, position)} : ${record.name} -> ` +
        `${fieldTypeSource(field.type)} := | r -> r.${field.name}`,
    ),
  );
  return `${["let env.core.num.(nat)", ...imports, ...accessors].join("\n")}\n`;
};

export const loadProgram = (work: string, representation: Representation): Program => {
  const read = (module: string) => parseExport(readFileSync(join(work, `${module}.exp`), "utf8"));
  return lower(read(FIELDS), read(BASE), representation);
};
