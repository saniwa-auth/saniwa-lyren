export type Enumeration = {
  readonly name: string;
  readonly constructors: readonly string[];
};

export type Branch = {
  readonly constructorName: string;
  readonly body: Expression;
};

export type Expression =
  | { readonly kind: "argument"; readonly index: number }
  | { readonly kind: "constructor"; readonly name: string }
  | {
      readonly kind: "match";
      readonly argument: number;
      readonly enumeration: string;
      readonly branches: readonly Branch[];
    };

export type FunctionDefinition = {
  readonly name: string;
  readonly parameters: readonly string[];
  readonly result: string;
  readonly body: Expression;
};

export type Declaration =
  | ({ readonly kind: "enumeration" } & Enumeration)
  | ({ readonly kind: "function" } & FunctionDefinition);

export type Program = readonly Declaration[];
