import type {
  Constant,
  Expression,
  FunctionDefinition,
  Primitive,
  Program,
  RecordType,
  SumType,
  Table,
  Type,
} from "./ir.ts";
import {
  allocator,
  checkNames,
  EMPTY_IDENTIFIER,
  fits,
  isCopy,
  layout,
  meaningOf,
  modelOf,
  NEXT_TIME,
  parameterNames,
  readName,
  recordOf,
  STEP,
  sumOf,
  surveyOf,
  tableOf,
  TIME_OVERFLOW,
  typeName,
  typeOf,
  variableOf,
  type Environment,
  type Model,
  type Prelude,
} from "./model.ts";
import { isEnumeration, pascalName, some } from "./walk.ts";

export const NAMESPACE = "saniwa_lyren_exchange";
const TABLE = "Map";
const GENERICS: readonly string[] = ["Key", "Value"];

const KEYWORDS: readonly string[] = [
  "Self",
  "String",
  "Substring",
  "_",
  "all",
  "as",
  "assert",
  "break",
  "buf",
  "bundle",
  "catch",
  "const",
  "continue",
  "copy",
  "default",
  "defer",
  "dyn",
  "else",
  "ensures",
  "enum",
  "errdefer",
  "extern",
  "fail",
  "fails",
  "false",
  "fn",
  "for",
  "fork",
  "from",
  "if",
  "impl",
  "in",
  "is",
  "layer",
  "let",
  "linear",
  "loop",
  "match",
  "move",
  "mut",
  "namespace",
  "needs",
  "priv",
  "prop",
  "provide",
  "pub",
  "quote",
  "race",
  "race_ok",
  "recur",
  "region",
  "requires",
  "return",
  "scope",
  "self",
  "service",
  "shareable",
  "simd",
  "struct",
  "test",
  "trait",
  "true",
  "try",
  "type",
  "view",
  "where",
  "while",
  "with_timeout",
];

const BUILTINS: readonly string[] = [
  "bool",
  "dbg",
  "f16",
  "f32",
  "f64",
  "i16",
  "i32",
  "i64",
  "i8",
  "main",
  "std",
  "str",
  "u16",
  "u32",
  "u64",
  "u8",
];

const PRELUDE: readonly string[] = [
  "Atomic",
  "Box",
  "Clone",
  "Copy",
  "Default",
  "Discard",
  "Eq",
  "Gen",
  "Hash",
  "Malformed",
  "Map",
  "Mutex",
  "NotFound",
  "Option",
  "Ord",
  "Ordering",
  "Portable",
  "Result",
  "Set",
  "Shareable",
  "Shared",
  "Show",
  "Storable",
  "Vec",
];

const RESERVED: ReadonlySet<string> = new Set([...KEYWORDS, ...BUILTINS, ...PRELUDE]);

export const variantName = (type: string, constructor: string): string =>
  `${typeName(type)}.${pascalName(constructor)}`;

type Operand = {
  readonly text: string;
  readonly holding: "owned" | "place";
  readonly copy: boolean;
};

const typeSourceOf = (model: Model, type: Type): string => {
  switch (type.kind) {
    case "sum":
    case "record":
      return typeName(type.name);
    case "number":
      return meaningOf(type.meaning).type;
    case "table": {
      const { key, value } = tableOf(model, type.record, type.field);
      return `${TABLE}<${meaningOf(key).type}, ${typeSourceOf(model, value)}>`;
    }
  }
};

const owned = ({ text, holding, copy }: Operand): string =>
  holding === "owned" || copy ? text : `${text}.clone()`;

const callSource = (
  name: string,
  values: readonly Expression[],
  environment: Environment,
  indent: string,
  prelude: Prelude,
): string => {
  const items = values.map(
    (value) => operand(value, environment, `${indent}${STEP}`, prelude).text,
  );
  return layout(`${name}(`, items, ")", "", indent);
};

const fallibleCall = (
  expression: Expression,
  environment: Environment,
  indent: string,
  prelude: Prelude,
): string | null => {
  if (expression.kind === "successor") {
    return callSource(NEXT_TIME, [expression.argument], environment, indent, prelude);
  }
  if (expression.kind !== "call" || !environment.model.fallible.has(expression.callee)) {
    return null;
  }
  return callSource(expression.callee, expression.arguments, environment, indent, prelude);
};

