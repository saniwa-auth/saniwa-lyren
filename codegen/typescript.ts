import type {
  Constant,
  Declaration,
  Expression,
  FunctionDefinition,
  Primitive,
  Program,
  RecordType,
  SumType,
  Table,
  Type,
} from "./ir.ts";
import type { Meaning } from "./representation.ts";

const UNEXPECTED = "unexpected";
const REQUIRE_TIME = "requireTime";
const NEXT_TIME = "nextTime";
const WIDTH = 100;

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

const MEANINGS: readonly {
  readonly meaning: Meaning;
  readonly type: string;
  readonly create: string;
  readonly variable: string;
}[] = [
  {
    meaning: "authorization_code",
    type: "AuthorizationCode",
    create: "authorizationCode",
    variable: "code",
  },
  { meaning: "client_id", type: "ClientId", create: "clientId", variable: "client" },
  { meaning: "token_id", type: "TokenId", create: "tokenId", variable: "token" },
  { meaning: "time", type: "Time", create: "time", variable: "currentTime" },
];

const meaningOf = (meaning: Meaning) => {
  const found = MEANINGS.find((candidate) => candidate.meaning === meaning);
  if (found === undefined) throw new Error(`unknown meaning "${meaning}"`);
  return found;
};

const pascalName = (name: string): string =>
  name
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("");

export const valueName = (name: string): string => {
  const pascal = pascalName(name);
  return pascal.charAt(0).toLowerCase() + pascal.slice(1);
};

export const readName = (table: { readonly record: string; readonly field: string }): string =>
  `${valueName(table.record)}${pascalName(table.field)}At`;

export const isEnumeration = (type: SumType): boolean =>
  type.constructors.every((constructor) => constructor.argument === null);

type Model = {
  readonly sums: ReadonlyMap<string, SumType>;
  readonly records: ReadonlyMap<string, RecordType>;
  readonly tables: readonly Table[];
  readonly constructors: ReadonlyMap<string, string>;
};

type Prelude = { readonly lines: string[]; readonly indent: string };

type Environment = {
  readonly model: Model;
  readonly parameters: readonly string[];
  readonly bindings: ReadonlyMap<number, string>;
  readonly fresh: (base: string) => string;
};

const sumOf = (model: Model, name: string): SumType => {
  const type = model.sums.get(name);
  if (type === undefined) throw new Error(`type "${name}" does not exist`);
  return type;
};

const recordOf = (model: Model, name: string): RecordType => {
  const type = model.records.get(name);
  if (type === undefined) throw new Error(`record "${name}" does not exist`);
  return type;
};

const tableOf = (model: Model, record: string, field: string): Table => {
  const table = model.tables.find(
    (candidate) => candidate.record === record && candidate.field === field,
  );
  if (table === undefined) throw new Error(`table "${record}.${field}" does not exist`);
  return table;
};

const typeSourceOf = (model: Model, type: Type): string => {
  switch (type.kind) {
    case "sum":
    case "record":
      return pascalName(type.name);
    case "number":
      return meaningOf(type.meaning).type;
    case "table": {
      const { key, value } = tableOf(model, type.record, type.field);
      return `ReadonlyMap<${meaningOf(key).type}, ${typeSourceOf(model, value)}>`;
    }
  }
};

const variableOf = (type: Type): string => {
  switch (type.kind) {
    case "sum":
    case "record":
      return valueName(type.name);
    case "number":
      return meaningOf(type.meaning).variable;
    case "table":
      return valueName(type.field);
  }
};

const parameterNames = (types: readonly Type[]): readonly string[] => {
  const names = types.map(variableOf);
  return names.map((name, index) => {
    if (names.filter((other) => other === name).length === 1) return name;
    return `${name}${names.slice(0, index + 1).filter((other) => other === name).length}`;
  });
};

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

const some = (expression: Expression, test: (node: Expression) => boolean): boolean =>
  test(expression) || children(expression).some((child) => some(child, test));

const referenceOf = (expression: Expression): string | undefined => {
  switch (expression.kind) {
    case "argument":
      return `argument ${expression.index}`;
    case "binding":
      return `binding ${expression.binding}`;
    case "field": {
      const target = referenceOf(expression.target);
      return target === undefined ? undefined : `${target}.${expression.field}`;
    }
    default:
      return undefined;
  }
};

