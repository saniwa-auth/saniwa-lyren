import { readFileSync, writeFileSync } from "node:fs";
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

const at = (name) => new URL(`expected/${name}`, import.meta.url);
const { program, modules } = JSON.parse(readFileSync(at("program.json"), "utf8"));
const specified = modules.map((module) => ({ ...module, imports: new Map() }));

const rust = emitRust(program, "spec/");
writeFileSync(at("fixture.rs"), rust);
writeFileSync(at("fixture.ts"), emitTypeScript(program, "spec/"));
writeFileSync(at("readback.txt"), readbackModule(program, specified));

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

// rust.lyr writes only paint for now. The refusals are its own messages, and the blocks are those of rust.ts.
const paint = rust.split("\n\n").find((block) => block.includes("pub fn paint("));
const unported = "is not ported yet";
const guard = [
  paint.trimEnd(),
  `unwrapped: a sum with arguments ${unported}`,
  `take_slot: a sum with arguments ${unported}`,
  `lookup: a record type ${unported}`,
  `occupy: a record type ${unported}`,
  `release: a record type ${unported}`,
  `expire: a record type ${unported}`,
  `repaint: a call ${unported}`,
  "rematch: only an argument or a constructor can be matched yet",
  `same_client: a record type ${unported}`,
  `is_held: a sum with arguments ${unported}`,
  `occupy_twice: a record type ${unported}`,
  '"check_client" is not supported until the calls that Lyren inlined are restored',
];
writeFileSync(at("guard.txt"), `${guard.join("\n")}\n`);
