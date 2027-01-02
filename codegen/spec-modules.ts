import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DECLARATION = /^let \{pub\} ([a-z][a-z0-9_]*)/gm;

export type SpecModule = { readonly name: string; readonly names: readonly string[] };

export const specModules = (directory: string): readonly SpecModule[] =>
  readdirSync(directory)
    .filter((file) => file.endsWith(".lyr"))
    .sort()
    .map((file) => {
      const source = readFileSync(join(directory, file), "utf8");
      const names = [...source.matchAll(DECLARATION)].map(([, declared = ""]) => declared);
      return { name: file.slice(0, -".lyr".length), names };
    });