const matchesTwice = (expression: Expression, matched: ReadonlySet<string>): boolean => {
  if (expression.kind !== "match") {
    return children(expression).some((child) => matchesTwice(child, matched));
  }
  const reference = referenceOf(expression.target);
  if (reference !== undefined && matched.has(reference)) return true;
  const inside = reference === undefined ? matched : new Set([...matched, reference]);
  return (
    matchesTwice(expression.target, matched) ||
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

const resultOf = (model: Model, expression: Expression): string => {
  if (expression.kind !== "match") throw new Error(`"${expression.kind}" is not a match`);
  return typeSourceOf(model, expression.result);
};

const layout = (
  open: string,
  items: readonly string[],
  close: string,
  padding: string,
  indent: string,
): string => {
  const single = `${open}${padding}${items.join(", ")}${padding}${close}`;
  if (!single.includes("\n") && indent.length + single.length <= WIDTH) return single;
  return [open, ...items.map((item) => `${indent}  ${item},`), `${indent}${close}`].join("\n");
};

const valueSource = (
  expression: Expression,
  environment: Environment,
  indent: string,
  prelude: Prelude | null,
): string => {
  const { model } = environment;
  const inner = (child: Expression): string =>
    valueSource(child, environment, `${indent}  `, prelude);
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
      const sum = sumOf(model, model.constructors.get(expression.name) ?? "");
      return isEnumeration(sum) ? literal : `{ kind: ${literal} }`;
    }
    case "application": {
      const kind = `kind: ${JSON.stringify(expression.constructorName)}`;
      const value = `value: ${inner(expression.argument)}`;
      return layout("{", [kind, value], "}", " ", indent);
    }
    case "record": {
      const { fields } = recordOf(model, expression.name);
      const items = expression.fields.map((field, index) => {
        const property = valueName(fields[index]?.name ?? "");
        const value = inner(field);
        return value === property ? property : `${property}: ${value}`;
      });
      return layout("{", items, "}", " ", indent);
    }
    case "call":
      return layout(
        `${valueName(expression.callee)}(`,
        expression.arguments.map(inner),
        ")",
        "",
        indent,
      );
    case "field": {
      const target = valueSource(expression.target, environment, indent, prelude);
      return `${target}.${valueName(expression.field)}`;
    }
    case "read": {
      const table = tableOf(model, expression.record, expression.field);
      return layout(
        `${readName(table)}(`,
        [inner(expression.table), inner(expression.key)],
        ")",
        "",
        indent,
      );
    }
    case "empty":
      return "new Map()";
    case "time":
      return `${REQUIRE_TIME}(${expression.value})`;
    case "successor":
      return `${NEXT_TIME}(${inner(expression.argument)})`;
    case "match": {
      if (prelude === null) return immediate(expression, environment, indent);
      const name = environment.fresh(variableOf(expression.result));
      const value = immediate(expression, environment, prelude.indent);
      prelude.lines.push(`${prelude.indent}const ${name} = ${value};`);
      return name;
    }
  }
};

const immediate = (expression: Expression, environment: Environment, indent: string): string =>
  [
    `((): ${resultOf(environment.model, expression)} => {`,
    ...statements(expression, environment, `${indent}  `),
    `${indent}})()`,
  ].join("\n");

const statements = (
  expression: Expression,
  environment: Environment,
  indent: string,
): readonly string[] => {
  const { model } = environment;
  const prelude: Prelude = { lines: [], indent };
  if (expression.kind !== "match") {
    const value = valueSource(expression, environment, indent, prelude);
    return [...prelude.lines, `${indent}return ${value};`];
  }

  const matched = sumOf(model, expression.matched);
  const { target } = expression;
  let subject: string;
  if (referenceOf(target) !== undefined) {
    subject = valueSource(target, environment, indent, null);
  } else if (target.kind === "match") {
    subject = valueSource(target, environment, indent, prelude);
  } else {
    const value = valueSource(target, environment, indent, prelude);
    subject = environment.fresh(valueName(matched.name));
    prelude.lines.push(`${indent}const ${subject} = ${value};`);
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
      const name = environment.fresh(variableOf(argument));
      declarations.push(`${indent}    const ${name} = ${subject}.value;`);
      bindings = new Map(bindings).set(binding, name);
    }
    const body = statements(branch.body, { ...environment, bindings }, `${indent}    `);
    const declares = [...declarations, ...body].some((line) =>
      line.startsWith(`${indent}    const `),
    );
    if (!declares) return [label, ...body];
    return [`${label} {`, ...declarations, ...body, `${indent}  }`];
  });

  const rest = tagged && matched.constructors.length === 1 ? `${subject}.kind` : subject;
  return [
    ...prelude.lines,
    `${indent}switch (${tagged ? `${subject}.kind` : subject}) {`,
    ...cases,
    `${indent}  default:`,
    `${indent}    return ${UNEXPECTED}(${rest}, ${JSON.stringify(pascalName(matched.name))});`,
    `${indent}}`,
  ];
};

