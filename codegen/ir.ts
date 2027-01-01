import type { Meaning, Operation } from "./representation.ts";

export type Type =
  | { readonly kind: "sum"; readonly name: string }
  | { readonly kind: "record"; readonly name: string }
  | { readonly kind: "number"; readonly meaning: Meaning }
  | { readonly kind: "table"; readonly record: string; readonly field: string };

export type Constructor = {
  readonly name: string;
  readonly argument: Type | null;
};

export type SumType = {
  readonly name: string;
  readonly constructors: readonly Constructor[];
};

export type RecordType = {
  readonly name: string;
  readonly fields: readonly { readonly name: string; readonly type: Type }[];
};

export type Table = {
  readonly record: string;
  readonly field: string;
  readonly key: Meaning;
  readonly value: Type;
  readonly empty: string;
};

export type Branch = {
  readonly constructorName: string;
  readonly binding: number | null;
  readonly body: Expression;
};

export type Expression =
  | { readonly kind: "argument"; readonly index: number }
  | { readonly kind: "binding"; readonly binding: number }
  | { readonly kind: "constructor"; readonly name: string }
  | {
      readonly kind: "application";
      readonly constructorName: string;
      readonly argument: Expression;
    }
  | {
      readonly kind: "match";
      readonly target: Expression;
      readonly matched: string;
      readonly result: Type;
      readonly branches: readonly Branch[];
    }
  | {
      readonly kind: "call";
      readonly callee: string;
      readonly arguments: readonly Expression[];
      readonly result: Type;
    }
  | { readonly kind: "record"; readonly name: string; readonly fields: readonly Expression[] }
  | {
      readonly kind: "field";
      readonly target: Expression;
      readonly record: string;
      readonly field: string;
    }
  | {
      readonly kind: "read";
      readonly record: string;
      readonly field: string;
      readonly table: Expression;
      readonly key: Expression;
    }
  | { readonly kind: "empty"; readonly record: string; readonly field: string }
  | { readonly kind: "time"; readonly value: number }
  | { readonly kind: "successor"; readonly argument: Expression };

export type FunctionDefinition = {
  readonly name: string;
  readonly parameters: readonly Type[];
  readonly result: Type;
  readonly body: Expression;
};

export type Constant = {
  readonly name: string;
  readonly type: Type;
  readonly value: Expression;
};

export type Primitive = {
  readonly name: string;
  readonly operation: Operation;
  readonly result: Type | null;
};

export type Declaration =
  | ({ readonly kind: "type" } & SumType)
  | ({ readonly kind: "record" } & RecordType)
  | ({ readonly kind: "primitive" } & Primitive)
  | ({ readonly kind: "function" } & FunctionDefinition)
  | ({ readonly kind: "constant" } & Constant);

export type Program = {
  readonly declarations: readonly Declaration[];
  readonly tables: readonly Table[];
};
