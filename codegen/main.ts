import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseExport } from "./export.ts";
import { lowerStandalone } from "./lower.ts";
import {
  BASE,
  baseModule,
  FIELDS,
  fieldModule,
  loadProgram,
  READBACK,
  scanSpec,
} from "./modules.ts";
import { emitProgram } from "./program-json.ts";
import { readbackModule } from "./readback.ts";
import { representation } from "./representation.ts";
import { emitRust } from "./rust.ts";
import { emitTypeScript } from "./typescript.ts";

const USAGE =
  "usage: node codegen/main.ts modules|typescript|rust|readback|program SPEC WORK, " +
  "or standalone EXPORT";

const run = (args: readonly string[]): string => {
  const [command, spec, work, ...rest] = args;
  if (command === "standalone" && spec !== undefined && work === undefined) {
    return emitProgram(lowerStandalone(parseExport(readFileSync(spec, "utf8"))));
  }
  if (spec === undefined || work === undefined || rest.length > 0) throw new Error(USAGE);
  switch (command) {
    case "modules": {
      const modules = scanSpec(spec);
      for (const { name } of modules) {
        copyFileSync(join(spec, `${name}.lyr`), join(work, `${name}.lyr`));
      }
      writeFileSync(join(work, `${FIELDS}.lyr`), fieldModule(modules, representation));
      writeFileSync(join(work, `${BASE}.lyr`), baseModule(modules));
      return "";
    }
    case "typescript":
      return emitTypeScript(loadProgram(work, representation), "spec/");
    case "rust":
      return emitRust(loadProgram(work, representation), "spec/");
    case "program":
      return emitProgram(loadProgram(work, representation));
    case "readback": {
      const program = loadProgram(work, representation);
      writeFileSync(join(work, `${READBACK}.lyr`), readbackModule(program, scanSpec(spec)));
      return "";
    }
    default:
      throw new Error(USAGE);
  }
};

try {
  process.stdout.write(run(process.argv.slice(2)));
} catch (error) {
  process.stderr.write(`codegen: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
