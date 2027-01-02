import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseExport } from "../../export.ts";
import { lower } from "../../lower.ts";
import { baseModule, fieldModule, scanSpec } from "../../modules.ts";
import { emitProgram } from "../../program-json.ts";
import { readbackModule } from "../../readback.ts";
import { representation } from "../../representation.ts";
import { emitRust } from "../../rust.ts";
import { emitTypeScript, valueName } from "../../typescript.ts";
import {
  bodyOf,
  children,
  isEnumeration,
  numberRepeated,
  pascalName,
  some,
  usedMeanings,
} from "../../walk.ts";
import { programText } from "./program_text.mjs";

const at = (name) => new URL(`expected/${name}`, import.meta.url);
const { program, modules } = JSON.parse(readFileSync(at("program.json"), "utf8"));
const specified = modules.map((module) => ({ ...module, imports: new Map() }));

const rust = emitRust(program, "spec/");
writeFileSync(at("fixture.rs"), rust);
// Not named .ts, since pnpm typecheck would take it for a source of this repository.
writeFileSync(at("fixture.ts.txt"), emitTypeScript(program, "spec/"));
writeFileSync(at("fixture.json"), emitProgram(program));
writeFileSync(at("fixture.txt"), programText(program));
writeFileSync(at("readback.txt"), readbackModule(program, specified));

// main_readback reads the names of the fixture from a directory.
mkdirSync(at("spec"), { recursive: true });
for (const { name, names } of modules) {
  const source = names.map((declared) => `let {pub} ${declared} := ()\n`).join("");
  writeFileSync(at(`spec/${name}.lyr`), source);
}

const exported = (name) =>
  parseExport(readFileSync(new URL(`../../testdata/${name}.exp`, import.meta.url), "utf8"));
const specification = fileURLToPath(new URL("../../../spec", import.meta.url));
const production = lower(exported("exchange"), exported("standard"), representation);
const scanned = scanSpec(specification);
writeFileSync(at("exchange.txt"), programText(production));
writeFileSync(at("exchange.readback"), readbackModule(production, scanned));

mkdirSync(at("modules"), { recursive: true });
writeFileSync(at("modules/representation_fields.lyr"), fieldModule(scanned, representation));
writeFileSync(at("modules/representation_base.lyr"), baseModule(scanned));

const describe = (type) => {
  if (type.kind === "number") return type.meaning;
  if (type.kind === "table") return `table ${type.record}.${type.field}`;
  return type.name;
};
const count = (node) => children(node).reduce((total, child) => total + count(child), 1);
const timed = (node) => node.kind === "time" || node.kind === "successor";
const body = (declaration) => {
  const found = bodyOf(declaration);
  return `body ${declaration.name} ${count(found)} ${some(found, timed)}`;
};

const walked = program.declarations.flatMap((declaration) => {
  const { kind, name } = declaration;
  if (kind === "type") return [`enumeration ${name} ${isEnumeration(declaration)}`];
  if (kind === "record") return [`fields ${name} ${declaration.fields.length}`];
  if (kind === "function") {
    const types = declaration.parameters.map(describe).join(" ");
    return [`takes ${name} ${types} gives ${describe(declaration.result)}`, body(declaration)];
  }
  if (kind === "constant") {
    return [`constant ${name} ${describe(declaration.type)}`, body(declaration)];
  }
  return [];
});

const used = usedMeanings(program);
const meanings = ["authorization_code", "client_id", "token_id", "time"].filter((m) => used.has(m));

// codegen/ does not export layout, checkNames or the allocators, so these lines are written by hand.
const layouts = [
  "f(a, b)",
  "{",
  "    a_long_item_that_does_not_fit_on_one_line_together_with_the_other_one_of_the_pair,",
  "    b: second_item,",
  "  }",
  "Ok(X {",
  "    a,",
  "})",
  "Ok(",
  "        X {",
  "        a,",
  "    },",
  "    )",
];
const looked = [
  "sum_of held 2",
  "record_of store 2",
  "table_of store.slots vacant",
  "sum_of_constructor held",
  "constructor_in slot",
  "field_of color",
  "same_type false",
  'type "nope" does not exist',
  'record "nope" does not exist',
  'table "store.nope" does not exist',
  'type "a" becomes "in", which is reserved',
  'types "a_b" and "a__b" both become "AB"',
];

const counts = ["records", "primitives", "generated", "helpers"]
  .map((key) => representation[key].length)
  .join(" ");

const shared = [
  `pascal ${pascalName("oauth_2_0")}`,
  `value ${valueName("check_redirect")}`,
  'quoted "red"',
  `numbered ${numberRepeated(["color", "held", "color"]).join(" ")}`,
  "allocated color3 held held2",
  ...layouts,
  "followed 1 2 3",
  "by_node found",
  `representation ${counts}`,
  `meanings ${meanings.join(" ")}`,
  ...walked,
  ...looked,
];
writeFileSync(at("shared.txt"), `${shared.join("\n")}\n`);
