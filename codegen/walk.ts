import type { Declaration, Expression, Program, SumType, Type } from "./ir.ts";
import type { Meaning } from "./representation.ts";

export const pascalName = (name: string): string =>
  name
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");

export const isEnumeration = (type: SumType): boolean =>
  type.constructors.every((constructor) => constructor.argument === null);

export const children = (expression: Expression): readonly Expression[] => {
  switch (expression.kind) {
    case "application":
    case "successor":
      return [expression.argument];
    case "match":
      return [expression.target, ...expression.branches.map((branch) => branch.body)];
    case "call":
      return expression.arguments;
    case "record":
      return expression.fields;
    case "field":
      return [expression.target];
    case "read":
      return [expression.table, expression.key];
    default:
      return [];
  }
};

export const some = (expression: Expression, test: (node: Expression) => boolean): boolean =>
  test(expression) || children(expression).some((child) => some(child, test));

export const bodyOf = (declaration: Declaration): Expression | null => {
  if (declaration.kind === "function") return declaration.body;
  return declaration.kind === "constant" ? declaration.value : null;
};

export const usedMeanings = (program: Program): ReadonlySet<Meaning> => {
  const used = new Set<Meaning>(program.tables.map((table) => table.key));
  const visit = (type: Type): void => {
    if (type.kind === "number") used.add(type.meaning);
  };
  for (const declaration of program.declarations) {
    if (declaration.kind === "record") {
      for (const field of declaration.fields) visit(field.type);
    } else if (declaration.kind === "function") {
      for (const type of [...declaration.parameters, declaration.result]) visit(type);
    } else if (declaration.kind === "primitive") {
      if (declaration.operation.kind === "identifier_match") {
        used.add(declaration.operation.identifier);
      }
      if (declaration.operation.kind === "time_before") used.add("time");
    }
    const body = bodyOf(declaration);
    if (body !== null && some(body, (node) => node.kind === "time" || node.kind === "successor")) {
      used.add("time");
    }
  }
  return used;
};

export const numberRepeated = (names: readonly string[]): readonly string[] =>
  names.map((name, index) => {
    if (names.filter((other) => other === name).length === 1) return name;
    return `${name}${names.slice(0, index + 1).filter((other) => other === name).length}`;
  });
