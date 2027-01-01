import type { Expression, Program, Type } from "./ir.ts";
import type { SpecModule } from "./modules.ts";

const GENERATED = "gen_";
const PROOF = "same_";

export const readbackModule = (program: Program, modules: readonly SpecModule[]): string => {
  const moduleOf = new Map(
    modules.flatMap(({ name, names }) => names.map((declared) => [declared, name] as const)),
  );
  const sumOf = new Map<string, string>();
  const primitives = new Set<string>();
  for (const declaration of program.declarations) {
    if (declaration.kind === "primitive") primitives.add(declaration.name);
    if (declaration.kind !== "type") continue;
    for (const { name } of declaration.constructors) sumOf.set(name, declaration.name);
  }

  const imported = new Map<string, Set<string>>();
  const use = (name: string): string => {
    const module = moduleOf.get(sumOf.get(name) ?? name);
    if (module === undefined) throw new Error(`no module of the specification declares "${name}"`);
    imported.set(module, (imported.get(module) ?? new Set()).add(name));
    return name;
  };

  const typeSource = (type: Type): string => {
    switch (type.kind) {
      case "sum":
      case "record":
        return use(type.name);
      case "number":
        return "nat";
      case "table": {
        const table = program.tables.find(
          (candidate) => candidate.record === type.record && candidate.field === type.field,
        );
        if (table === undefined) {
          throw new Error(`table "${type.record}.${type.field}" does not exist`);
        }
        return `nat -> ${typeSource(table.value)}`;
      }
    }
  };

  const constructorArgument = (name: string): Type => {
    for (const declaration of program.declarations) {
      if (declaration.kind !== "type") continue;
      const found = declaration.constructors.find((constructor) => constructor.name === name);
      if (found?.argument) return found.argument;
    }
    throw new Error(`constructor "${name}" has no argument`);
  };

  const recordFields = (name: string): readonly string[] => {
    const record = program.declarations.find(
      (declaration) => declaration.kind === "record" && declaration.name === name,
    );
    if (record?.kind !== "record") throw new Error(`record "${name}" does not exist`);
    return record.fields.map((field) => field.name);
  };

  const term = (expression: Expression, indent: string): string => {
    const inner = (child: Expression): string => term(child, `${indent}  `);
    switch (expression.kind) {
      case "argument":
        return `x${expression.index + 1}`;
      case "binding":
        return `b${expression.binding}`;
      case "constructor":
        return use(expression.name);
      case "application":
        return `(${use(expression.constructorName)} ${inner(expression.argument)})`;
      case "match": {
        const motive = `(| (y : ${use(expression.matched)}) -> ${typeSource(expression.result)})`;
        const methods = expression.branches.map((branch) => {
          if (branch.binding === null) return inner(branch.body);
          const argument = typeSource(constructorArgument(branch.constructorName));
          return `(| (b${branch.binding} : ${argument}) -> ${inner(branch.body)})`;
        });
        const parts = [motive, ...methods, inner(expression.target)];
        return `(elim\n${parts.map((part) => `${indent}  ${part}`).join("\n")})`;
      }
      case "call": {
        const callee = primitives.has(expression.callee)
          ? use(expression.callee)
          : `${GENERATED}${expression.callee}`;
        return `(${[callee, ...expression.arguments.map(inner)].join(" ")})`;
      }
      case "record": {
        const names = recordFields(expression.name);
        const fields = expression.fields.map((field, index) => `${names[index]} := ${inner(field)}`);
        return `(${fields.join(", ")})`;
      }
      case "field":
        return `${inner(expression.target)}.${expression.field}`;
      case "read":
        return `(${inner(expression.table)} ${inner(expression.key)})`;
      case "empty": {
        const table = program.tables.find(
          (candidate) =>
            candidate.record === expression.record && candidate.field === expression.field,
        );
        if (table === undefined) throw new Error("the empty table does not exist");
        return `(| (k : nat) -> ${use(table.empty)})`;
      }
      case "time":
        return `${expression.value}`;
      case "successor":
        return `(${inner(expression.argument)} + 1)`;
    }
  };

  const blocks = program.declarations.flatMap((declaration) => {
    if (declaration.kind !== "function" && declaration.kind !== "constant") return [];
    const { name } = declaration;
    const generated = `${GENERATED}${name}`;
    const proof = `${PROOF}${name}`;
    for (const added of [generated, proof]) {
      if (moduleOf.has(added)) throw new Error(`name "${added}" is used by the generator`);
    }
    use(name);
    if (declaration.kind === "constant") {
      return [
        `let {pub} ${generated} : ${typeSource(declaration.type)} :=\n` +
          `  ${term(declaration.value, "  ")}`,
        `let {pub} ${proof} : ${name} = ${generated} := opaque refl`,
      ];
    }
    const types = declaration.parameters.map(typeSource);
    const variables = types.map((_, index) => `x${index + 1}`).join(" ");
    const binders = types.map((type, index) => `(x${index + 1} : ${type})`).join(" ");
    return [
      `let {pub} ${generated} : ${[...types, typeSource(declaration.result)].join(" -> ")} :=\n` +
        `  | ${variables} ->\n    ${term(declaration.body, "    ")}`,
      `let {pub} ${proof} :\n  forall ${binders} -> ${name} ${variables} = ${generated} ${variables} :=\n` +
        `  opaque | ${variables} -> refl`,
    ];
  });

  const imports = [...imported].map(
    ([module, names]) => `let env.${module}.(\n  ${[...names].sort().join(", ")},\n)`,
  );
  const header = [
    "let env.core.num.(nat)",
    "let env.core.proof.(elim, refl)",
    "let env.core.universe.(type)",
    ...imports,
  ].join("\n");
  return `${[header, ...blocks].join("\n\n")}\n`;
};
