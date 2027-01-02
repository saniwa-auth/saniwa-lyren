import { readFileSync, realpathSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const USAGE = "usage: node codegen/mutate-readback.ts MUTATION READBACK";

export type Mutation =
  | { readonly kind: "replace"; readonly declaration: string; readonly from: string; readonly to: string }
  | { readonly kind: "drop"; readonly declarations: readonly string[] };

type Span = { readonly start: number; readonly end: number };

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const only = <Value>(found: readonly Value[], what: string): Value => {
  const [value] = found;
  if (value === undefined || found.length > 1) throw new Error(`${what} is found ${found.length} times, not once`);
  return value;
};

const spanOf = (source: string, name: string): Span => {
  const heads = [...source.matchAll(new RegExp(`^let \\{pub\\} ${escaped(name)}(?= )`, "gm"))];
  const start = only(heads, `the declaration "${name}"`).index;
  const next = source.indexOf("\nlet ", start);
  return { start, end: next === -1 ? source.length : next + 1 };
};

// The generator numbers the bound variables through the whole module, so {b} stands for any of them.
const BOUND = /\{([a-z]+)\}/g;

const patternOf = (from: string): RegExp => {
  const seen = new Set<string>();
  const pattern = from.split(BOUND).map((part, index) => {
    if (index % 2 === 0) return escaped(part);
    if (seen.has(part)) return `\\k<${part}>(?!\\d)`;
    seen.add(part);
    return `(?<${part}>b\\d+)`;
  });
  return new RegExp(pattern.join(""), "g");
};

const replaced = (source: string, { declaration, from, to }: Extract<Mutation, { kind: "replace" }>): string => {
  const { start, end } = spanOf(source, declaration);
  const text = source.slice(start, end);
  const found = only([...text.matchAll(patternOf(from))], `the expression to change in "${declaration}"`);
  const written = to.replace(BOUND, (_, name: string) => {
    const bound = found.groups?.[name];
    if (bound === undefined) throw new Error(`"{${name}}" is not in the expression to change`);
    return bound;
  });
  const at = start + found.index;
  return source.slice(0, at) + written + source.slice(at + found[0].length);
};

const dropped = (source: string, name: string): string => {
  const { start, end } = spanOf(source, name);
  return source.slice(0, start) + source.slice(end);
};

export const mutate = (source: string, mutation: Mutation): string => {
  const mutated =
    mutation.kind === "replace" ? replaced(source, mutation) : mutation.declarations.reduce(dropped, source);
  if (mutated === source) throw new Error("the mutation changes nothing");
  return mutated;
};

const isText = (value: unknown): value is string => typeof value === "string" && value !== "";

export const parseMutation = (json: string): Mutation => {
  const { kind, declaration, declarations, from, to } = JSON.parse(json) as Record<string, unknown>;
  if (kind === "replace" && isText(declaration) && isText(from) && isText(to)) return { kind, declaration, from, to };
  if (kind === "drop" && Array.isArray(declarations) && declarations.length > 0 && declarations.every(isText)) {
    return { kind, declarations };
  }
  throw new Error("the mutation has an unknown form");
};

const main = (args: readonly string[]): void => {
  const [mutation, readback, ...rest] = args;
  if (mutation === undefined || readback === undefined || rest.length > 0) throw new Error(USAGE);
  writeFileSync(readback, mutate(readFileSync(readback, "utf8"), parseMutation(readFileSync(mutation, "utf8"))));
};

// Node resolves symbolic links in import.meta.url, but not in the argument.
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main(process.argv.slice(2));
}
