import { lineError, type ExportNode } from "./export.ts";
import type { Declaration, Expression, Program } from "./ir.ts";

const NAME = /^[a-z][a-z0-9_]*$/;

type Kind = ExportNode["kind"];
type NodeOf<K extends Kind> = Extract<ExportNode, { readonly kind: K }>;

type Sum = {
  readonly name: string;
  readonly constructors: readonly NodeOf<"ctor">[];
};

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
  const sumOfConstructor = new Map<number, number>();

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
      const constructor = expectNode(group, id, "ctor");
      const { name } = constructor;
      if (sumOfConstructor.has(id)) {
        throw lineError(group, `constructor "${name}" is listed more than once`);
      }
      if (constructor.sum !== sum.id) {
        throw lineError(constructor, `constructor "${name}" belongs to another sum`);
      }
      if (constructor.type !== sum.id) {
        throw lineError(
          constructor,
          nodeAt(constructor.type).kind === "pi"
            ? `constructor "${name}" takes an argument`
            : `constructor "${name}" does not have its sum as type`,
        );
      }
      sumOfConstructor.set(id, sum.id);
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
    if (sum === undefined) throw lineError(from, `${role} is not an enumeration`);
    return sum;
  };

  const explicitKey = (from: ExportNode, id: number): number => {
    const key = expectNode(from, id, "key");
    if (key.flags !== 0) throw lineError(key, "a parameter binder must have flags 0");
    return key.id;
  };

  const lowerFunction = (definition: NodeOf<"def">): Declaration => {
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
    if (parameterSums.length === 0) {
      throw lineError(definition, `function "${name}" has no parameters`);
    }

    const scope = new Map<number, number>();
    let value = nodeAt(definition.value);
    for (const [index, domain] of parameterSums.entries()) {
      if (value.kind !== "lam") {
        throw lineError(value, `function "${name}" does not have one lambda per parameter`);
      }
      const key = explicitKey(value, value.key);
      if (value.domain !== domain) {
        throw lineError(value, `lambda domain differs from the parameter type of "${name}"`);
      }
      if (scope.has(key)) throw lineError(value, "binder key is bound twice");
      scope.set(key, index);
      value = nodeAt(value.body);
    }

    const parameterOf = (node: NodeOf<"var">): { index: number; sum: number } => {
      const index = scope.get(node.key);
      const sum = index === undefined ? undefined : parameterSums[index];
      if (index === undefined || sum === undefined) {
        throw lineError(node, "variable is not a bound parameter");
      }
      return { index, sum };
    };

    const lowerExpression = (node: ExportNode, expected: number): Expression => {
      const expectedName = sumAt(node, expected, "expected type").name;
      switch (node.kind) {
        case "var": {
          const parameter = parameterOf(node);
          if (parameter.sum !== expected) {
            throw lineError(node, `type mismatch, expected "${expectedName}"`);
          }
          return { kind: "argument", index: parameter.index };
        }
        case "ctor": {
          if (sumOfConstructor.get(node.id) !== expected) {
            throw lineError(node, `constructor "${node.name}" is not of type "${expectedName}"`);
          }
          return { kind: "constructor", name: node.name };
        }
        case "elim_sum": {
          const [first, ...others] = node.motives;
          if (first === undefined || others.length > 0) {
            throw lineError(node, "match must have exactly one motive");
          }
          const target = nodeAt(node.target);
          if (target.kind !== "var") throw lineError(node, "match on a computed value");
          const parameter = parameterOf(target);
          const matched = sumAt(node, parameter.sum, "matched type");
          const motive = expectNode(node, first.motive, "lam");
          expectNode(motive, motive.key, "key");
          if (first.sum !== parameter.sum || motive.domain !== parameter.sum) {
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
            argument: parameter.index,
            enumeration: matched.name,
            branches: node.methods.map((method, index) => {
              const constructor = matched.constructors[index];
              if (constructor === undefined) {
                throw lineError(node, `"${matched.name}" has no constructor ${index}`);
              }
              return {
                constructorName: constructor.name,
                body: lowerExpression(nodeAt(method), expected),
              };
            }),
          };
        }
        default:
          throw lineError(node, `unsupported expression "${node.kind}"`);
      }
    };

    return {
      kind: "function",
      name,
      parameters: parameterSums.map((id) => sumAt(definition, id, "parameter type").name),
      result,
      body: lowerExpression(value, resultSum),
    };
  };

  for (const node of nodes) {
    if (node.kind === "sumgroup") collectSum(node);
  }
  for (const node of nodes) {
    if (node.kind === "sum" && !sums.has(node.id)) {
      throw lineError(node, `sum "${node.name}" is not in any sumgroup`);
    }
    if (node.kind === "ctor" && !sumOfConstructor.has(node.id)) {
      throw lineError(node, `constructor "${node.name}" is not in any sumgroup`);
    }
  }

  return nodes.flatMap((node): readonly Declaration[] => {
    if (node.kind === "def") return [lowerFunction(node)];
    if (node.kind !== "sumgroup") return [];
    return node.sums.map((id) => {
      const sum = sumAt(node, id, "sum");
      return {
        kind: "enumeration",
        name: declareName(nodeAt(id), sum.name),
        constructors: sum.constructors.map((constructor) =>
          declareName(constructor, constructor.name),
        ),
      };
    });
  });
};
