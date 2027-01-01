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
  fallibleNames,
  identifierTypeName,
  isCopy,
  layout,
  fits,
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

export { fallibleNames, identifierTypeName, readName, typeName };

const TABLE = "BTreeMap";
const ARGUMENT_LIMIT = 7;

const KEYWORDS: readonly string[] = [
  "Self",
  "abstract",
  "as",
  "async",
  "await",
  "become",
  "box",
  "break",
  "const",
  "continue",
  "crate",
  "do",
  "dyn",
  "else",
  "enum",
  "extern",
  "false",
  "final",
  "fn",
  "for",
  "gen",
  "if",
  "impl",
  "in",
  "let",
  "loop",
  "macro",
  "match",
  "mod",
  "move",
  "mut",
  "override",
  "priv",
  "pub",
  "ref",
  "return",
  "self",
  "static",
  "struct",
  "super",
  "trait",
  "true",
  "try",
  "type",
  "typeof",
  "unsafe",
  "unsized",
  "use",
  "virtual",
  "where",
  "while",
  "yield",
];

const PRELUDE: readonly string[] = [
  "AsMut",
  "AsRef",
  "AsyncFn",
  "AsyncFnMut",
  "AsyncFnOnce",
  "Box",
  "Clone",
  "Copy",
  "Default",
  "DoubleEndedIterator",
  "Drop",
  "Eq",
  "Err",
  "ExactSizeIterator",
  "Extend",
  "Fn",
  "FnMut",
  "FnOnce",
  "From",
  "FromIterator",
  "Future",
  "Into",
  "IntoFuture",
  "IntoIterator",
  "Iterator",
  "None",
  "Ok",
  "Option",
  "Ord",
  "PartialEq",
  "PartialOrd",
  "Result",
  "Send",
  "Sized",
  "Some",
  "String",
  "Sync",
  "ToOwned",
  "ToString",
  "TryFrom",
  "TryInto",
  "Unpin",
  "Vec",
  "align_of",
  "align_of_val",
  "drop",
  "size_of",
  "size_of_val",
];

const RESERVED: ReadonlySet<string> = new Set([...KEYWORDS, ...PRELUDE]);

export const variantName = (type: string, constructor: string): string =>
  `${pascalName(type)}::${pascalName(constructor)}`;

type Operand = {
  readonly text: string;
  readonly holding: "owned" | "borrowed" | "field";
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

const owned = ({ text, holding, copy }: Operand): string => {
  if (holding === "owned" || (holding === "field" && copy)) return text;
  return copy ? `*${text}` : `${text}.clone()`;
};

const borrowed = ({ text, holding }: Operand): string =>
  holding === "borrowed" ? text : `&${text}`;

const callSource = (
  name: string,
  values: readonly Expression[],
  environment: Environment,
  indent: string,
  prelude: Prelude,
): string => {
  const items = values.map((value) =>
    borrowed(operand(value, environment, `${indent}${STEP}`, prelude)),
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
      return { text: found.name, holding: "borrowed", copy };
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
      return { text: `${target.text}.${expression.field}`, holding: "field", copy };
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
      return temporary(`${TABLE}::new()`);
    case "time":
      if (!Number.isSafeInteger(expression.value) || expression.value < 0) {
        throw new Error(`${expression.value} is not a time`);
      }
      return temporary(`Time(${expression.value})`);
    case "successor":
      throw new Error("the next time is always computed by a function");
    case "match": {
      const name = environment.fresh(variableOf(expression.result));
      const text = matchSource(expression, environment, prelude.indent, prelude, false, false);
      prelude.lines.push(`${prelude.indent}let ${name} = ${text};`);
      return temporary(name);
    }
  }
};

const blockLines = (
  expression: Expression,
  environment: Environment,
  indent: string,
  tail: boolean,
  fallible: boolean,
): readonly string[] => {
  const prelude: Prelude = { lines: [], indent };
  const result = (): string => {
    if (expression.kind === "match") {
      return matchSource(expression, environment, indent, prelude, tail, fallible);
    }
    if (tail && fallible) {
      const failing = fallibleCall(expression, environment, indent, prelude);
      if (failing !== null) return failing;
      const value = owned(operand(expression, environment, `${indent}${STEP}`, prelude));
      return layout("Ok(", [value], ")", "", indent);
    }
    return owned(operand(expression, environment, indent, prelude));
  };
  const value = result();
  return [...prelude.lines, `${indent}${value}`];
};

const subjectSource = (
  target: Expression,
  environment: Environment,
  indent: string,
  prelude: Prelude,
): string => {
  const matched = operand(target, environment, indent, prelude);
  if (matched.holding === "borrowed") return matched.text;
  let { text } = matched;
  if (matched.holding === "owned" && target.kind !== "match" && target.kind !== "constructor") {
    text = environment.fresh(variableOf(typeOf(target, environment)));
    prelude.lines.push(`${prelude.indent}let ${text} = ${matched.text};`);
  }
  return matched.copy ? text : `&${text}`;
};

const matchSource = (
  expression: Expression,
  environment: Environment,
  indent: string,
  prelude: Prelude,
  tail: boolean,
  fallible: boolean,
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
    let pattern = variantName(matched.name, branch.constructorName);
    if (argument !== null) {
      let name = "_";
      if (used) {
        name = environment.fresh(variableOf(argument));
        bindings = new Map(bindings).set(binding, { name, type: argument });
      }
      pattern = `${pattern}(${name})`;
    }
    const inner = { ...environment, bindings };
    const lines = blockLines(branch.body, inner, armIndent, tail, fallible);
    const [only, ...others] = lines;
    if (only !== undefined && others.length === 0) {
      const arm = `${armIndent}${pattern} => ${only.slice(armIndent.length)},`;
      if (arm.includes("\n") || fits(arm)) return arm;
    }
    const nested = lines.join("\n").replaceAll("\n", `\n${STEP}`);
    return `${armIndent}${pattern} => {\n${STEP}${nested}\n${armIndent}}`;
  });

  return [`match ${subject} {`, ...arms, `${indent}}`].join("\n");
};

