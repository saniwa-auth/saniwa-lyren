import type { Declaration, Expression, Program, Type } from "../ir.ts";

export const sum = (name: string): Type => ({ kind: "sum", name });
export const time: Type = { kind: "number", meaning: "time" };
export const holder: Type = { kind: "record", name: "holder" };

export const enumeration = (name: string, ...constructors: readonly string[]): Declaration => ({
  kind: "type",
  name,
  constructors: (constructors.length === 0 ? [`${name}_value`] : constructors).map(
    (constructor) => ({ name: constructor, argument: null }),
  ),
});

export const record = (name: string, ...fields: readonly string[]): Declaration => ({
  kind: "record",
  name,
  fields: fields.map((field) => ({ name: field, type: time })),
});

export const argument = (index: number): Expression => ({ kind: "argument", index });

export const identity = (name: string, ...parameters: readonly string[]): Declaration => ({
  kind: "function",
  name,
  parameters: parameters.map(sum),
  result: sum(parameters[0] ?? ""),
  body: parameters.slice(1).reduce<Expression>(
    (rest, type, index) => ({
      kind: "match",
      target: argument(index + 1),
      matched: type,
      result: sum(parameters[0] ?? ""),
      branches: [{ constructorName: `${type}_value`, binding: null, body: rest }],
    }),
    argument(0),
  ),
});

export const reading: Expression = {
  kind: "field",
  target: argument(0),
  record: "holder",
  field: "at",
};

export const stamped = (at: Expression): Expression => ({
  kind: "record",
  name: "holder",
  fields: [at, { kind: "time", value: 0 }],
});

export const calling = (callee: string, value: Expression): Expression => ({
  kind: "call",
  callee,
  arguments: [value],
  result: holder,
});

export const onHolder = (name: string, body: Expression): Declaration => ({
  kind: "function",
  name,
  parameters: [holder],
  result: holder,
  body,
});

export const clocks: Program = {
  declarations: [
    record("holder", "at", "since"),
    onHolder("tick", stamped({ kind: "successor", argument: reading })),
    onHolder("relay", calling("tick", argument(0))),
    onHolder("twice", calling("tick", calling("relay", argument(0)))),
    onHolder("kept", stamped(reading)),
  ],
  tables: [],
};
