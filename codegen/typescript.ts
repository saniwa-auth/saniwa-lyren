import type { Expression, FunctionDefinition, Program } from "./ir.ts";

const UNEXPECTED = "unexpected";

const RESERVED: ReadonlySet<string> = new Set([
  "arguments",
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "debugger",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "eval",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "implements",
  "import",
  "in",
  "instanceof",
  "interface",
  "let",
  "new",
  "null",
  "package",
  "private",
  "protected",
  "public",
  "return",
  "static",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "undefined",
  "var",
  "void",
  "while",
  "with",
  "yield",
]);

const typeName = (name: string): string =>
  name
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");

export const valueName = (name: string): string => {
  const pascal = typeName(name);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
};

const parameterNames = (types: readonly string[]): readonly string[] =>
  types.map((type, index) => {
    if (types.filter((other) => other === type).length === 1) return valueName(type);
    const position = types.slice(0, index + 1).filter((other) => other === type).length;
    return `${valueName(type)}${position}`;
  });

const checkNames = (scope: string, names: readonly (readonly [string, string])[]): void => {
  const seen = new Map<string, string>();
  for (const [original, converted] of names) {
    if (RESERVED.has(converted) || converted === UNEXPECTED) {
      throw new Error(`${scope} "${original}" becomes "${converted}", which is reserved`);
    }
    const previous = seen.get(converted);
    if (previous !== undefined) {
      throw new Error(`${scope}s "${previous}" and "${original}" both become "${converted}"`);
    }
    seen.set(converted, original);
  }
};

const statements = (
  expression: Expression,
  names: readonly string[],
  indent: string,
): readonly string[] => {
  const nameAt = (index: number): string => {
    const name = names[index];
    if (name === undefined) throw new Error(`argument ${index} does not exist`);
    return name;
  };
  switch (expression.kind) {
    case "argument":
      return [`${indent}return ${nameAt(expression.index)};`];
    case "constructor":
      return [`${indent}return ${JSON.stringify(expression.name)};`];
    case "match": {
      const target = nameAt(expression.argument);
      return [
        `${indent}switch (${target}) {`,
        ...expression.branches.flatMap((branch) => [
          `${indent}  case ${JSON.stringify(branch.constructorName)}:`,
          ...statements(branch.body, names, `${indent}    `),
        ]),
        `${indent}  default:`,
        `${indent}    return ${UNEXPECTED}(${target});`,
        `${indent}}`,
      ];
    }
  }
};

const functionSource = (definition: FunctionDefinition): string => {
  const names = parameterNames(definition.parameters);
  checkNames(
    `parameter of "${definition.name}" with type`,
    definition.parameters.map((type, index) => [type, names[index] ?? ""]),
  );
  return [
    `export const ${valueName(definition.name)} = (`,
    ...definition.parameters.map((type, index) => `  ${names[index]}: ${typeName(type)},`),
    `): ${typeName(definition.result)} => {`,
    ...statements(definition.body, names, "  "),
    "};",
  ].join("\n");
};

const unexpectedSource = [
  `const ${UNEXPECTED} = (value: never): never => {`,
  "  throw new TypeError(`unexpected value: ${String(value)}`);",
  "};",
].join("\n");

export const emitTypeScript = (program: Program, source: string): string => {
  const enumerations = program.filter((declaration) => declaration.kind === "enumeration");
  const functions = program.filter((declaration) => declaration.kind === "function");
  checkNames(
    "type",
    enumerations.map(({ name }) => [name, typeName(name)]),
  );
  checkNames(
    "function",
    functions.map(({ name }) => [name, valueName(name)]),
  );

  const needsUnexpected = functions.some(({ body }) => body.kind === "match");
  const firstFunction = functions[0];
  const blocks = program.flatMap((declaration) => {
    if (declaration.kind === "enumeration") {
      const union = declaration.constructors.map((name) => JSON.stringify(name)).join(" | ");
      return [`export type ${typeName(declaration.name)} = ${union};`];
    }
    const block = functionSource(declaration);
    return needsUnexpected && declaration === firstFunction ? [unexpectedSource, block] : [block];
  });

  const header = `// Generated from ${source} by codegen/main.ts. Do not edit.`;
  return `${[header, ...blocks].join("\n\n")}\n`;
};
