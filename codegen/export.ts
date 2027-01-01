export type ExportNode = {
  readonly id: number;
  readonly line: number;
  readonly text: string;
} & (
  | { readonly kind: "lconst"; readonly value: number }
  | { readonly kind: "univ"; readonly level: number }
  | { readonly kind: "sum"; readonly params: number; readonly type: number; readonly name: string }
  | { readonly kind: "ctor"; readonly sum: number; readonly type: number; readonly name: string }
  | {
      readonly kind: "sumgroup";
      readonly sums: readonly number[];
      readonly constructors: readonly number[];
    }
  | { readonly kind: "key"; readonly flags: 0 | 2 }
  | { readonly kind: "pi"; readonly key: number; readonly domain: number; readonly codomain: number }
  | { readonly kind: "var"; readonly key: number }
  | { readonly kind: "app"; readonly function: number; readonly argument: number }
  | { readonly kind: "lam"; readonly key: number; readonly domain: number; readonly body: number }
  | {
      readonly kind: "elim_sum";
      readonly target: number;
      readonly motives: readonly { readonly sum: number; readonly motive: number }[];
      readonly methods: readonly number[];
    }
  | { readonly kind: "def"; readonly type: number; readonly value: number; readonly name: string }
);

const HEADER = "lyren export 1";
const DECIMAL = /^(0|[1-9][0-9]*)$/;

const NATURALS = "natural numbers are not supported";
const RECORDS = "records and pairs are not supported";

const HINTS: ReadonlyMap<string, string> = new Map([
  ["nat", NATURALS],
  ["num_nat", NATURALS],
  ["elim_nat", NATURALS],
  ["sigma", RECORDS],
  ["pair", RECORDS],
  ["proj", RECORDS],
]);

export const lineError = (
  located: { readonly line: number; readonly text: string },
  message: string,
): Error => new Error(`line ${located.line}: ${message} in "${located.text}"`);

const parseNode = (id: number, line: number, text: string): ExportNode => {
  const [kind = "", ...args] = text.split(" ");
  const error = (message: string): Error => lineError({ line, text }, message);
  let used = 0;
  const token = (): string => {
    const value = args[used];
    if (value === undefined || value === "") throw error("wrong number of arguments");
    used += 1;
    return value;
  };
  const integer = (): number => {
    const digits = token();
    const value = Number(digits);
    if (!DECIMAL.test(digits) || !Number.isSafeInteger(value)) {
      throw error(`"${digits}" is not a decimal integer`);
    }
    return value;
  };
  const reference = (): number => {
    const value = integer();
    if (value < 1 || value >= id) throw error(`reference ${value} is not an earlier node`);
    return value;
  };
  const list = <T>(read: () => T): readonly T[] => {
    const length = integer();
    if (length > args.length - used) throw error("wrong number of arguments");
    return Array.from({ length }, read);
  };
  const base = { id, line, text };

  const parse = (): ExportNode => {
    switch (kind) {
      case "lconst":
        return { ...base, kind, value: integer() };
      case "univ":
        return { ...base, kind, level: reference() };
      case "sum":
        return { ...base, kind, params: integer(), type: reference(), name: token() };
      case "ctor":
        return { ...base, kind, sum: reference(), type: reference(), name: token() };
      case "sumgroup":
        return { ...base, kind, sums: list(reference), constructors: list(reference) };
      case "key": {
        const flags = integer();
        if ((flags !== 0 && flags !== 2) || used !== args.length) {
          throw error(
            "unsupported binder key, implicit arguments and type parameters are not supported",
          );
        }
        return { ...base, kind, flags };
      }
      case "pi":
        return { ...base, kind, key: reference(), domain: reference(), codomain: reference() };
      case "var":
        return { ...base, kind, key: reference() };
      case "app":
        return { ...base, kind, function: reference(), argument: reference() };
      case "lam":
        return { ...base, kind, key: reference(), domain: reference(), body: reference() };
      case "elim_sum":
        return {
          ...base,
          kind,
          target: reference(),
          motives: list(() => ({ sum: reference(), motive: reference() })),
          methods: list(reference),
        };
      case "def":
        return { ...base, kind, type: reference(), value: reference(), name: token() };
      default: {
        const hint = HINTS.get(kind);
        throw error(`unsupported node "${kind}"${hint === undefined ? "" : `, ${hint}`}`);
      }
    }
  };

  const node = parse();
  if (used !== args.length) throw error("wrong number of arguments");
  return node;
};

export const parseExport = (source: string): readonly ExportNode[] => {
  const lines = source.split("\n");
  if (lines[0] !== HEADER) {
    throw new Error(`line 1: expected header "${HEADER}" but found "${lines[0] ?? ""}"`);
  }

  const nodes: ExportNode[] = [];
  for (let index = 1; index < lines.length; index += 1) {
    const text = lines[index] ?? "";
    const line = index + 1;
    if (text === "" && index === lines.length - 1) break;
    if (text !== "end" && !text.startsWith("end ")) {
      nodes.push(parseNode(nodes.length + 1, line, text));
      continue;
    }

    const declarations = nodes.filter((node) => node.kind === "def" || node.kind === "sumgroup");
    const expected = `end ${nodes.length} ${declarations.length}`;
    if (text !== expected) throw lineError({ line, text }, `expected "${expected}"`);
    if (lines.length !== index + 2 || lines[index + 1] !== "") {
      throw lineError({ line, text }, "expected exactly one newline after the end line");
    }
    return nodes;
  }
  throw new Error(`line ${lines.length}: truncated export, missing end line`);
};
