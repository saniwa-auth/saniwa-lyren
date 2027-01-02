export type Datum =
  | { readonly kind: "natural"; readonly value: number }
  | { readonly kind: "constructor"; readonly name: string; readonly argument: Datum | null }
  | { readonly kind: "record"; readonly fields: ReadonlyMap<string, Datum> }
  | { readonly kind: "table"; readonly entries: readonly (readonly [number, Datum])[] }
  | { readonly kind: "constant"; readonly name: string };

export const natural = (value: number): Datum => ({ kind: "natural", value });

export const tagged = (name: string, argument: Datum | null = null): Datum => ({
  kind: "constructor",
  name,
  argument,
});

export const record = (fields: Readonly<Record<string, Datum>>): Datum => ({
  kind: "record",
  fields: new Map(Object.entries(fields)),
});

export const table = (entries: readonly (readonly [number, Datum])[]): Datum => ({
  kind: "table",
  entries,
});

export const constantNamed = (name: string): Datum => ({ kind: "constant", name });

export const fieldOf = (datum: Datum, name: string): Datum => {
  const found = datum.kind === "record" ? datum.fields.get(name) : undefined;
  if (found === undefined) throw new Error(`a case value has no field "${name}"`);
  return found;
};

export const PROBES: readonly number[] = [1, 2, 3, 4];

const DIGITS = [5, 9, 1, 7, 3, 8, 0, 6, 2, 4];

export const IDENTIFIERS: readonly string[] = DIGITS.map((digit) => `id-${digit}`);

export const identifier = (number: number): string => {
  const text = IDENTIFIERS[number];
  if (text === undefined) throw new Error(`no identifier for ${number}`);
  return text;
};

export const numberOf = (text: string): number => {
  const number = IDENTIFIERS.indexOf(text);
  if (number < 0) throw new Error(`"${text}" is not an identifier made by the cases`);
  return number;
};