const deriveSource = (traits: readonly string[]): string => `#[derive(${traits.join(", ")})]`;

const sumSource = (model: Model, type: SumType): string => {
  const name = typeName(type.name);
  checkNames(
    RESERVED,
    `variant of "${type.name}"`,
    type.constructors.map((constructor) => [constructor.name, pascalName(constructor.name)]),
  );
  const copy = isEnumeration(type) ? ["Copy"] : [];
  return [
    deriveSource(["Clone", ...copy, "PartialEq", "Eq", "Debug"]),
    `pub enum ${name} {`,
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
    deriveSource(["Clone", "PartialEq", "Eq", "Debug"]),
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
  const returned = fallible ? `Result<${result}, ${TIME_OVERFLOW}>` : result;
  const attributes = [
    ...(fallible ? [] : ["#[must_use]"]),
    ...(parameters.length > ARGUMENT_LIMIT ? ["#[allow(clippy::too_many_arguments)]"] : []),
  ];
  const single = `pub fn ${name}(${parameters.join(", ")}) -> ${returned} {`;
  const signature =
    fits(single)
      ? [single]
      : [
          `pub fn ${name}(`,
          ...parameters.map((parameter) => `${STEP}${parameter},`),
          `) -> ${returned} {`,
        ];
  return [...attributes, ...signature].join("\n");
};

const functionSource = (
  definition: FunctionDefinition,
  model: Model,
  taken: readonly string[],
): string => {
  const names = parameterNames(RESERVED, definition.name, definition.parameters);
  for (const [index, name] of names.entries()) {
    if (!some(definition.body, (node) => node.kind === "argument" && node.index === index)) {
      throw new Error(`function "${definition.name}" has an unused parameter "${name}"`);
    }
  }
  const fresh = allocator(RESERVED, taken);
  const parameters = definition.parameters.map((type, index) => ({
    name: fresh(names[index] ?? ""),
    type,
  }));
  const environment = { model, parameters, bindings: new Map(), fresh };
  const fallible = model.fallible.has(definition.name);
  return [
    signatureSource(
      definition.name,
      parameters.map(({ name, type }) => `${name}: &${typeSourceOf(model, type)}`),
      typeSourceOf(model, definition.result),
      fallible,
    ),
    ...blockLines(definition.body, environment, STEP, true, fallible),
    "}",
  ].join("\n");
};

const constantSource = (constant: Constant, model: Model, taken: readonly string[]): string => {
  const environment = { model, parameters: [], bindings: new Map(), fresh: allocator(RESERVED, taken) };
  const fallible = model.fallible.has(constant.name);
  return [
    signatureSource(constant.name, [], typeSourceOf(model, constant.type), fallible),
    ...blockLines(constant.value, environment, STEP, true, fallible),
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
        signatureSource(
          name,
          [`${variable}1: &${type}`, `${variable}2: &${type}`],
          result,
          false,
        ),
        ...choose(`${variable}1 == ${variable}2`, operation.same, operation.different),
      ].join("\n");
    }
    case "time_before":
      return [
        signatureSource(name, ["current_time: &Time", "limit: &Time"], result, false),
        ...choose("current_time < limit", operation.before, operation.otherwise),
      ].join("\n");
    case "table_update":
      return [
        "#[must_use]",
        `pub fn ${name}<Key: Clone + Ord, Value: Clone>(`,
        `${STEP}table: &${TABLE}<Key, Value>,`,
        `${STEP}key: &Key,`,
        `${STEP}value: &Value,`,
        `) -> ${TABLE}<Key, Value> {`,
        `${STEP}let mut updated = table.clone();`,
        `${STEP}updated.insert(key.clone(), value.clone());`,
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
      [`table: &${TABLE}<${key}, ${value}>`, `key: &${key}`],
      value,
      false,
    ),
    `${STEP}table.get(key).cloned().unwrap_or(${variantName(sum.name, table.empty)})`,
    "}",
  ].join("\n");
};

