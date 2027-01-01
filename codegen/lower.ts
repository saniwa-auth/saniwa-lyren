import { lineError, type ExportNode } from "./export.ts";
import type { Declaration, Expression, Program, Table, Type } from "./ir.ts";
import {
  standalone,
  type FieldType,
  type FunctionRepresentation,
  type Meaning,
  type PrimitiveRepresentation,
  type RecordRepresentation,
  type Representation,
} from "./representation.ts";
import { restorer, type Pattern } from "./restore.ts";

const NAME = /^[a-z][a-z0-9_]*$/;
const ACCESSOR = /^representation_field_[0-9]+_[0-9]+$/;

export const accessorName = (record: number, field: number): string =>
  `representation_field_${record}_${field}`;

type Kind = ExportNode["kind"];
type NodeOf<K extends Kind> = Extract<ExportNode, { readonly kind: K }>;
type Definition = NodeOf<"def">;

type Constructor = {
  readonly node: NodeOf<"ctor">;
  readonly argument: Type | null;
};

type Sum = {
  readonly name: string;
  readonly constructors: readonly Constructor[];
};

type Field = { readonly name: string; readonly type: Type };

type Signature = { readonly parameters: readonly Type[]; readonly result: Type };

type Callable = {
  readonly name: string;
  readonly definition: Definition;
  readonly pattern: Pattern;
  readonly signature: Signature | null;
  readonly primitive: PrimitiveRepresentation | null;
};

type Scope = ReadonlyMap<number, { readonly expression: Expression; readonly type: Type }>;

type Lowered = { readonly expression: Expression; readonly type: Type };

type Context = {
  readonly scope: Scope;
  readonly limit: number;
};

const isKind = <K extends Kind>(node: ExportNode, kind: K): node is NodeOf<K> => node.kind === kind;

const describe = (type: Type): string => {
  switch (type.kind) {
    case "sum":
    case "record":
      return type.name;
    case "number":
      return type.meaning;
    case "table":
      return `table ${type.record}.${type.field}`;
  }
};

const same = (left: Type, right: Type): boolean => describe(left) === describe(right);

const declarationNames = (nodes: readonly ExportNode[]): ReadonlyMap<string, number> => {
  const counts = new Map<string, number>();
  for (const node of nodes) {
    if (node.kind !== "def" && node.kind !== "opaque" && node.kind !== "sum") continue;
    counts.set(node.name, (counts.get(node.name) ?? 0) + 1);
  }
  return counts;
};

