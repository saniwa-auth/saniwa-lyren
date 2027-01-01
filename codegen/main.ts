import { copyFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { emitBlood } from "./blood.ts";
import {
  BASE,
  baseModule,
  FIELDS,
  fieldModule,
  loadProgram,
  READBACK,
  scanSpec,
} from "./modules.ts";
import { readbackModule } from "./readback.ts";
import { representation } from "./representation.ts";
import { emitRust } from "./rust.ts";
import { emitTypeScript } from "./typescript.ts";

const USAGE = "usage: node codegen/main.ts modules|typescript|rust|blood|readback SPEC WORK";

const run = (args: readonly string[]): string => {
  const [command, spec, work, ...rest] = args;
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
    case "blood":
      return emitBlood(loadProgram(work, representation), "spec/");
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
