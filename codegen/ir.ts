export type Constructor = {
  readonly name: string;
  readonly argument: string | null;
};

export type SumType = {
  readonly name: string;
  readonly constructors: readonly Constructor[];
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
      readonly branches: readonly Branch[];
    };

export type FunctionDefinition = {
  readonly name: string;
  readonly parameters: readonly string[];
  readonly result: string;
  readonly body: Expression;
};

export type Constant = {
  readonly name: string;
  readonly type: string;
  readonly value: Expression;
};

export type Declaration =
  | ({ readonly kind: "type" } & SumType)
  | ({ readonly kind: "function" } & FunctionDefinition)
  | ({ readonly kind: "constant" } & Constant);

export type Program = readonly Declaration[];
