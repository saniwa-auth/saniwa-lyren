const report = (context, node, message) => context.report({ node, message });

const noTypePredicate = {
  create: (context) => ({
    TSTypePredicate: (node) => report(context, node, "A type predicate can claim any type. Only the listed files may confirm values."),
  }),
};

const noStateLiteral = {
  create: (context) => ({
    ObjectExpression: (node) => {
      const tagged = node.properties.some((property) => property.type === "Property" && (property.key.name ?? property.key.value) === "kind");
      if (tagged) report(context, node, "Build tagged states through the domain.");
    },
  }),
};

const noPrimitiveInDomain = {
  create: (context) => {
    const reportKeyword = (node) => report(context, node, "Use a branded type in the domain.");
    return { TSStringKeyword: reportKeyword, TSNumberKeyword: reportKeyword, TSBooleanKeyword: reportKeyword };
  },
};

export default {
  meta: { name: "saniwa" },
  rules: {
    "no-type-predicate": noTypePredicate,
    "no-state-literal": noStateLiteral,
    "no-primitive-in-domain": noPrimitiveInDomain,
  },
};
