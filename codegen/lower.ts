import { lineError, type ExportNode } from "./export.ts";
import type { Declaration, Expression, Program } from "./ir.ts";

const NAME = /^[a-z][a-z0-9_]*$/;

type Kind = ExportNode["kind"];
type NodeOf<K extends Kind> = Extract<ExportNode, { readonly kind: K }>;

type Constructor = {
  readonly node: NodeOf<"ctor">;
  readonly sum: number;
  readonly argument: number | null;
};

type Sum = {
  readonly name: string;
  readonly constructors: readonly Constructor[];
};

type Scope = ReadonlyMap<number, { readonly expression: Expression; readonly sum: number }>;

const isKind = <K extends Kind>(node: ExportNode, kind: K): node is NodeOf<K> => node.kind === kind;

export const lower = (nodes: readonly ExportNode[]): Program => {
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

  const sums = new Map<number, Sum>();
  const constructorsById = new Map<number, Constructor>();

  const argumentOf = (constructor: NodeOf<"ctor">): number | null => {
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
    const domain = nodeAt(type.domain);
    if (domain.kind === "pi") throw error("takes a function, which is not supported");
    if (!sums.has(domain.id)) {
      throw error("takes a type that is not a supported sum type declared earlier");
    }
    return domain.id;
  };

  const collectSum = (group: NodeOf<"sumgroup">): void => {
    const [sumId, ...others] = group.sums;
    if (sumId === undefined || others.length > 0) {
      throw lineError(group, "mutual or empty sum groups are not supported");
    }
    const sum = expectNode(group, sumId, "sum");
    if (sums.has(sum.id)) throw lineError(group, `sum "${sum.name}" is in more than one sumgroup`);
    if (sum.params !== 0) throw lineError(sum, `sum "${sum.name}" has parameters`);
    const universe = expectNode(sum, sum.type, "univ");
    expectNode(universe, universe.level, "lconst");
    if (group.constructors.length === 0) {
      throw lineError(group, `sum "${sum.name}" has no constructors`);
    }

    const constructors = group.constructors.map((id) => {
      const node = expectNode(group, id, "ctor");
      if (constructorsById.has(id)) {
        throw lineError(group, `constructor "${node.name}" is listed more than once`);
      }
      if (node.sum !== sum.id) {
        throw lineError(node, `constructor "${node.name}" belongs to another sum`);
      }
      const constructor = { node, sum: sum.id, argument: argumentOf(node) };
      constructorsById.set(id, constructor);
      return constructor;
    });
    sums.set(sum.id, { name: sum.name, constructors });
  };

  const names = new Set<string>();

  const declareName = (node: ExportNode, name: string): string => {
    if (!NAME.test(name)) throw lineError(node, `invalid name "${name}"`);
    if (names.has(name)) throw lineError(node, `duplicate name "${name}"`);
    names.add(name);
    return name;
  };

  const sumAt = (from: ExportNode, id: number, role: string): Sum => {
    const sum = sums.get(id);
    if (sum === undefined) throw lineError(from, `${role} is not a sum type`);
    return sum;
  };

  const explicitKey = (from: ExportNode, id: number): number => {
    const key = expectNode(from, id, "key");
    if (key.flags !== 0) throw lineError(key, "a value binder must have flags 0");
    return key.id;
  };

  const bind = (
    lambda: NodeOf<"lam">,
    sum: number,
    scope: Scope,
    expression: (key: number) => Expression,
  ): { readonly key: number; readonly scope: Scope } => {
    const key = explicitKey(lambda, lambda.key);
    if (lambda.domain !== sum) {
      throw lineError(lambda, "lambda binds another type than the one it receives");
    }
    if (scope.has(key)) throw lineError(lambda, "binder key is bound twice");
    return { key, scope: new Map(scope).set(key, { expression: expression(key), sum }) };
  };

  const lowerExpression = (node: ExportNode, expected: number, scope: Scope): Expression => {
    const expectedName = sumAt(node, expected, "expected type").name;

    const constructorAt = (ctor: NodeOf<"ctor">): Constructor => {
      const constructor = constructorsById.get(ctor.id);
      if (constructor === undefined || constructor.sum !== expected) {
        throw lineError(node, `constructor "${ctor.name}" is not of type "${expectedName}"`);
      }
      return constructor;
    };

    switch (node.kind) {
      case "var": {
        const bound = scope.get(node.key);
        if (bound === undefined) throw lineError(node, "variable is not bound");
        if (bound.sum !== expected) {
          throw lineError(node, `type mismatch, expected "${expectedName}"`);
        }
        return bound.expression;
      }
      case "ctor": {
        if (constructorAt(node).argument !== null) {
          throw lineError(node, `constructor "${node.name}" is used without its argument`);
        }
        return { kind: "constructor", name: node.name };
      }
      case "app": {
        const applied = nodeAt(node.function);
        if (applied.kind !== "ctor") throw lineError(node, "only a constructor can be applied");
        const { argument } = constructorAt(applied);
        if (argument === null) {
          throw lineError(node, `constructor "${applied.name}" takes no argument`);
        }
        return {
          kind: "application",
          constructorName: applied.name,
          argument: lowerExpression(nodeAt(node.argument), argument, scope),
        };
      }
      case "elim_sum": {
        const [first, ...others] = node.motives;
        if (first === undefined || others.length > 0) {
          throw lineError(node, "match must have exactly one motive");
        }
        const matched = sumAt(node, first.sum, "matched type");
        const motive = expectNode(node, first.motive, "lam");
        expectNode(motive, motive.key, "key");
        if (motive.domain !== first.sum) {
          throw lineError(node, `motive does not take the matched type "${matched.name}"`);
        }
        if (motive.body !== expected) {
          throw lineError(motive, `motive must return "${expectedName}"`);
        }
        const { length } = matched.constructors;
        if (node.methods.length !== length) {
          throw lineError(node, `match on "${matched.name}" must have ${length} methods`);
        }
        return {
          kind: "match",
          target: lowerExpression(nodeAt(node.target), first.sum, scope),
          matched: matched.name,
          branches: node.methods.map((id, index) => {
            const constructor = matched.constructors[index];
            if (constructor === undefined) {
              throw lineError(node, `"${matched.name}" has no constructor ${index}`);
            }
            const { argument } = constructor;
            const constructorName = constructor.node.name;
            const method = nodeAt(id);
            if (argument === null) {
              return {
                constructorName,
                binding: null,
                body: lowerExpression(method, expected, scope),
              };
            }
            if (method.kind !== "lam") {
              throw lineError(method, `method for "${constructorName}" must be a lambda`);
            }
            const inner = bind(method, argument, scope, (key) => ({
              kind: "binding",
              binding: key,
            }));
            return {
              constructorName,
              binding: inner.key,
              body: lowerExpression(nodeAt(method.body), expected, inner.scope),
            };
          }),
        };
      }
      default:
        throw lineError(node, `unsupported expression "${node.kind}"`);
    }
  };

  const lowerDefinition = (definition: NodeOf<"def">): Declaration => {
    const name = declareName(definition, definition.name);

    const parameterSums: number[] = [];
    let type = nodeAt(definition.type);
    while (type.kind === "pi") {
      explicitKey(type, type.key);
      sumAt(type, type.domain, "parameter type");
      parameterSums.push(type.domain);
      type = nodeAt(type.codomain);
    }
    const resultSum = type.id;
    const result = sumAt(definition, resultSum, "result type").name;

    let scope: Scope = new Map();
    let value = nodeAt(definition.value);
    for (const [index, domain] of parameterSums.entries()) {
      if (value.kind !== "lam") {
        throw lineError(value, `function "${name}" does not have one lambda per parameter`);
      }
      scope = bind(value, domain, scope, () => ({ kind: "argument", index })).scope;
      value = nodeAt(value.body);
    }

    const body = lowerExpression(value, resultSum, scope);
    if (parameterSums.length === 0) {
      return { kind: "constant", name, type: result, value: body };
    }
    const parameters = parameterSums.map((id) => sumAt(definition, id, "parameter type").name);
    return { kind: "function", name, parameters, result, body };
  };

  for (const node of nodes) {
    if (node.kind === "sumgroup") collectSum(node);
  }
  for (const node of nodes) {
    if (node.kind === "sum" && !sums.has(node.id)) {
      throw lineError(node, `sum "${node.name}" is not in any sumgroup`);
    }
    if (node.kind === "ctor" && !constructorsById.has(node.id)) {
      throw lineError(node, `constructor "${node.name}" is not in any sumgroup`);
    }
  }

  return nodes.flatMap((node): readonly Declaration[] => {
    if (node.kind === "def") return [lowerDefinition(node)];
    if (node.kind !== "sumgroup") return [];
    return node.sums.map((id) => {
      const sum = sumAt(node, id, "sum");
      return {
        kind: "type",
        name: declareName(nodeAt(id), sum.name),
        constructors: sum.constructors.map((constructor) => ({
          name: declareName(constructor.node, constructor.node.name),
          argument:
            constructor.argument === null
              ? null
              : sumAt(constructor.node, constructor.argument, "argument type").name,
        })),
      };
    });
  });
};
