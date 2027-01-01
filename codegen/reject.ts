import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseExport } from "./export.ts";
import { FIELDS, loadProgram, scanSpec } from "./modules.ts";
import { representation } from "./representation.ts";
import { emitTypeScript } from "./typescript.ts";

const USAGE = "usage: node codegen/reject.ts SPEC WORK EXAMPLE";

const generate = (args: readonly string[]): string => {
  const [spec, work, example, ...rest] = args;
  if (spec === undefined || work === undefined || example === undefined || rest.length > 0) {
    throw new Error(USAGE);
  }
  const declared = scanSpec(spec).find(({ name }) => name === example);
  if (declared === undefined) throw new Error(`no module "${example}" in "${spec}"`);
  const nodes = parseExport(readFileSync(join(work, `${FIELDS}.exp`), "utf8"));
  const values = nodes.flatMap((node) =>
    node.kind === "def" &&
    declared.names.includes(node.name) &&
    nodes[node.type - 1]?.kind !== "univ"
      ? [{ name: node.name, naturals: [] }]
      : [],
  );
  const extended = { ...representation, generated: [...representation.generated, ...values] };
  return emitTypeScript(loadProgram(work, extended), "spec/");
};

try {
  process.stdout.write(generate(process.argv.slice(2)));
} catch (error) {
  process.stderr.write(`codegen: ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
}
