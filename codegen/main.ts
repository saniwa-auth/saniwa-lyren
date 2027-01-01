import { readFileSync } from "node:fs";
import { parseExport } from "./export.ts";
import { lower } from "./lower.ts";
import { emitTypeScript } from "./typescript.ts";

const generate = (args: readonly string[]): string => {
  const [exportPath, source, ...rest] = args;
  if (exportPath === undefined || source === undefined || rest.length > 0) {
    throw new Error("usage: node codegen/main.ts EXPORT SOURCE");
  }
  return emitTypeScript(lower(parseExport(readFileSync(exportPath, "utf8"))), source);
};

try {
  process.stdout.write(generate(process.argv.slice(2)));
} catch (error) {
  process.stderr.write(`codegen: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