const operand = (
  expression: Expression,
  environment: Environment,
  indent: string,
  prelude: Prelude,
): Operand => {
  const { model } = environment;
  const copy = isCopy(model, typeOf(expression, environment));
  const temporary = (text: string): Operand => ({ text, holding: "owned", copy });
  const value = (child: Expression): string =>
    owned(operand(child, environment, `${indent}${STEP}`, prelude));
  const failing = fallibleCall(expression, environment, indent, prelude);
  if (failing !== null) return temporary(`${failing}?`);
  switch (expression.kind) {
    case "argument":
    case "binding": {
      const found =
        expression.kind === "argument"
          ? environment.parameters[expression.index]
          : environment.bindings.get(expression.binding);
      if (found === undefined) throw new Error(`a ${expression.kind} is not in scope`);
      return { text: found.name, holding: "place", copy };
    }
    case "constructor": {
      const sum = model.constructors.get(expression.name) ?? "";
      return temporary(variantName(sum, expression.name));
    }
    case "application": {
      const sum = model.constructors.get(expression.constructorName) ?? "";
      const name = variantName(sum, expression.constructorName);
      return temporary(layout(`${name}(`, [value(expression.argument)], ")", "", indent));
    }
    case "record": {
      const { fields } = recordOf(model, expression.name);
      const items = expression.fields.map((field, index) => {
        const property = fields[index]?.name ?? "";
        const text = value(field);
        return text === property ? property : `${property}: ${text}`;
      });
      return temporary(layout(`${typeName(expression.name)} {`, items, "}", " ", indent));
    }
    case "call":
      return temporary(
        callSource(expression.callee, expression.arguments, environment, indent, prelude),
      );
    case "field": {
      const target = operand(expression.target, environment, indent, prelude);
      return { text: `${target.text}.${expression.field}`, holding: "place", copy };
    }
    case "read": {
      const table = tableOf(model, expression.record, expression.field);
      return temporary(
        callSource(
          readName(table),
          [expression.table, expression.key],
          environment,
          indent,
          prelude,
        ),
      );
    }
    case "empty":
      return temporary(`${TABLE}.new()`);
    case "time":
      if (!Number.isSafeInteger(expression.value) || expression.value < 0) {
        throw new Error(`${expression.value} is not a time`);
      }
      return temporary(`Time.new(${expression.value})`);
    case "successor":
      throw new Error("the next time is always computed by a function");
    case "match": {
      const name = environment.fresh(variableOf(expression.result));
      const text = matchSource(expression, environment, prelude.indent, prelude);
      prelude.lines.push(`${prelude.indent}let ${name} = ${text}`);
      return temporary(name);
    }
  }
};

const blockLines = (
  expression: Expression,
  environment: Environment,
  indent: string,
): readonly string[] => {
  const prelude: Prelude = { lines: [], indent };
  const value =
    expression.kind === "match"
      ? matchSource(expression, environment, indent, prelude)
      : owned(operand(expression, environment, indent, prelude));
  return [...prelude.lines, `${indent}${value}`];
};

const subjectSource = (
  target: Expression,
  environment: Environment,
  indent: string,
  prelude: Prelude,
): string => {
  const { text, holding } = operand(target, environment, indent, prelude);
  if (holding === "place" || target.kind === "match" || target.kind === "constructor") {
    return text;
  }
  const name = environment.fresh(variableOf(typeOf(target, environment)));
  prelude.lines.push(`${prelude.indent}let ${name} = ${text}`);
  return name;
};

const matchSource = (
  expression: Expression,
  environment: Environment,
  indent: string,
  prelude: Prelude,
): string => {
  if (expression.kind !== "match") throw new Error(`"${expression.kind}" is not a match`);
  const { model } = environment;
  const matched = sumOf(model, expression.matched);
  const subject = subjectSource(expression.target, environment, indent, prelude);
  const armIndent = `${indent}${STEP}`;

  const arms = expression.branches.map((branch) => {
    const argument = matched.constructors.find(
      ({ name }) => name === branch.constructorName,
    )?.argument;
    if (argument === undefined) {
      throw new Error(`"${branch.constructorName}" is not a constructor of "${matched.name}"`);
    }
    const { binding } = branch;
    const used =
      binding !== null &&
      some(branch.body, (node) => node.kind === "binding" && node.binding === binding);
    let { bindings } = environment;
    let pattern = `.${pascalName(branch.constructorName)}`;
    if (argument !== null) {
      let name = "_";
      if (used) {
        name = environment.fresh(variableOf(argument));
        bindings = new Map(bindings).set(binding, { name, type: argument });
      }
      pattern = `${pattern}(${name})`;
    }
    const lines = blockLines(branch.body, { ...environment, bindings }, armIndent);
    const [only, ...others] = lines;
    if (only !== undefined && others.length === 0) {
      const arm = `${armIndent}${pattern} => ${only.slice(armIndent.length)},`;
      if (arm.includes("\n") || fits(arm)) return arm;
    }
    const nested = lines.join("\n").replaceAll("\n", `\n${STEP}`);
    return `${armIndent}${pattern} => {\n${STEP}${nested}\n${armIndent}},`;
  });

  return [`match ${subject} {`, ...arms, `${indent}}`].join("\n");
};