const sumSource = (model: Model, type: SumType): string => {
  const name = pascalName(type.name);
  if (isEnumeration(type)) {
    const union = type.constructors.map((constructor) => JSON.stringify(constructor.name));
    return `export type ${name} = ${union.join(" | ")};`;
  }
  const variants = type.constructors.map((constructor) => {
    const kind = `readonly kind: ${JSON.stringify(constructor.name)}`;
    return constructor.argument === null
      ? `{ ${kind} }`
      : `{ ${kind}; readonly value: ${typeSourceOf(model, constructor.argument)} }`;
  });
  return variants.length === 1
    ? `export type ${name} = ${variants.join("")};`
    : `export type ${name} =\n${variants.map((variant) => `  | ${variant}`).join("\n")};`;
};

const recordSource = (model: Model, type: RecordType): string => {
  checkNames(
    `field of "${type.name}"`,
    type.fields.map(({ name }) => [name, valueName(name)]),
  );
  return [
    `export type ${pascalName(type.name)} = {`,
    ...type.fields.map(
      (field) => `  readonly ${valueName(field.name)}: ${typeSourceOf(model, field.type)};`,
    ),
    "};",
  ].join("\n");
};

const functionSource = (
  definition: FunctionDefinition,
  model: Model,
  taken: readonly string[],
): string => {
  const parameters = parameterNames(definition.parameters);
  checkNames(
    `parameter of "${definition.name}" with type`,
    definition.parameters.map((type, index) => [variableOf(type), parameters[index] ?? ""]),
  );
  for (const [index, name] of parameters.entries()) {
    if (!some(definition.body, (node) => node.kind === "argument" && node.index === index)) {
      throw new Error(`function "${definition.name}" has an unused parameter "${name}"`);
    }
  }
  if (matchesTwice(definition.body, new Set())) {
    throw new Error(`function "${definition.name}" has the same value matched twice`);
  }
  const fresh = allocator(taken);
  const environment = { model, parameters: parameters.map(fresh), bindings: new Map(), fresh };
  return [
    `export const ${valueName(definition.name)} = (`,
    ...definition.parameters.map(
      (type, index) => `  ${environment.parameters[index]}: ${typeSourceOf(model, type)},`,
    ),
    `): ${typeSourceOf(model, definition.result)} => {`,
    ...statements(definition.body, environment, "  "),
    "};",
  ].join("\n");
};

const constantSource = (
  constant: Constant,
  model: Model,
  taken: readonly string[],
): string => {
  if (matchesTwice(constant.value, new Set())) {
    throw new Error(`constant "${constant.name}" has the same value matched twice`);
  }
  const environment = { model, parameters: [], bindings: new Map(), fresh: allocator(taken) };
  const value = valueSource(constant.value, environment, "", null);
  const type = typeSourceOf(model, constant.type);
  return `export const ${valueName(constant.name)}: ${type} = ${value};`;
};

const primitiveSource = (primitive: Primitive, model: Model): string => {
  const name = valueName(primitive.name);
  const { operation } = primitive;
  const result = primitive.result === null ? "" : typeSourceOf(model, primitive.result);
  switch (operation.kind) {
    case "identifier_match": {
      const { type, variable } = meaningOf(operation.identifier);
      return [
        `export const ${name} = (${variable}1: ${type}, ${variable}2: ${type}): ${result} =>`,
        `  ${variable}1 === ${variable}2 ? ${JSON.stringify(operation.same)} : ` +
          `${JSON.stringify(operation.different)};`,
      ].join("\n");
    }
    case "time_before":
      return [
        `export const ${name} = (currentTime: Time, limit: Time): ${result} =>`,
        `  currentTime < limit ? ${JSON.stringify(operation.before)} : ` +
          `${JSON.stringify(operation.otherwise)};`,
      ].join("\n");
    case "table_update":
      return [
        `export const ${name} = <Key, Value>(`,
        "  table: ReadonlyMap<Key, Value>,",
        "  key: NoInfer<Key>,",
        "  value: NoInfer<Value>,",
        "): ReadonlyMap<Key, Value> => {",
        "  try {",
        "    return new Map(table).set(key, value);",
        "  } catch {",
        '    throw new TypeError("unexpected table");',
        "  }",
        "};",
      ].join("\n");
  }
};

const readSource = (model: Model, table: Table): string => {
  const sum = table.value.kind === "sum" ? sumOf(model, table.value.name) : undefined;
  if (sum === undefined) throw new Error(`table "${readName(table)}" does not hold a sum type`);
  const literal = JSON.stringify(table.empty);
  const empty = isEnumeration(sum) ? literal : `{ kind: ${literal} }`;
  const value = typeSourceOf(model, table.value);
  return [
    `export const ${readName(table)} = (`,
    `  table: ReadonlyMap<${meaningOf(table.key).type}, ${value}>,`,
    `  key: ${meaningOf(table.key).type},`,
    `): ${value} => table.get(key) ?? ${empty};`,
  ].join("\n");
};

