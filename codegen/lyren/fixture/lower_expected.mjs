import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { programText } from "./program_text.mjs";

const at = (name) => new URL(`expected/lower/${name}`, import.meta.url);
const real = (name) => new URL(`../../${name}`, import.meta.url).href;
const testdata = (name) => readFileSync(new URL(`../../testdata/${name}`, import.meta.url), "utf8");

const inputs = ["mixed.exp", "redemption.exp", "exchange.exp", "standard.exp"].map((name) => ({
  name,
  lines: testdata(name).split("\n"),
}));

rmSync(at(""), { recursive: true, force: true });
mkdirSync(at("representation"), { recursive: true });
writeFileSync(at("empty.exp"), "lyren export 1\nend 0 0\n");

const stored = (source, slug) => {
  const lines = source.split("\n");
  for (const input of inputs) {
    if (input.lines.length !== lines.length) continue;
    const edits = lines.flatMap((line, index) =>
      line === input.lines[index] ? [] : [[index + 1, input.lines[index], line]],
    );
    if (edits.length <= 4) return { file: input.name, edits: edits.flat() };
  }
  writeFileSync(at(`${slug}.exp`), source);
  return { file: `${slug}.exp`, edits: [] };
};

const representationText = ({ records, primitives, initial, generated, helpers }) => {
  const typed = (type) => {
    if (type.kind === "number") return `number ${type.meaning}`;
    if (type.kind === "named") return `named ${type.name}`;
    return `table ${type.key} ${type.value}`;
  };
  const declared = (role) => (held) => [role, held.name, ...held.naturals].join(" ");
  const lines = [
    ...records.flatMap(({ name, fields }) => [
      `record ${name}`,
      ...fields.map((field) => `field ${field.name} ${typed(field.type)}`),
    ]),
    ...primitives.map(({ name, operation }) =>
      ["primitive", name, ...Object.values(operation)].join(" "),
    ),
    `initial ${initial ?? "-"}`,
    ...generated.map(declared("generated")),
    ...helpers.map(declared("helper")),
  ];
  return lines.map((line) => `${line}\n`).join("");
};

const slugOf = (name) => name.replace(/^(rejects|lowers) /, "").replace(/[^a-z0-9]+/g, "_");

const outcome = (run) => {
  try {
    const program = run();
    return { program, columns: (name) => ["ok", name] };
  } catch (error) {
    return { error, columns: () => ["refused", error.message] };
  }
};

const sources = new WeakMap();
let current = null;
let recorded = [];

globalThis.recorder = {
  parse: (parseExport, source) => {
    const nodes = parseExport(source);
    sources.set(nodes, source);
    return nodes;
  },
  test: (name, run) => {
    current = name;
    const before = recorded.length;
    run();
    if (recorded.length !== before + 1) throw new Error(`"${name}" does not lower once`);
  },
  lower: (run, nodes, base, representation) => {
    const slug = slugOf(current);
    const result = outcome(run);
    recorded.push({ slug, source: sources.get(nodes), base, representation, result });
    if (result.error !== undefined) throw result.error;
    return result.program;
  },
};

const stub = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const stubs = {
  "node:test": stub("export const test = (name, run) => globalThis.recorder.test(name, run);"),
  "./export.ts": stub(
    `import * as real from "${real("export.ts")}";` +
      "export const parseExport = (source) => " +
      "globalThis.recorder.parse(real.parseExport, source);",
  ),
  "./lower.ts": stub(
    `import * as real from "${real("lower.ts")}";` +
      "export const lowerStandalone = (nodes) => " +
      "globalThis.recorder.lower(() => real.lowerStandalone(nodes), nodes);" +
      "export const lower = (nodes, base, representation) => globalThis.recorder.lower(" +
      "() => real.lower(nodes, base, representation), nodes, base, representation);",
  ),
};
const tests = [real("lower.test.ts"), real("representation.test.ts")];
registerHooks({
  resolve: (specifier, context, nextResolve) =>
    tests.includes(context.parentURL) && Object.hasOwn(stubs, specifier)
      ? { url: stubs[specifier], shortCircuit: true }
      : nextResolve(specifier, context),
});

const collected = async (test) => {
  recorded = [];
  await import(test);
  if (recorded.length === 0) throw new Error(`${test} has no test`);
  if (new Set(recorded.map(({ slug }) => slug)).size !== recorded.length) {
    throw new Error(`${test} has two tests of one name`);
  }
  return recorded;
};

const written = (name, rows) => {
  writeFileSync(at(name), rows.map((row) => `${row.join("\t")}\n`).join(""));
};

const programs = new Map();
const expected = (result, name) => {
  if (result.error !== undefined) return result.columns();
  const text = programText(result.program);
  const known = programs.get(text);
  if (known !== undefined) return result.columns(known);
  programs.set(text, name);
  writeFileSync(new URL(`expected/${name}`, import.meta.url), text);
  return result.columns(name);
};
programs.set(readFileSync(new URL("expected/exchange.txt", import.meta.url), "utf8"), "exchange.txt");

const [lowered, represented] = [await collected(tests[0]), await collected(tests[1])];

written(
  "cases.tsv",
  lowered.map(({ slug, source, result }) => {
    const { file, edits } = stored(source, slug);
    return [slug, file, "-", ...expected(result, `lower/${slug}.txt`), ...edits];
  }),
);

const { representation } = await import(real("representation.ts"));
const defaults = representationText(representation);
writeFileSync(at("representation.txt"), defaults);
const heads = defaults.split("\n").slice(0, -1);

written(
  "represented.tsv",
  represented.map(({ slug, source, base, representation: changed, result }) => {
    const { file, edits } = stored(source, slug);
    const lines = representationText(changed).split("\n").slice(0, -1);
    let prefix = 0;
    while (prefix < lines.length && lines[prefix] === heads[prefix]) prefix += 1;
    let suffix = 0;
    while (
      suffix < Math.min(lines.length, heads.length) - prefix &&
      lines.at(-1 - suffix) === heads.at(-1 - suffix)
    ) {
      suffix += 1;
    }
    const inserted = lines.slice(prefix, lines.length - suffix);
    writeFileSync(at(`representation/${slug}.txt`), inserted.map((line) => `${line}\n`).join(""));
    return [
      slug,
      file,
      base.length === 0 ? "empty.exp" : "standard.exp",
      ...expected(result, `lower/${slug}.txt`),
      prefix,
      suffix,
      ...edits,
    ];
  }),
);

const { lowerStandalone } = await import(real("lower.ts"));
const { parseExport } = await import(real("export.ts"));
written(
  "alone.tsv",
  ["mixed", "standard", "exchange"].map((name) => {
    const result = outcome(() => lowerStandalone(parseExport(testdata(`${name}.exp`))));
    return [name, `${name}.exp`, "-", ...expected(result, `lower/${name}.txt`)];
  }),
);