const deriveSource = (traits: readonly string[]): string => `@derive(${traits.join(", ")})`;

const sumSource = (model: Model, type: SumType): string => {
  checkNames(
    RESERVED,
    `variant of "${type.name}"`,
    type.constructors.map((constructor) => [constructor.name, pascalName(constructor.name)]),
  );
  const copy = isEnumeration(type) ? ["Copy"] : [];
  return [
    deriveSource([...copy, "Eq", "Show"]),
    `pub enum ${typeName(type.name)} {`,
    ...type.constructors.map((constructor) => {
      const argument =
        constructor.argument === null ? "" : `(${typeSourceOf(model, constructor.argument)})`;
      return `${STEP}${pascalName(constructor.name)}${argument},`;
    }),
    "}",
  ].join("\n");
};

const recordSource = (model: Model, type: RecordType): string => {
  checkNames(
    RESERVED,
    `field of "${type.name}"`,
    type.fields.map(({ name }) => [name, name]),
  );
  return [
    deriveSource(["Eq", "Show"]),
    `pub struct ${typeName(type.name)} {`,
    ...type.fields.map(
      (field) => `${STEP}pub ${field.name}: ${typeSourceOf(model, field.type)},`,
    ),
    "}",
  ].join("\n");
};

const signatureSource = (
  name: string,
  parameters: readonly string[],
  result: string,
  fallible: boolean,
): string => {
  const failure = fallible ? ` fails { ${TIME_OVERFLOW} }` : "";
  const single = `pub fn ${name}(${parameters.join(", ")}) -> ${result}${failure} {`;
  if (fits(single)) return single;
  return [
    `pub fn ${name}(`,
    ...parameters.map((parameter) => `${STEP}${parameter},`),
    `) -> ${result}${failure} {`,
  ].join("\n");
};

const functionSource = (
  definition: FunctionDefinition,
  model: Model,
  taken: readonly string[],
): string => {
  const names = parameterNames(RESERVED, definition.name, definition.parameters);
  const fresh = allocator(RESERVED, taken);
  const parameters = definition.parameters.map((type, index) => ({
    name: fresh(names[index] ?? ""),
    type,
  }));
  const environment = { model, parameters, bindings: new Map(), fresh };
  return [
    signatureSource(
      definition.name,
      parameters.map(({ name, type }) => `${name}: ${typeSourceOf(model, type)}`),
      typeSourceOf(model, definition.result),
      model.fallible.has(definition.name),
    ),
    ...blockLines(definition.body, environment, STEP),
    "}",
  ].join("\n");
};

const constantSource = (constant: Constant, model: Model, taken: readonly string[]): string => {
  const fresh = allocator(RESERVED, taken);
  const environment = { model, parameters: [], bindings: new Map(), fresh };
  const fallible = model.fallible.has(constant.name);
  return [
    signatureSource(constant.name, [], typeSourceOf(model, constant.type), fallible),
    ...blockLines(constant.value, environment, STEP),
    "}",
  ].join("\n");
};