const brandSource = (meanings: typeof MEANINGS): readonly string[] => {
  if (meanings.length === 0) return [];
  const blocks = meanings.map(({ meaning, type }) => {
    const base = meaning === "time" ? "number" : "string";
    return `export type ${type} = ${base} & { readonly [brand]: ${JSON.stringify(type)} };`;
  });
  const creations = meanings.flatMap(({ meaning, type, create }) => {
    const base = meaning === "time" ? "number" : "string";
    const test = meaning === "time" ? "Number.isSafeInteger(value) && value >= 0" : 'value !== ""';
    return [
      `const is${type} = (value: ${base}): value is ${type} =>\n  ${test};`,
      [
        `export const ${create} = (value: ${base}): Parsed<${type}> =>`,
        `  is${type}(value) ? { kind: "ok", value } : { kind: "rejected" };`,
      ].join("\n"),
    ];
  });
  return [
    "declare const brand: unique symbol;",
    ...blocks,
    [
      "export type Parsed<Value> =",
      '  | { readonly kind: "ok"; readonly value: Value }',
      '  | { readonly kind: "rejected" };',
    ].join("\n"),
    ...creations,
  ];
};

const requireTimeSource = [
  `const ${REQUIRE_TIME} = (value: number): Time => {`,
  '  if (!isTime(value)) throw new RangeError("not a time");',
  "  return value;",
  "};",
].join("\n");

const nextTimeSource = `const ${NEXT_TIME} = (previous: Time): Time => ${REQUIRE_TIME}(previous + 1);`;

const unexpectedSource = [
  `const ${UNEXPECTED} = (_value: never, type: string): never => {`,
  "  throw new TypeError(`unexpected ${type}`);",
  "};",
].join("\n");

const bodyOf = (declaration: Declaration): Expression | null => {
  if (declaration.kind === "function") return declaration.body;
  return declaration.kind === "constant" ? declaration.value : null;
};

const modelOf = (program: Program): Model => {
  const sums = program.declarations.filter((declaration) => declaration.kind === "type");
  const records = program.declarations.filter((declaration) => declaration.kind === "record");
  return {
    sums: new Map(sums.map((type) => [type.name, type])),
    records: new Map(records.map((type) => [type.name, type])),
    tables: program.tables,
    constructors: new Map(
      sums.flatMap((type) => type.constructors.map(({ name }) => [name, type.name] as const)),
    ),
  };
};

const meaningsOf = (program: Program): typeof MEANINGS => {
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
  return MEANINGS.filter(({ meaning }) => used.has(meaning));
};

export const emitTypeScript = (program: Program, source: string): string => {
  const model = modelOf(program);
  const meanings = meaningsOf(program);
  const uses = (kind: Expression["kind"]): boolean =>
    program.declarations.some((declaration) => {
      const body = bodyOf(declaration);
      return body !== null && some(body, (node) => node.kind === kind);
    });

  const types = program.declarations.filter(
    (declaration) => declaration.kind === "type" || declaration.kind === "record",
  );
  const values = program.declarations.filter(
    (declaration) => declaration.kind !== "type" && declaration.kind !== "record",
  );
  checkNames("type", [
    ...types.map(({ name }) => [name, pascalName(name)] as const),
    ...meanings.map(({ type }) => [type, type] as const),
    ...(meanings.length > 0 ? [["Parsed", "Parsed"] as const] : []),
  ]);
  const successor = uses("successor");
  const requiresTime = successor || uses("time");
  const valueNames = [
    ...values.map(({ name }) => [name, valueName(name)] as const),
    ...meanings.flatMap(({ type, create }) => [
      [create, create] as const,
      [`is${type}`, `is${type}`] as const,
    ]),
    ...program.tables.map((table) => [`${table.record}.${table.field}`, readName(table)] as const),
    ...(requiresTime ? [[REQUIRE_TIME, REQUIRE_TIME] as const] : []),
    ...(successor ? [[NEXT_TIME, NEXT_TIME] as const] : []),
  ];
  checkNames("value", valueNames);
  const taken = valueNames.map(([, name]) => name);

  const blocks = [
    ...brandSource(meanings),
    ...types.map((declaration) =>
      declaration.kind === "type"
        ? sumSource(model, declaration)
        : recordSource(model, declaration),
    ),
    ...(uses("match") ? [unexpectedSource] : []),
    ...(requiresTime ? [requireTimeSource] : []),
    ...(successor ? [nextTimeSource] : []),
    ...program.tables.map((table) => readSource(model, table)),
    ...values.map((declaration) => {
      if (declaration.kind === "primitive") return primitiveSource(declaration, model);
      return declaration.kind === "function"
        ? functionSource(declaration, model, taken)
        : constantSource(declaration, model, taken);
    }),
  ];

  const header = `// Generated from ${source} by codegen/main.ts. Do not edit.`;
  return `${[header, ...blocks].join("\n\n")}\n`;
};
