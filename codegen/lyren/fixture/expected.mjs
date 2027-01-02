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

const at = (name) => new URL(`expected/${name}`, import.meta.url);
const { program, modules } = JSON.parse(readFileSync(at("program.json"), "utf8"));
const specified = modules.map((module) => ({ ...module, imports: new Map() }));

// The intermediate format of program_text.lyr, so that the Lyren emitters run before the Lyren lowering does.
const programText = ({ declarations, tables }) => {
  const lines = ["saniwa-program 1"];
  const put = (...tokens) => lines.push(...tokens.map(String));
  const list = (items, each) => {
    put(items.length);
    items.forEach(each);
  };
  const type = (held) => {
    if (held.kind === "number") return put("number", held.meaning);
    if (held.kind === "table") return put("table", held.record, held.field);
    return put(held.kind, held.name);
  };
  const optional = (value, each) => {
    if (value === null) return put("none");
    put("some");
    return each(value);
  };
  const sumOf = new Map(
    declarations
      .filter(({ kind }) => kind === "type")
      .flatMap(({ name, constructors }) => constructors.map((made) => [made.name, name])),
  );
  const expression = (node) => {
    switch (node.kind) {
      case "argument":
        return put("argument", node.index);
      case "binding":
        return put("bound", node.binding);
      case "constructor":
        return put("constructed", sumOf.get(node.name), node.name);
      case "application":
        put("applied", sumOf.get(node.constructorName), node.constructorName);
        return expression(node.argument);
      case "match":
        put("matched");
        expression(node.target);
        put(node.matched);
        type(node.result);
        return list(node.branches, (branch) => {
          put(branch.constructorName);
          optional(branch.binding, put);
          expression(branch.body);
        });
      case "call":
        put("called", node.callee);
        list(node.arguments, expression);
        return type(node.result);
      case "record":
        put("record", node.name);
        return list(node.fields, expression);
      case "field":
        put("field");
        expression(node.target);
        return put(node.record, node.field);
      case "read":
        put("read", node.record, node.field);
        expression(node.table);
        return expression(node.key);
      case "empty":
        return put("empty", node.record, node.field);
      case "time":
        return put("time", node.value);
      case "successor":
        put("successor");
        return expression(node.argument);
      default:
        throw new Error(`unknown expression ${node.kind}`);
    }
  };
  const operation = (held) => {
    if (held.kind === "identifier_match") {
      return put(held.kind, held.identifier, held.same, held.different);
    }
    if (held.kind === "time_before") return put(held.kind, held.before, held.otherwise);
    return put(held.kind);
  };
  const declaration = (held) => {
    put(held.kind, held.name);
    switch (held.kind) {
      case "type":
        return list(held.constructors, ({ name, argument }) => {
          put(name);
          optional(argument, type);
        });
      case "record":
        return list(held.fields, (field) => {
          put(field.name);
          type(field.type);
        });
      case "primitive":
        operation(held.operation);
        return optional(held.result, type);
      case "function":
        list(held.parameters, type);
        type(held.result);
        return expression(held.body);
      case "constant":
        type(held.type);
        return expression(held.value);
      default:
        throw new Error(`unknown declaration ${held.kind}`);
    }
  };
  list(declarations, declaration);
  list(tables, (table) => {
    put(table.record, table.field, table.key);
    type(table.value);
    put(table.empty);
  });
  put("end");
  return `${lines.join("\n")}\n`;
};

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