const identifierSource = (type: string): string =>
  [
    deriveSource(["Clone", "PartialEq", "Eq", "PartialOrd", "Ord"]),
    `pub struct ${type}(String);`,
    "",
    `impl ${type} {`,
    `${STEP}pub fn new(value: String) -> Result<Self, ${EMPTY_IDENTIFIER}> {`,
    `${STEP}${STEP}if value.is_empty() {`,
    `${STEP}${STEP}${STEP}Err(${EMPTY_IDENTIFIER})`,
    `${STEP}${STEP}} else {`,
    `${STEP}${STEP}${STEP}Ok(Self(value))`,
    `${STEP}${STEP}}`,
    `${STEP}}`,
    "",
    `${STEP}#[must_use]`,
    `${STEP}pub fn as_str(&self) -> &str {`,
    `${STEP}${STEP}&self.0`,
    `${STEP}}`,
    "}",
    "",
    `impl std::fmt::Debug for ${type} {`,
    `${STEP}fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {`,
    `${STEP}${STEP}formatter.write_str("${type}(..)")`,
    `${STEP}}`,
    "}",
  ].join("\n");

const errorSource = (type: string): string =>
  [deriveSource(["Clone", "Copy", "PartialEq", "Eq", "Debug"]), `pub struct ${type};`].join("\n");

const timeSource = [
  deriveSource(["Clone", "Copy", "PartialEq", "Eq", "PartialOrd", "Ord", "Debug"]),
  "pub struct Time(u64);",
  "",
  "impl Time {",
  `${STEP}#[must_use]`,
  `${STEP}pub fn new(value: u64) -> Self {`,
  `${STEP}${STEP}Self(value)`,
  `${STEP}}`,
  "",
  `${STEP}#[must_use]`,
  `${STEP}pub fn get(&self) -> u64 {`,
  `${STEP}${STEP}self.0`,
  `${STEP}}`,
  "}",
].join("\n");

const nextTimeSource = [
  `fn ${NEXT_TIME}(previous: &Time) -> Result<Time, ${TIME_OVERFLOW}> {`,
  `${STEP}previous.0.checked_add(1).map(Time).ok_or(${TIME_OVERFLOW})`,
  "}",
].join("\n");

export const emitRust = (program: Program, source: string): string => {
  const model = modelOf(program);
  const { identifiers, timed, successor, tabled, types, values, errors, typeNames, valueNames } =
    surveyOf(program);
  checkNames(RESERVED, "type", [...typeNames, ...(tabled ? [[TABLE, TABLE] as const] : [])]);
  checkNames(RESERVED, "value", valueNames);
  const taken = valueNames.map(([, name]) => name);

  const blocks = [
    ...(tabled ? [`use std::collections::${TABLE};`] : []),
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
