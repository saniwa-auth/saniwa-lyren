import type { ExportNode } from "./export.ts";

export type Pattern = {
  readonly body: number;
  readonly typeHoles: readonly number[];
  readonly lambdaHoles: readonly number[];
  readonly appliedHoles: readonly number[];
  readonly size: number;
};

type Environment = {
  readonly holes: ReadonlyMap<number, number>;
  readonly bound: ReadonlyMap<number, number>;
};

type Pair = readonly [number, number];

const NONE: ReadonlySet<number> = new Set();

export const restorer = (nodeAt: (id: number) => ExportNode) => {
  const free = new Map<number, ReadonlySet<number>>();
  const sizes = new Map<number, number>();

  const childrenOf = (node: ExportNode): readonly number[] => {
    switch (node.kind) {
      case "univ":
        return [node.level];
      case "pi":
      case "sigma":
        return [node.domain, node.codomain];
      case "lam":
        return [node.domain, node.body];
      case "app":
        return [node.function, node.argument];
      case "pair":
        return [node.first, node.second, node.type];
      case "proj":
        return [node.target];
      case "add":
      case "mul":
        return [node.left, node.right];
      case "elim_sum":
        return [node.target, ...node.motives.map(({ motive }) => motive), ...node.methods];
      case "primitive":
        return node.references.filter((reference) => reference !== 0);
      default:
        return [];
    }
  };

  const freeKeys = (id: number): ReadonlySet<number> => {
    const known = free.get(id);
    if (known !== undefined) return known;
    const node = nodeAt(id);
    let keys: ReadonlySet<number> = NONE;
    if (node.kind === "var") keys = new Set([node.key]);
    else if (node.kind === "pi" || node.kind === "sigma" || node.kind === "lam") {
      const [domain = 0, inner = 0] = childrenOf(node);
      const body = [...freeKeys(inner)].filter((key) => key !== node.key);
      keys = new Set([...freeKeys(domain), ...body]);
    } else {
      const all = childrenOf(node).flatMap((child) => [...freeKeys(child)]);
      const binders = node.kind === "primitive" ? node.binders : [];
      keys = new Set(all.filter((key) => !binders.includes(key)));
    }
    free.set(id, keys);
    return keys;
  };

  const sizeOf = (id: number): number => {
    const known = sizes.get(id);
    if (known !== undefined) return known;
    const size = childrenOf(nodeAt(id)).reduce((total, child) => total + sizeOf(child), 1);
    sizes.set(id, size);
    return size;
  };

  const matching = (holeKeys: ReadonlySet<number>) => {
    const all = (pairs: readonly Pair[], environment: Environment): Environment | null => {
      let current = environment;
      for (const [pattern, term] of pairs) {
        const next = match(pattern, term, current);
        if (next === null) return null;
        current = next;
      }
      return current;
    };

    const scoped = (
      patternKey: number,
      termKey: number,
      pattern: number,
      term: number,
      environment: Environment,
    ): Environment | null => {
      const bound = new Map(environment.bound).set(patternKey, termKey);
      const found = match(pattern, term, { holes: environment.holes, bound });
      return found === null ? null : { holes: found.holes, bound: environment.bound };
    };

    const variable = (key: number, term: number, environment: Environment): Environment | null => {
      if (!holeKeys.has(key)) {
        const node = nodeAt(term);
        const expected = environment.bound.get(key) ?? key;
        return node.kind === "var" && node.key === expected ? environment : null;
      }
      const known = environment.holes.get(key);
      if (known !== undefined) return alphaEqual(known, term) ? environment : null;
      const keys = freeKeys(term);
      if ([...environment.bound.values()].some((inner) => keys.has(inner))) return null;
      return { holes: new Map(environment.holes).set(key, term), bound: environment.bound };
    };

    const match = (pattern: number, term: number, environment: Environment): Environment | null => {
      if (pattern === term && freeKeys(pattern).size === 0) return environment;
      const p = nodeAt(pattern);
      if (p.kind === "var") return variable(p.key, term, environment);

      const t = nodeAt(term);
      switch (p.kind) {
        case "lconst":
        case "num_nat":
          return t.kind === p.kind && t.value === p.value ? environment : null;
        case "nat":
          return t.kind === p.kind ? environment : null;
        case "key":
          return t.kind === p.kind && t.flags === p.flags ? environment : null;
        case "univ":
          return t.kind === p.kind ? match(p.level, t.level, environment) : null;
        case "pi":
        case "sigma": {
          if (t.kind !== p.kind) return null;
          const domain = match(p.domain, t.domain, environment);
          return domain && scoped(p.key, t.key, p.codomain, t.codomain, domain);
        }
        case "lam": {
          if (t.kind !== p.kind) return null;
          const domain = match(p.domain, t.domain, environment);
          return domain && scoped(p.key, t.key, p.body, t.body, domain);
        }
        case "app":
          if (t.kind !== p.kind) return null;
          return all(
            [
              [p.function, t.function],
              [p.argument, t.argument],
            ],
            environment,
          );
        case "pair":
          if (t.kind !== p.kind) return null;
          return all(
            [
              [p.first, t.first],
              [p.second, t.second],
              [p.type, t.type],
            ],
            environment,
          );
        case "proj":
          if (t.kind !== p.kind || t.side !== p.side) return null;
          return match(p.target, t.target, environment);
        case "add":
        case "mul":
          if (t.kind !== p.kind) return null;
          return all(
            [
              [p.left, t.left],
              [p.right, t.right],
            ],
            environment,
          );
        case "elim_sum": {
          if (t.kind !== p.kind || t.methods.length !== p.methods.length) return null;
          const [motive] = p.motives;
          const [other] = t.motives;
          if (motive === undefined || other?.sum !== motive.sum) return null;
          if (t.motives.length !== p.motives.length) return null;
          return all(
            [
              [p.target, t.target],
              [motive.motive, other.motive],
              ...p.methods.map((method, index): Pair => [method, t.methods[index] ?? 0]),
            ],
            environment,
          );
        }
        case "primitive": {
          if (t.kind !== p.kind || t.tag !== p.tag) return null;
          if (t.literals.join() !== p.literals.join()) return null;
          const bound = new Map(environment.bound);
          for (const [index, key] of p.binders.entries()) {
            const other = t.binders[index];
            if (other === undefined || (bound.get(key) ?? other) !== other) return null;
            bound.set(key, other);
          }
          const pairs: Pair[] = [];
          for (const [index, reference] of p.references.entries()) {
            const other = t.references[index] ?? 0;
            if ((reference === 0) !== (other === 0)) return null;
            if (reference !== 0) pairs.push([reference, other]);
          }
          const found = all(pairs, { holes: environment.holes, bound });
          return found === null ? null : { holes: found.holes, bound: environment.bound };
        }
        default:
          return pattern === term ? environment : null;
      }
    };

    return match;
  };

  const empty: Environment = { holes: new Map(), bound: new Map() };

  const alphaEqual = (left: number, right: number): boolean =>
    matching(NONE)(left, right, empty) !== null;

  const restore = (pattern: Pattern, term: number): readonly number[] | null => {
    const applied = new Map<number, number>();
    let head = term;
    for (const hole of [...pattern.appliedHoles].reverse()) {
      const node = nodeAt(head);
      if (node.kind !== "app") return null;
      applied.set(hole, node.argument);
      head = node.function;
    }
    const parameters = [...pattern.lambdaHoles, ...pattern.appliedHoles];
    const holes = new Set([...pattern.typeHoles, ...parameters]);
    const found = matching(holes)(pattern.body, head, { holes: applied, bound: new Map() });
    if (found === null) return null;
    const values = parameters.flatMap((hole) => {
      const value = found.holes.get(hole);
      return value === undefined ? [] : [value];
    });
    return values.length === parameters.length ? values : null;
  };

  return { restore, sizeOf };
};
