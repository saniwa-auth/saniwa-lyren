import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const DECLARATION = /^let \{pub\} ([a-z][a-z0-9_]*)(\s*:\s*type\s+\d+\s*:=)?/gm;

export type SpecModule = {
  readonly name: string;
  readonly names: readonly string[];
  readonly definitions: readonly string[];
};

export const specModules = (directory: string): readonly SpecModule[] =>
  readdirSync(directory)
    .filter((file) => file.endsWith(".lyr"))
    .sort()
    .map((file) => {
      const source = readFileSync(join(directory, file), "utf8");
      const found = [...source.matchAll(DECLARATION)];
      const names = found.map(([, declared = ""]) => declared);
      const definitions = found.flatMap(([, declared = "", type]) =>
        type === undefined ? [declared] : [],
      );
      return { name: file.slice(0, -".lyr".length), names, definitions };
    });