const primitiveSource = (primitive: Primitive, model: Model): string => {
  const { name, operation } = primitive;
  const result = primitive.result === null ? "" : typeSourceOf(model, primitive.result);
  const choose = (test: string, held: string, otherwise: string): readonly string[] => {
    if (primitive.result?.kind !== "sum") throw new Error(`"${name}" does not give a sum type`);
    return [
      `${STEP}if ${test} {`,
      `${STEP}${STEP}${variantName(primitive.result.name, held)}`,
      `${STEP}} else {`,
      `${STEP}${STEP}${variantName(primitive.result.name, otherwise)}`,
      `${STEP}}`,
      "}",
    ];
  };
  switch (operation.kind) {
    case "identifier_match": {
      const { type, variable } = meaningOf(operation.identifier);
      return [
        signatureSource(name, [`${variable}1: ${type}`, `${variable}2: ${type}`], result, false),
        ...choose(`${variable}1 == ${variable}2`, operation.same, operation.different),
      ].join("\n");
    }
    case "time_before":
      return [
        signatureSource(name, ["current_time: Time", "limit: Time"], result, false),
        ...choose("current_time < limit", operation.before, operation.otherwise),
      ].join("\n");
    case "table_update":
      return [
        `pub fn ${name}<`,
        `${STEP}Key: std.Eq + std.Hash + std.Clone + std.Storable,`,
        `${STEP}Value: std.Clone + std.Storable,`,
        `>(table: ${TABLE}<Key, Value>, key: Key, value: Value) -> ${TABLE}<Key, Value> {`,
        `${STEP}let updated = table.clone()`,
        `${STEP}updated.insert(key.clone(), value.clone())`,
        `${STEP}updated`,
        "}",
      ].join("\n");
  }
};

const readSource = (model: Model, table: Table): string => {
  const sum = table.value.kind === "sum" ? sumOf(model, table.value.name) : undefined;
  if (sum === undefined) throw new Error(`table "${readName(table)}" does not hold a sum type`);
  const key = meaningOf(table.key).type;
  const value = typeSourceOf(model, table.value);
  return [
    signatureSource(
      readName(table),
      [`table: ${TABLE}<${key}, ${value}>`, `key: ${key}`],
      value,
      false,
    ),
    `${STEP}table.get_cloned(key) ?? ${variantName(sum.name, table.empty)}`,
    "}",
  ].join("\n");
};

const identifierSource = (type: string): string =>
  [
    deriveSource(["Eq", "Hash"]),
    `pub struct ${type} {`,
    `${STEP}priv text: str,`,
    "}",
    "",
    `pub fn ${type}.new(text: str) -> ${type} fails { ${EMPTY_IDENTIFIER} } {`,
    `${STEP}if text.is_empty() {`,
    `${STEP}${STEP}fail ${EMPTY_IDENTIFIER} {}`,
    `${STEP}}`,
    `${STEP}${type} { text: text.clone() }`,
    "}",
    "",
    `pub fn ${type}.as_str(identifier: ${type}) -> view str {`,
    `${STEP}identifier.text`,
    "}",
    "",
    `impl std.Show for ${type} {`,
    `${STEP}fn show(identifier: ${type}, mut out: str) {`,
    `${STEP}${STEP}out.push("${type}(..)")`,
    `${STEP}}`,
    "}",
  ].join("\n");

const errorSource = (type: string): string =>
  [deriveSource(["Copy", "Eq", "Show"]), `pub struct ${type} {}`].join("\n");

const timeSource = [
  deriveSource(["Copy", "Eq", "Ord", "Show"]),
  "pub struct Time {",
  `${STEP}priv value: u64,`,
  "}",
  "",
  "pub fn Time.new(value: u64) -> Time {",
  `${STEP}Time { value }`,
  "}",
  "",
  "pub fn Time.get(time: Time) -> u64 {",
  `${STEP}time.value`,
  "}",
].join("\n");

const nextTimeSource = [
  `priv fn ${NEXT_TIME}(previous: Time) -> Time fails { ${TIME_OVERFLOW} } {`,
  `${STEP}let value = previous.value.checked_add(1) catch {`,
  `${STEP}${STEP}std.Overflow { .. } => fail ${TIME_OVERFLOW} {},`,
  `${STEP}}`,
  `${STEP}Time { value }`,
  "}",
].join("\n");

export const emitBlood = (program: Program, source: string): string => {
  const model = modelOf(program);
  const survey = surveyOf(program);
  const { identifiers, timed, successor, updating, types, values, errors } = survey;
  checkNames(RESERVED, "type", [
    ...survey.typeNames,
    ...(updating ? GENERICS.map((name) => [name, name] as const) : []),
  ]);
  checkNames(RESERVED, "value", survey.valueNames);
  const taken = survey.valueNames.map(([, name]) => name);

  const blocks = [
    `namespace ${NAMESPACE}`,
    ...identifiers.map(({ type }) => identifierSource(type)),
    ...(timed ? [timeSource] : []),
    ...errors.map(errorSource),
    ...types.map((declaration) =>
      declaration.kind === "type"
        ? sumSource(model, declaration)
        : recordSource(model, declaration),
    ),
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
