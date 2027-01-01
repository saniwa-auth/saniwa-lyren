import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseExport } from "./export.ts";
import type { Enumeration, FunctionDefinition, Program } from "./ir.ts";
import { lower } from "./lower.ts";
import { valueName } from "./typescript.ts";

const enumerationOf = (program: Program, name: string): Enumeration => {
  for (const declaration of program) {
    if (declaration.kind === "enumeration" && declaration.name === name) return declaration;
  }
  throw new Error(`enumeration "${name}" is not in the export`);
};

const renderTable = (
  program: Program,
  definition: FunctionDefinition,
  call: (args: readonly string[]) => unknown,
  specModule: string,
): string => {
  const result = enumerationOf(program, definition.result);
  const parameters = definition.parameters.map((name) => enumerationOf(program, name));
  const imports = [
    ...new Set([...definition.parameters, result.name, ...result.constructors]),
  ].sort();
  const binders = parameters.map((_, index) => `x${index + 1}`);
  const motiveBinders = parameters.map((_, index) => `y${index + 1}`);
  const tableNames = new Set(["elim", "observed", ...binders, ...motiveBinders]);
  const collision = imports.find((name) => tableNames.has(name));
  if (collision !== undefined) {
    throw new Error(`name "${collision}" collides with a name used by the table module`);
  }

  const rows = (args: readonly string[]): string => {
    const parameter = parameters[args.length];
    if (parameter === undefined) {
      const value = call(args);
      if (typeof value !== "string" || !result.constructors.includes(value)) {
        throw new Error(
          `"${definition.name}" returned ${JSON.stringify(value)} for (${args.join(", ")}), ` +
            `which is not a constructor of "${result.name}"`,
        );
      }
      return value;
    }
    const methods = parameter.constructors.map((constructor) => {
      const method = rows([...args, constructor]);
      return args.length + 1 === parameters.length ? method : `(${method})`;
    });
    const motive = `(| (${motiveBinders[args.length]} : ${parameter.name}) -> ${result.name})`;
    return `elim ${motive} ${methods.join(" ")} ${binders[args.length]}`;
  };

  return [
    "let env.core.proof.(elim)",
    `let env.${specModule}.(`,
    `  ${imports.join(", ")},`,
    ")",
    "",
    `let {pub} observed : ${[...definition.parameters, result.name].join(" -> ")} :=`,
    `  | ${binders.join(" ")} ->`,
    `    ${rows([])}`,
    "",
  ].join("\n");
};

const table = async (args: readonly string[]): Promise<string> => {
  const [exportPath, modulePath, functionName, specModule, ...rest] = args;
  if (
    exportPath === undefined ||
    modulePath === undefined ||
    functionName === undefined ||
    specModule === undefined ||
    rest.length > 0
  ) {
    throw new Error("usage: node codegen/table.ts EXPORT MODULE FUNCTION SPEC_MODULE");
  }

  const program = lower(parseExport(readFileSync(exportPath, "utf8")));
  const definition = program
    .filter((declaration) => declaration.kind === "function")
    .find((declaration) => declaration.name === functionName);
  if (definition === undefined) {
    throw new Error(`function "${functionName}" is not in the export`);
  }

  const loaded: object = await import(pathToFileURL(resolve(modulePath)).href);
  const implementation: unknown = Reflect.get(loaded, valueName(functionName));
  if (typeof implementation !== "function") {
    throw new Error(`function "${valueName(functionName)}" is not exported by ${modulePath}`);
  }

  return renderTable(
    program,
    definition,
    (values) => Reflect.apply(implementation, undefined, values),
    specModule,
  );
};

try {
  process.stdout.write(await table(process.argv.slice(2)));
} catch (error) {
  process.stderr.write(`codegen: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
