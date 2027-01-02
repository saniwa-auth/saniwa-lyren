// The intermediate format of program_text.lyr, so that the Lyren emitters run before the Lyren lowering does.
export const programText = ({ declarations, tables }) => {
  const lines = ["saniwa-program 1"];
  const put = (...tokens) => lines.push(...tokens.map(String));
  const list = (items, each) => {
    put(items.length);
    items.forEach(each);
  };
  const type = (held) => {
    if (held.kind === "number") return put("number", held.meaning);
    if (held.kind === "table") return put("table", held.record, held.field);
    return put(held.kind, held.name);
  };
  const optional = (value, each) => {
    if (value === null) return put("none");
    put("some");
    return each(value);
  };
  const sumOf = new Map(
    declarations
      .filter(({ kind }) => kind === "type")
      .flatMap(({ name, constructors }) => constructors.map((made) => [made.name, name])),
  );
  const expression = (node) => {
    switch (node.kind) {
      case "argument":
        return put("argument", node.index);
      case "binding":
        return put("bound", node.binding);
      case "constructor":
        return put("constructed", sumOf.get(node.name), node.name);
      case "application":
        put("applied", sumOf.get(node.constructorName), node.constructorName);
        return expression(node.argument);
      case "match":
        put("matched");
        expression(node.target);
        put(node.matched);
        type(node.result);
        return list(node.branches, (branch) => {
          put(branch.constructorName);
          optional(branch.binding, put);
          expression(branch.body);
        });
      case "call":
        put("called", node.callee);
        list(node.arguments, expression);
        return type(node.result);
      case "record":
        put("record", node.name);
        return list(node.fields, expression);
      case "field":
        put("field");
        expression(node.target);
        return put(node.record, node.field);
      case "read":
        put("read", node.record, node.field);
        expression(node.table);
        return expression(node.key);
      case "empty":
        return put("empty", node.record, node.field);
      case "time":
        return put("time", node.value);
      case "successor":
        put("successor");
        return expression(node.argument);
      default:
        throw new Error(`unknown expression ${node.kind}`);
    }
  };
  const operation = (held) => {
    if (held.kind === "identifier_match") {
      return put(held.kind, held.identifier, held.same, held.different);
    }
    if (held.kind === "time_before") return put(held.kind, held.before, held.otherwise);
    return put(held.kind);
  };
  const declaration = (held) => {
    put(held.kind, held.name);
    switch (held.kind) {
      case "type":
        return list(held.constructors, ({ name, argument }) => {
          put(name);
          optional(argument, type);
        });
      case "record":
        return list(held.fields, (field) => {
          put(field.name);
          type(field.type);
        });
      case "primitive":
        operation(held.operation);
        return optional(held.result, type);
      case "function":
        list(held.parameters, type);
        type(held.result);
        return expression(held.body);
      case "constant":
        type(held.type);
        return expression(held.value);
      default:
        throw new Error(`unknown declaration ${held.kind}`);
    }
  };
  list(declarations, declaration);
  list(tables, (table) => {
    put(table.record, table.field, table.key);
    type(table.value);
    put(table.empty);
  });
  put("end");
  return `${lines.join("\n")}\n`;
};