export const lower = (
  nodes: readonly ExportNode[],
  base: readonly ExportNode[],
  representation: Representation,
): Program => {
  const nodeAt = (id: number): ExportNode => {
    const node = nodes[id - 1];
    if (node === undefined) throw new Error(`node ${id} does not exist`);
    return node;
  };

  const expectNode = <K extends Kind>(from: ExportNode, id: number, kind: K): NodeOf<K> => {
    const node = nodeAt(id);
    if (!isKind(node, kind)) {
      throw lineError(from, `node ${id} must be "${kind}" but is "${node.kind}"`);
    }
    return node;
  };

  const inBase = declarationNames(base);
  const inWhole = declarationNames(nodes);
  const isOwned = (node: ExportNode & { readonly name: string }): boolean => {
    const standard = inBase.get(node.name) ?? 0;
    if (standard === 0) return true;
    if (inWhole.get(node.name) !== standard) {
      throw lineError(node, `name "${node.name}" is also a name in the standard library`);
    }
    return false;
  };

  const sums = new Map<number, Sum>();
  const recordNodes = new Map<number, string>();
  const records = new Map<string, readonly Field[]>();
  const constructorsById = new Map<number, { readonly sum: number; readonly at: Constructor }>();
  const names = new Set<string>();

  const declareName = (node: ExportNode, name: string): string => {
    if (!NAME.test(name)) throw lineError(node, `invalid name "${name}"`);
    if (names.has(name)) throw lineError(node, `duplicate name "${name}"`);
    names.add(name);
    return name;
  };

  const resolveType = (id: number): Type | null => {
    const sum = sums.get(id);
    if (sum !== undefined) return { kind: "sum", name: sum.name };
    const record = recordNodes.get(id);
    return record === undefined ? null : { kind: "record", name: record };
  };

  const argumentOf = (constructor: NodeOf<"ctor">): Type | null => {
    const { name, sum } = constructor;
    if (constructor.type === sum) return null;
    const type = nodeAt(constructor.type);
    const error = (message: string): Error =>
      lineError(constructor, `constructor "${name}" ${message}`);
    if (type.kind !== "pi") throw error("does not have its sum as type");
    if (expectNode(type, type.key, "key").flags !== 0) {
      throw error("has an argument binder whose flags are not 0");
    }
    if (type.codomain !== sum) {
      throw error(
        nodeAt(type.codomain).kind === "pi"
          ? "takes more than one argument"
          : "does not return its sum",
      );
    }
    if (type.domain === sum) throw error("is recursive, which is not supported");
    if (nodeAt(type.domain).kind === "pi") {
      throw error("takes a function, which is not supported");
    }
    const resolved = resolveType(type.domain);
    if (resolved === null) {
      throw error("takes a type that is not a supported sum or record type declared earlier");
    }
    return resolved;
  };

  const collectSum = (group: NodeOf<"sumgroup">): void => {
    const [sumId, ...others] = group.sums;
    if (sumId === undefined || others.length > 0) {
      throw lineError(group, "mutual or empty sum groups are not supported");
    }
    const sum = expectNode(group, sumId, "sum");
    if (!isOwned(sum)) return;
    if (sums.has(sum.id)) throw lineError(group, `sum "${sum.name}" is in more than one sumgroup`);
    if (sum.params !== 0) throw lineError(sum, `sum "${sum.name}" has parameters`);
    const universe = expectNode(sum, sum.type, "univ");
    expectNode(universe, universe.level, "lconst");
    if (group.constructors.length === 0) {
      throw lineError(group, `sum "${sum.name}" has no constructors`);
    }

    const constructors: Constructor[] = [];
    sums.set(sum.id, { name: declareName(sum, sum.name), constructors });
    for (const id of group.constructors) {
      const node = expectNode(group, id, "ctor");
      if (constructorsById.has(id)) {
        throw lineError(group, `constructor "${node.name}" is listed more than once`);
      }
      if (node.sum !== sum.id) {
        throw lineError(node, `constructor "${node.name}" belongs to another sum`);
      }
      const constructor = { node, argument: argumentOf(node) };
      declareName(node, node.name);
      constructorsById.set(id, { sum: sum.id, at: constructor });
      constructors.push(constructor);
    }
  };

  const definitions: Definition[] = [];
  const recordDefinitions: Definition[] = [];
  const accessors = new Map<string, Definition>();
  const isTypeDefinition = (definition: Definition): boolean =>
    nodeAt(definition.type).kind === "univ";

  for (const node of nodes) {
    if (node.kind === "opaque" && isOwned(node)) {
      throw lineError(node, `"${node.name}" is an opaque definition, which is not supported`);
    }
    if (node.kind !== "def" || !isOwned(node)) continue;
    if (ACCESSOR.test(node.name)) accessors.set(node.name, node);
    else if (isTypeDefinition(node)) recordDefinitions.push(node);
    else definitions.push(node);
  }

  const representedRecords = new Map<string, RecordRepresentation>();
  for (const record of representation.records) {
    if (representedRecords.has(record.name)) {
      throw new Error(`record "${record.name}" is declared more than once`);
    }
    representedRecords.set(record.name, record);
  }

  for (const definition of recordDefinitions) {
    const name = declareName(definition, definition.name);
    if (nodeAt(definition.value).kind !== "sigma") {
      throw lineError(definition, `type "${name}" is not a record or a sum type`);
    }
    if (!representedRecords.has(name)) {
      throw lineError(definition, `record "${name}" is not declared in the representation`);
    }
    const previous = recordNodes.get(definition.value);
    if (previous !== undefined) {
      throw lineError(definition, `records "${previous}" and "${name}" cannot be told apart`);
    }
    recordNodes.set(definition.value, name);
  }
  for (const name of representedRecords.keys()) {
    if (![...recordNodes.values()].includes(name)) {
      throw new Error(`record "${name}" is declared but is not in the export`);
    }
  }

  for (const node of nodes) {
    if (node.kind === "sumgroup") collectSum(node);
  }

  const grouped = new Set(
    nodes.flatMap((node) => (node.kind === "sumgroup" ? [...node.sums, ...node.constructors] : [])),
  );
  for (const node of nodes) {
    if (node.kind !== "sum" && node.kind !== "ctor") continue;
    if (!grouped.has(node.id)) {
      throw lineError(node, `${node.kind} "${node.name}" is not in any sumgroup`);
    }
  }

  const nodeOfType = (name: string): number | undefined =>
    [...sums, ...recordNodes].find(
      ([, found]) => (typeof found === "string" ? found : found.name) === name,
    )?.[0];

  const tables: Table[] = [];

  const matchesDeclared = (id: number, declared: FieldType): boolean => {
    const node = nodeAt(id);
    switch (declared.kind) {
      case "number":
        return node.kind === "nat";
      case "named":
        return nodeOfType(declared.name) === id;
      case "table":
        return (
          node.kind === "pi" &&
          nodeAt(node.domain).kind === "nat" &&
          nodeOfType(declared.value) === node.codomain
        );
    }
  };

  const checkAccessor = (
    definition: Definition,
    recordNode: number,
    position: number,
    length: number,
  ): boolean => {
    const type = nodeAt(definition.type);
    const value = nodeAt(definition.value);
    if (type.kind !== "pi" || type.domain !== recordNode || value.kind !== "lam") return false;
    const path: number[] = [];
    let body = nodeAt(value.body);
    while (body.kind === "proj") {
      path.unshift(body.side);
      body = nodeAt(body.target);
    }
    const expected = Array.from({ length: position }, () => 1);
    if (position < length - 1) expected.push(0);
    return body.kind === "var" && body.key === value.key && path.join() === expected.join();
  };

  const fieldTypes = (recordNode: number, record: RecordRepresentation): readonly Field[] => {
    const { fields, name } = record;
    const definition = recordDefinitions.find(({ value }) => value === recordNode);
    if (definition === undefined) throw new Error(`record "${name}" is not in the export`);
    if (fields.length < 2) {
      throw lineError(definition, `record "${name}" must declare at least two fields`);
    }
    const index = representation.records.indexOf(record);
    const seen = new Set<string>();
    let rest = recordNode;
    return fields.map((field, position) => {
      const label = `field "${field.name}" of record "${name}"`;
      if (!NAME.test(field.name) || seen.has(field.name)) {
        throw lineError(definition, `${label} has an invalid or repeated name`);
      }
      seen.add(field.name);
      const accessor = accessors.get(accessorName(index, position));
      if (accessor === undefined) throw lineError(definition, `${label} has no accessor`);
      if (!checkAccessor(accessor, recordNode, position, fields.length)) {
        throw lineError(accessor, `${label} is not at the declared position`);
      }
      let node = rest;
      if (position < fields.length - 1) {
        const sigma = expectNode(definition, rest, "sigma");
        node = sigma.domain;
        rest = sigma.codomain;
      }
      if (!matchesDeclared(node, field.type)) {
        throw lineError(definition, `${label} does not have the declared type`);
      }
      const declared = field.type;
      if (declared.kind === "number") {
        return { name: field.name, type: { kind: "number", meaning: declared.meaning } };
      }
      if (declared.kind === "table") {
        const value = resolveType(expectNode(definition, node, "pi").codomain);
        if (value === null) throw lineError(definition, `${label} has an unsupported value type`);
        tables.push({
          record: name,
          field: field.name,
          key: declared.key,
          value,
          empty: emptyOf(name, position, fields.length, value),
        });
        return { name: field.name, type: { kind: "table", record: name, field: field.name } };
      }
      const resolved = resolveType(node);
      if (resolved === null) throw lineError(definition, `${label} has an unsupported type`);
      return { name: field.name, type: resolved };
    });
  };

  const emptyOf = (record: string, position: number, length: number, value: Type): string => {
    const table = `the table "${record}" field ${position}`;
    const initial = definitions.find(({ name }) => name === representation.initial);
    if (initial === undefined) {
      throw new Error(`${table} has no value for missing keys, there is no initial constant`);
    }
    if (recordNodes.get(nodeAt(initial.type).id) !== record) {
      throw lineError(initial, `${table} is not a table of the initial constant`);
    }
    let element = nodeAt(initial.value);
    for (let skipped = 0; skipped < position; skipped += 1) {
      element = nodeAt(expectNode(initial, element.id, "pair").second);
    }
    if (position < length - 1) {
      element = nodeAt(expectNode(initial, element.id, "pair").first);
    }
    const lambda = expectNode(initial, element.id, "lam");
    const body = nodeAt(lambda.body);
    const constructor = constructorsById.get(body.id);
    if (
      constructor === undefined ||
      constructor.at.argument !== null ||
      value.kind !== "sum" ||
      sums.get(constructor.sum)?.name !== value.name
    ) {
      throw lineError(initial, `${table} must start with a constant constructor`);
    }
    return constructor.at.node.name;
  };

  for (const [node, name] of recordNodes) {
    const record = representedRecords.get(name);
    if (record !== undefined) records.set(name, fieldTypes(node, record));
  }
  const declaredAccessors = representation.records.reduce(
    (total, record) => total + record.fields.length,
    0,
  );
  if (accessors.size !== declaredAccessors) {
    throw new Error("the export has accessors that the representation does not declare");
  }

  const roles = new Map<
    string,
    | { readonly role: "primitive"; readonly declared: PrimitiveRepresentation }
    | { readonly role: "generated" | "helper"; readonly declared: FunctionRepresentation }
  >();
  const declareRole = (name: string, role: Parameters<typeof roles.set>[1]): void => {
    if (roles.has(name)) throw new Error(`"${name}" is declared more than once`);
    roles.set(name, role);
  };
  for (const declared of representation.primitives) {
    declareRole(declared.name, { role: "primitive", declared });
  }
  for (const declared of representation.generated) {
    declareRole(declared.name, { role: "generated", declared });
  }
  for (const declared of representation.helpers) {
    declareRole(declared.name, { role: "helper", declared });
  }
  for (const name of roles.keys()) {
    if (!definitions.some((definition) => definition.name === name)) {
      throw new Error(`"${name}" is declared but is not a function or constant in the export`);
    }
  }
  if (representation.initial !== null && roles.get(representation.initial)?.role !== "generated") {
    throw new Error(`initial constant "${representation.initial}" is not generated`);
  }

  const number = (meaning: Meaning): Type => ({ kind: "number", meaning });

  const arrow = (definition: Definition) => {
    const binders: { readonly implicit: boolean; readonly domain: number }[] = [];
    let type = nodeAt(definition.type);
    while (type.kind === "pi") {
      const { flags } = expectNode(type, type.key, "key");
      binders.push({ implicit: (flags & 1) === 1, domain: type.domain });
      type = nodeAt(type.codomain);
    }
    return { binders, result: type.id };
  };

  const primitiveSignature = (
    definition: Definition,
    declared: PrimitiveRepresentation,
  ): Signature | null => {
    const { operation, name } = declared;
    const { binders, result } = arrow(definition);
    const refused = `primitive "${name}" does not have the declared operation`;
    const natural = (binder: { readonly implicit: boolean; readonly domain: number }): boolean =>
      !binder.implicit && nodeAt(binder.domain).kind === "nat";
    if (operation.kind === "table_update") {
      const [type, table, key, value, index, ...others] = binders;
      const shaped =
        type?.implicit === true &&
        table !== undefined &&
        nodeAt(table.domain).kind === "pi" &&
        key !== undefined &&
        natural(key) &&
        value?.implicit === false &&
        index !== undefined &&
        natural(index) &&
        others.length === 0;
      if (!shaped) throw lineError(definition, refused);
      return null;
    }
    const meaning = operation.kind === "identifier_match" ? operation.identifier : "time";
    const type = resolveType(result);
    const values =
      operation.kind === "identifier_match"
        ? [operation.same, operation.different]
        : [operation.before, operation.otherwise];
    const constructors = sums.get(result)?.constructors;
    if (
      type?.kind !== "sum" ||
      binders.length !== 2 ||
      !binders.every(natural) ||
      values[0] === values[1] ||
      constructors?.length !== 2 ||
      !values.every((value) =>
        constructors.some(
          (constructor) => constructor.node.name === value && constructor.argument === null,
        ),
      )
    ) {
      throw lineError(definition, refused);
    }
    return { parameters: [number(meaning), number(meaning)], result: type };
  };

  const signatureOf = (
    definition: Definition,
    declared: FunctionRepresentation,
    required: boolean,
  ): Signature | null => {
    const reject = (reason: string): null => {
      if (required) throw lineError(definition, `"${definition.name}" ${reason}`);
      return null;
    };
    const { binders, result } = arrow(definition);
    if (binders.some((binder) => binder.implicit)) {
      return reject("has implicit arguments or type parameters, which are not supported");
    }
    const meanings = [...declared.naturals];
    const parameters: Type[] = [];
    for (const binder of binders) {
      if (nodeAt(binder.domain).kind === "nat") {
        const meaning = meanings.shift();
        if (meaning === undefined) {
          throw lineError(
            definition,
            `"${definition.name}" has a natural number parameter without a declared meaning`,
          );
        }
        parameters.push(number(meaning));
        continue;
      }
      const type = resolveType(binder.domain);
      if (type === null) return reject("has a parameter type that is not supported");
      parameters.push(type);
    }
    if (meanings.length > 0) {
      throw lineError(definition, `"${definition.name}" has fewer natural numbers than declared`);
    }
    const type = resolveType(result);
    return type === null
      ? reject("has a result type that is not supported")
      : { parameters, result: type };
  };

  const restore = restorer(nodeAt);

  const patternOf = (definition: Definition, operands: number | null): Pattern => {
    const { binders } = arrow(definition);
    const implicit = binders.filter((binder) => binder.implicit).length;
    const arity = operands === null ? binders.length : implicit + operands;
    const typeHoles: number[] = [];
    const lambdaHoles: number[] = [];
    let body = nodeAt(definition.value);
    for (let index = 0; index < arity && body.kind === "lam"; index += 1) {
      const isType = binders[index]?.implicit === true;
      (isType ? typeHoles : lambdaHoles).push(body.key);
      body = nodeAt(body.body);
    }
    const missing = arity - typeHoles.length - lambdaHoles.length;
    const appliedHoles = Array.from({ length: missing }, (_, index) => -(index + 1));
    return {
      body: body.id,
      typeHoles,
      lambdaHoles,
      appliedHoles,
      size: restore.sizeOf(body.id),
    };
  };

  const callables: Callable[] = [];
  for (const definition of definitions) {
    const entry = roles.get(definition.name);
    if (entry === undefined) {
      throw lineError(
        definition,
        `"${definition.name}" is not declared as generated, primitive or helper`,
      );
    }
    declareName(definition, definition.name);
    const isFunction = nodeAt(definition.type).kind === "pi";
    if (!isFunction && entry.role !== "generated") {
      throw lineError(definition, `"${definition.name}" is declared as ${entry.role} but is a constant`);
    }
    if (entry.role === "primitive") {
      const { operation } = entry.declared;
      const signature = primitiveSignature(definition, entry.declared);
      const operands = operation.kind === "table_update" ? 3 : 2;
      const pattern = patternOf(definition, operands);
      callables.push({
        name: definition.name,
        definition,
        pattern,
        signature,
        primitive: entry.declared,
      });
    } else if (isFunction) {
      const signature = signatureOf(definition, entry.declared, entry.role === "generated");
      if (signature === null) continue;
      const pattern = patternOf(definition, null);
      callables.push({ name: definition.name, definition, pattern, signature, primitive: null });
    }
  }

  const restorable = callables
    .filter(
      ({ pattern }) => !["var", "ctor", "proj", "num_nat"].includes(nodeAt(pattern.body).kind),
    )
    .sort(
      (left, right) =>
        right.pattern.size - left.pattern.size || right.definition.id - left.definition.id,
    );

  let bindings = 0;
  const reached = new Set<string>();
  const pending: Callable[] = [];

  const reach = (callable: Callable): void => {
    if (callable.primitive !== null || reached.has(callable.name)) return;
    reached.add(callable.name);
    pending.push(callable);
  };

  const recordFields = (name: string): readonly Field[] => {
    const fields = records.get(name);
    if (fields === undefined) throw new Error(`record "${name}" does not exist`);
    return fields;
  };

  const tableOf = (type: { readonly record: string; readonly field: string }): Table => {
    const table = tables.find(
      (candidate) => candidate.record === type.record && candidate.field === type.field,
    );
    if (table === undefined) {
      throw new Error(`table "${type.record}.${type.field}" does not exist`);
    }
    return table;
  };

  const lowerExpression = (id: number, expected: Type | null, context: Context): Lowered => {
    const node = nodeAt(id);
    const error = (message: string): Error => lineError(node, message);
    const result = (expression: Expression, type: Type): Lowered => {
      if (expected !== null && !same(expected, type)) {
        throw error(`expected "${describe(expected)}" but found "${describe(type)}"`);
      }
      return { expression, type };
    };
    const argument = (term: number, type: Type): Expression =>
      lowerExpression(term, type, context).expression;

    const called = lowerCall(id, expected, context);
    if (called !== null) return result(called.expression, called.type);

    switch (node.kind) {
      case "var": {
        const bound = context.scope.get(node.key);
        if (bound === undefined) throw error("variable is not bound");
        return result(bound.expression, bound.type);
      }
      case "ctor": {
        const constructor = constructorsById.get(node.id);
        const sum = constructor === undefined ? undefined : sums.get(constructor.sum);
        if (constructor === undefined || sum === undefined) {
          throw error(`constructor "${node.name}" is not of a supported type`);
        }
        if (constructor.at.argument !== null) {
          throw error(`constructor "${node.name}" is used without its argument`);
        }
        return result(
          { kind: "constructor", name: node.name },
          { kind: "sum", name: sum.name },
        );
      }
      case "app": {
        const applied = nodeAt(node.function);
        if (applied.kind === "ctor") {
          const constructor = constructorsById.get(applied.id);
          const sum = constructor === undefined ? undefined : sums.get(constructor.sum);
          const type = constructor?.at.argument;
          if (sum === undefined || type === undefined || type === null) {
            throw error(`constructor "${applied.name}" takes no argument`);
          }
          return result(
            {
              kind: "application",
              constructorName: applied.name,
              argument: argument(node.argument, type),
            },
            { kind: "sum", name: sum.name },
          );
        }
        const refused = "only a constructor or a table can be applied";
        if (!["var", "proj", "app"].includes(applied.kind)) throw error(refused);
        const table = lowerExpression(node.function, null, context);
        if (table.type.kind !== "table") throw error(refused);
        const { key, value, record, field } = tableOf(table.type);
        return result(
          {
            kind: "read",
            record,
            field,
            table: table.expression,
            key: argument(node.argument, number(key)),
          },
          value,
        );
      }
      case "proj": {
        const path: number[] = [];
        let base: ExportNode = node;
        while (base.kind === "proj") {
          path.unshift(base.side);
          base = nodeAt(base.target);
        }
        let current = lowerExpression(base.id, null, context);
        for (let used = 0; used < path.length; ) {
          if (current.type.kind !== "record") throw error("projection of a value that is no record");
          const { name } = current.type;
          const fields = recordFields(name);
          let position = 0;
          while (position < fields.length - 1 && path[used] === 1) {
            position += 1;
            used += 1;
          }
          if (position < fields.length - 1) {
            if (path[used] !== 0) throw error(`a part of record "${name}" is used`);
            used += 1;
          }
          const field = fields[position];
          if (field === undefined) throw error(`record "${name}" has no field ${position}`);
          current = {
            expression: {
              kind: "field",
              target: current.expression,
              record: name,
              field: field.name,
            },
            type: field.type,
          };
        }
        return result(current.expression, current.type);
      }
      case "pair": {
        if (expected?.kind !== "record") throw error("a pair is only supported as a record");
        let rest: number = node.id;
        const fields = recordFields(expected.name);
        const values = fields.map((field, position) => {
          if (position === fields.length - 1) return argument(rest, field.type);
          const pair = expectNode(node, rest, "pair");
          rest = pair.second;
          return argument(pair.first, field.type);
        });
        return result({ kind: "record", name: expected.name, fields: values }, expected);
      }
      case "lam": {
        if (expected?.kind !== "table") throw error("a function value is only supported as a table");
        const { empty, record, field } = tableOf(expected);
        const body = nodeAt(node.body);
        if (body.kind !== "ctor" || body.name !== empty) {
          throw error(
            `a constant table of "${record}.${field}" must give "${empty}" for every key`,
          );
        }
        return result({ kind: "empty", record, field }, expected);
      }
      case "num_nat": {
        if (expected?.kind !== "number" || expected.meaning !== "time") {
          const use = expected === null ? "an unknown type" : describe(expected);
          throw error(`a number is only supported as a time, not as ${use}`);
        }
        return result({ kind: "time", value: node.value }, expected);
      }
      case "add": {
        const step = nodeAt(node.right);
        if (step.kind !== "num_nat" || step.value !== 1) {
          throw error("only adding 1 to a time is supported");
        }
        const time = number("time");
        const operand = lowerExpression(node.left, null, context);
        if (!same(operand.type, time)) {
          throw error(`adding 1 to "${describe(operand.type)}" is not supported`);
        }
        return result({ kind: "successor", argument: operand.expression }, time);
      }
      case "mul":
        throw error("multiplication of natural numbers is not supported");
      case "elim_sum":
        return lowerMatch(node, expected, context);
      case "def":
      case "opaque":
        throw error(`a reference to "${node.name}" is not supported`);
      case "primitive":
        throw error(
          node.tag === "elim_nat"
            ? "recursion on natural numbers is not a declared operation"
            : `unsupported expression "${node.tag}"`,
        );
      default:
        throw error(`unsupported expression "${node.kind}"`);
    }
  };

  const lowerCall = (id: number, expected: Type | null, context: Context): Lowered | null => {
    for (const callable of restorable) {
      if (callable.definition.id >= context.limit) continue;
      const { signature } = callable;
      const fits =
        expected === null ||
        (signature === null ? expected.kind === "table" : same(signature.result, expected));
      if (!fits) continue;
      const found = restore.restore(callable.pattern, id);
      if (found === null) continue;
      reach(callable);

      const lowerOperand = (term: number | undefined, type: Type | null): Lowered => {
        if (term === undefined) throw new Error(`"${callable.name}" lacks an argument`);
        return lowerExpression(term, type, context);
      };
      if (signature !== null) {
        const values = signature.parameters.map((type, index) => {
          try {
            return lowerOperand(found[index], type).expression;
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            throw new Error(`argument ${index + 1} of "${callable.name}": ${message}`);
          }
        });
        return {
          expression: {
            kind: "call",
            callee: callable.name,
            arguments: values,
            result: signature.result,
          },
          type: signature.result,
        };
      }

      const updated = lowerOperand(found[0], expected);
      if (updated.type.kind !== "table") {
        throw lineError(nodeAt(id), `"${callable.name}" updates a value that is not a table`);
      }
      const { key, value } = tableOf(updated.type);
      return {
        expression: {
          kind: "call",
          callee: callable.name,
          arguments: [
            updated.expression,
            lowerOperand(found[1], number(key)).expression,
            lowerOperand(found[2], value).expression,
          ],
          result: updated.type,
        },
        type: updated.type,
      };
    }
    return null;
  };

  const bind = (
    lambda: NodeOf<"lam">,
    type: Type,
    scope: Scope,
    expression: Expression,
  ): Scope => {
    const key = expectNode(lambda, lambda.key, "key");
    if ((key.flags & 1) !== 0) throw lineError(key, "a value binder must not be implicit");
    const domain = resolveType(lambda.domain);
    const natural = type.kind === "number" && nodeAt(lambda.domain).kind === "nat";
    if (!natural && (domain === null || !same(domain, type))) {
      throw lineError(lambda, "lambda binds another type than the one it receives");
    }
    if (scope.has(lambda.key)) throw lineError(lambda, "binder key is bound twice");
    return new Map(scope).set(lambda.key, { expression, type });
  };

  const lowerMatch = (
    node: NodeOf<"elim_sum">,
    expected: Type | null,
    context: Context,
  ): Lowered => {
    const [first, ...others] = node.motives;
    if (first === undefined || others.length > 0) {
      throw lineError(node, "match must have exactly one motive");
    }
    const matched = sums.get(first.sum);
    if (matched === undefined) {
      const found = expectNode(node, first.sum, "sum");
      throw lineError(
        node,
        found.name === "decision"
          ? "a comparison of natural numbers is not a declared operation"
          : `matched type "${found.name}" is not supported`,
      );
    }
    const motive = expectNode(node, first.motive, "lam");
    if (motive.domain !== first.sum) {
      throw lineError(node, `motive does not take the matched type "${matched.name}"`);
    }
    const type = resolveType(motive.body);
    if (type === null || (expected !== null && !same(expected, type))) {
      const name = expected === null ? "a sum or record type" : describe(expected);
      throw lineError(motive, `motive must return "${name}"`);
    }
    const { length } = matched.constructors;
    if (node.methods.length !== length) {
      throw lineError(node, `match on "${matched.name}" must have ${length} methods`);
    }
    const target = lowerExpression(
      node.target,
      { kind: "sum", name: matched.name },
      context,
    ).expression;
    const branches = matched.constructors.map(({ node: constructor, argument }, index) => {
      const method = nodeAt(node.methods[index] ?? 0);
      const constructorName = constructor.name;
      if (argument === null) {
        return {
          constructorName,
          binding: null,
          body: lowerExpression(method.id, type, context).expression,
        };
      }
      if (method.kind !== "lam") {
        throw lineError(method, `method for "${constructorName}" must be a lambda`);
      }
      bindings += 1;
      const binding = bindings;
      const scope = bind(method, argument, context.scope, { kind: "binding", binding });
      const body = lowerExpression(method.body, type, { ...context, scope }).expression;
      return { constructorName, binding, body };
    });
    return {
      expression: { kind: "match", target, matched: matched.name, result: type, branches },
      type,
    };
  };

  const within = <T>(name: string, run: () => T): T => {
    try {
      return run();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`in "${name}": ${message}`);
    }
  };

  const values = new Map<number, Declaration>();
  const lowerFunction = (callable: Callable, signature: Signature): Declaration => {
    const { definition, name } = callable;
    let scope: Scope = new Map();
    let value = nodeAt(definition.value);
    for (const [index, type] of signature.parameters.entries()) {
      if (value.kind !== "lam") {
        throw lineError(value, `function "${name}" does not have one lambda per parameter`);
      }
      scope = bind(value, type, scope, { kind: "argument", index });
      value = nodeAt(value.body);
    }
    const context = { scope, limit: definition.id };
    const body = lowerExpression(value.id, signature.result, context).expression;
    return { kind: "function", name, ...signature, body };
  };

  for (const { name, naturals } of representation.generated) {
    const definition = definitions.find((candidate) => candidate.name === name);
    if (definition === undefined) continue;
    const callable = callables.find((candidate) => candidate.name === name);
    if (callable !== undefined) {
      reach(callable);
      continue;
    }
    within(name, () => {
      const type = resolveType(nodeAt(definition.type).id);
      if (type === null || naturals.length > 0) {
        throw lineError(definition, `constant "${name}" has a type that is not supported`);
      }
      const context = { scope: new Map(), limit: definition.id };
      const value = lowerExpression(definition.value, type, context).expression;
      values.set(definition.id, { kind: "constant", name, type, value });
    });
  }

  for (let next = pending.shift(); next !== undefined; next = pending.shift()) {
    const { signature, definition, name } = next;
    if (signature === null) continue;
    values.set(definition.id, within(name, () => lowerFunction(next, signature)));
  }

  for (const { definition, name, primitive, signature } of callables) {
    if (primitive === null) continue;
    const { operation } = primitive;
    const result = signature?.result ?? null;
    values.set(definition.id, { kind: "primitive", name, operation, result });
  }

  const types = new Map<number, Declaration>();
  for (const [id, sum] of sums) {
    types.set(id, {
      kind: "type",
      name: sum.name,
      constructors: sum.constructors.map(({ node, argument }) => ({ name: node.name, argument })),
    });
  }
  for (const definition of recordDefinitions) {
    const { name } = definition;
    types.set(definition.id, { kind: "record", name, fields: recordFields(name) });
  }

  const declarations = [...types, ...values]
    .sort(([left], [right]) => left - right)
    .map(([, declaration]) => declaration);
  return { declarations, tables };
};

export const lowerStandalone = (nodes: readonly ExportNode[]): Program =>
  lower(
    nodes,
    [],
    standalone(nodes.flatMap((node) => (node.kind === "def" ? [node.name] : []))),
  );
