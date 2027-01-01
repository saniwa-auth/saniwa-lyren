import type { Constant, Expression, FunctionDefinition, Program, SumType } from "./ir.ts";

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

type Types = ReadonlyMap<string, SumType>;

type Environment = {
  readonly types: Types;
  readonly parameters: readonly string[];
  readonly bindings: ReadonlyMap<number, string>;
  readonly fresh: (base: string) => string;
};

const typeName = (name: string): string =>
  name
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");

export const valueName = (name: string): string => {
  const pascal = typeName(name);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
};

export const isEnumeration = (type: SumType): boolean =>
  type.constructors.every((constructor) => constructor.argument === null);

const typeAt = (types: Types, name: string): SumType => {
  const type = types.get(name);
  if (type === undefined) throw new Error(`type "${name}" does not exist`);
  return type;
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

const children = (expression: Expression): readonly Expression[] => {
  switch (expression.kind) {
    case "application":
      return [expression.argument];
    case "match":
      return [expression.target, ...expression.branches.map((branch) => branch.body)];
    default:
      return [];
  }
};

const some = (expression: Expression, test: (node: Expression) => boolean): boolean =>
  test(expression) || children(expression).some((child) => some(child, test));

const isComputed = (expression: Expression): boolean =>
  expression.kind === "match" &&
  expression.target.kind !== "argument" &&
  expression.target.kind !== "binding";

const matchesTwice = (expression: Expression, matched: ReadonlySet<string>): boolean => {
  if (expression.kind !== "match") {
    return children(expression).some((child) => matchesTwice(child, matched));
  }
  const { target } = expression;
  const reference =
    target.kind === "argument"
      ? `argument ${target.index}`
      : target.kind === "binding"
        ? `binding ${target.binding}`
        : undefined;
  if (reference !== undefined && matched.has(reference)) return true;
  const inside = reference === undefined ? matched : new Set([...matched, reference]);
  return (
    matchesTwice(target, matched) ||
    expression.branches.some((branch) => matchesTwice(branch.body, inside))
  );
};

const allocator = (taken: readonly string[]): ((base: string) => string) => {
  const used = new Set([...RESERVED, UNEXPECTED, ...taken]);
  return (base) => {
    let name = base;
    for (let suffix = 2; used.has(name); suffix += 1) name = `${base}${suffix}`;
    used.add(name);
    return name;
  };
};

const valueSource = (
  expression: Expression,
  type: string,
  environment: Environment,
  indent: string,
): string => {
  switch (expression.kind) {
    case "argument": {
      const name = environment.parameters[expression.index];
      if (name === undefined) throw new Error(`argument ${expression.index} does not exist`);
      return name;
    }
    case "binding": {
      const name = environment.bindings.get(expression.binding);
      if (name === undefined) throw new Error(`binding ${expression.binding} is not in scope`);
      return name;
    }
    case "constructor": {
      const literal = JSON.stringify(expression.name);
      return isEnumeration(typeAt(environment.types, type)) ? literal : `{ kind: ${literal} }`;
    }
    case "application": {
      const constructor = typeAt(environment.types, type).constructors.find(
        ({ name }) => name === expression.constructorName,
      );
      const argument = constructor?.argument;
      if (argument === undefined || argument === null) {
        throw new Error(`"${expression.constructorName}" is not a constructor with an argument`);
      }
      const value = valueSource(expression.argument, argument, environment, indent);
      return `{ kind: ${JSON.stringify(expression.constructorName)}, value: ${value} }`;
    }
    case "match":
      return immediate(expression, type, environment, indent);
  }
};

const immediate = (
  expression: Expression,
  type: string,
  environment: Environment,
  indent: string,
): string =>
  [
    `((): ${typeName(type)} => {`,
    ...statements(expression, type, environment, `${indent}  `),
    `${indent}})()`,
  ].join("\n");

const statements = (
  expression: Expression,
  type: string,
  environment: Environment,
  indent: string,
): readonly string[] => {
  if (expression.kind !== "match") {
    return [`${indent}return ${valueSource(expression, type, environment, indent)};`];
  }

  const matched = typeAt(environment.types, expression.matched);
  const { target } = expression;
  const prelude: string[] = [];
  let subject: string;
  if (!isComputed(expression)) {
    subject = valueSource(target, matched.name, environment, indent);
  } else {
    subject = environment.fresh(valueName(matched.name));
    const value = immediate(target, matched.name, environment, indent);
    prelude.push(`${indent}const ${subject} = ${value};`);
  }

  const tagged = !isEnumeration(matched);
  const cases = expression.branches.flatMap((branch) => {
    const label = `${indent}  case ${JSON.stringify(branch.constructorName)}:`;
    const { binding } = branch;
    const used =
      binding !== null &&
      some(branch.body, (node) => node.kind === "binding" && node.binding === binding);
    const declarations: string[] = [];
    let { bindings } = environment;
    if (used) {
      const argument = matched.constructors.find(
        ({ name }) => name === branch.constructorName,
      )?.argument;
      if (argument === undefined || argument === null) {
        throw new Error(`"${branch.constructorName}" has no argument to bind`);
      }
      const name = environment.fresh(valueName(argument));
      declarations.push(`${indent}    const ${name} = ${subject}.value;`);
      bindings = new Map(bindings).set(binding, name);
    }
    const body = statements(branch.body, type, { ...environment, bindings }, `${indent}    `);
    if (declarations.length === 0 && !isComputed(branch.body)) return [label, ...body];
    return [`${label} {`, ...declarations, ...body, `${indent}  }`];
  });

  const rest = tagged && matched.constructors.length === 1 ? `${subject}.kind` : subject;
  return [
    ...prelude,
    `${indent}switch (${tagged ? `${subject}.kind` : subject}) {`,
    ...cases,
    `${indent}  default:`,
    `${indent}    return ${UNEXPECTED}(${rest});`,
    `${indent}}`,
  ];
};

const typeSource = (type: SumType): string => {
  const name = typeName(type.name);
  if (isEnumeration(type)) {
    const union = type.constructors.map((constructor) => JSON.stringify(constructor.name));
    return `export type ${name} = ${union.join(" | ")};`;
  }
  const variants = type.constructors.map((constructor) => {
    const kind = `readonly kind: ${JSON.stringify(constructor.name)}`;
    return constructor.argument === null
      ? `{ ${kind} }`
      : `{ ${kind}; readonly value: ${typeName(constructor.argument)} }`;
  });
  return variants.length === 1
    ? `export type ${name} = ${variants.join("")};`
    : `export type ${name} =\n${variants.map((variant) => `  | ${variant}`).join("\n")};`;
};

const functionSource = (definition: FunctionDefinition, types: Types): string => {
  const parameters = parameterNames(definition.parameters);
  checkNames(
    `parameter of "${definition.name}" with type`,
    definition.parameters.map((type, index) => [type, parameters[index] ?? ""]),
  );
  for (const [index, name] of parameters.entries()) {
    if (!some(definition.body, (node) => node.kind === "argument" && node.index === index)) {
      throw new Error(`function "${definition.name}" has an unused parameter "${name}"`);
    }
  }
  if (matchesTwice(definition.body, new Set())) {
    throw new Error(`function "${definition.name}" has the same value matched twice`);
  }
  const environment = { types, parameters, bindings: new Map(), fresh: allocator(parameters) };
  return [
    `export const ${valueName(definition.name)} = (`,
    ...definition.parameters.map((type, index) => `  ${parameters[index]}: ${typeName(type)},`),
    `): ${typeName(definition.result)} => {`,
    ...statements(definition.body, definition.result, environment, "  "),
    "};",
  ].join("\n");
};

const constantSource = (constant: Constant, types: Types): string => {
  if (matchesTwice(constant.value, new Set())) {
    throw new Error(`constant "${constant.name}" has the same value matched twice`);
  }
  const environment = { types, parameters: [], bindings: new Map(), fresh: allocator([]) };
  const value = valueSource(constant.value, constant.type, environment, "");
  return `export const ${valueName(constant.name)}: ${typeName(constant.type)} = ${value};`;
};

const unexpectedSource = [
  `const ${UNEXPECTED} = (value: never): never => {`,
  "  throw new TypeError(`unexpected value: ${JSON.stringify(value)}`);",
  "};",
].join("\n");

export const emitTypeScript = (program: Program, source: string): string => {
  const sumTypes = program.filter((declaration) => declaration.kind === "type");
  const types: Types = new Map(sumTypes.map((type) => [type.name, type]));
  checkNames(
    "type",
    sumTypes.map(({ name }) => [name, typeName(name)]),
  );
  checkNames(
    "value",
    program
      .filter((declaration) => declaration.kind !== "type")
      .map(({ name }) => [name, valueName(name)]),
  );

  let needsHelper = true;
  const blocks = program.flatMap((declaration) => {
    if (declaration.kind === "type") return [typeSource(declaration)];
    const body = declaration.kind === "function" ? declaration.body : declaration.value;
    const block =
      declaration.kind === "function"
        ? functionSource(declaration, types)
        : constantSource(declaration, types);
    if (!needsHelper || !some(body, (node) => node.kind === "match")) return [block];
    needsHelper = false;
    return [unexpectedSource, block];
  });

  const header = `// Generated from ${source} by codegen/main.ts. Do not edit.`;
  return `${[header, ...blocks].join("\n\n")}\n`;
};
