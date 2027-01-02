import type { Declaration, Program, Table, Type } from "./ir.ts";
import type { Operation } from "./representation.ts";
import { fallibleNames } from "./rust.ts";

const typeOf = (type: Type): Type => {
  switch (type.kind) {
    case "sum":
    case "record":
      return { kind: type.kind, name: type.name };
    case "number":
      return { kind: type.kind, meaning: type.meaning };
    case "table":
      return { kind: type.kind, record: type.record, field: type.field };
  }
};

const optionalTypeOf = (type: Type | null): Type | null => (type === null ? null : typeOf(type));

const operationOf = (operation: Operation): Operation => {
  switch (operation.kind) {
    case "identifier_match": {
      const { kind, identifier, same, different } = operation;
      return { kind, identifier, same, different };
    }
    case "time_before": {
      const { kind, before, otherwise } = operation;
      return { kind, before, otherwise };
    }
    case "table_update":
      return { kind: operation.kind };
  }
};

const declarationOf = (declaration: Declaration, fallible: ReadonlySet<string>) => {
  const { kind, name } = declaration;
  switch (declaration.kind) {
    case "type":
      return {
        kind,
        name,
        constructors: declaration.constructors.map((constructor) => ({
          name: constructor.name,
          argument: optionalTypeOf(constructor.argument),
        })),
      };
    case "record":
      return {
        kind,
        name,
        fields: declaration.fields.map((field) => ({
          name: field.name,
          type: typeOf(field.type),
        })),
      };
    case "primitive":
      return {
        kind,
        name,
        operation: operationOf(declaration.operation),
        result: optionalTypeOf(declaration.result),
      };
    case "function":
      return {
        kind,
        name,
        parameters: declaration.parameters.map(typeOf),
        result: typeOf(declaration.result),
        fallible: fallible.has(name),
      };
    case "constant":
      if (fallible.has(name)) throw new Error(`constant "${name}" can overflow the time`);
      return { kind, name, type: typeOf(declaration.type) };
  }
};

const tableOf = ({ record, field, key, value, empty }: Table): Table => ({
  record,
  field,
  key,
  value: typeOf(value),
  empty,
});

export const emitProgram = (program: Program): string => {
  const fallible = fallibleNames(program);
  const written = {
    declarations: program.declarations.map((found) => declarationOf(found, fallible)),
    tables: program.tables.map(tableOf),
  };
  return `${JSON.stringify(written, null, 2)}\n`;
};
