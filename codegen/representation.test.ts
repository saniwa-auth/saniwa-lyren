import assert from "node:assert/strict";
import { test } from "node:test";
import { parseExport } from "./export.ts";
import { lower } from "./lower.ts";
import {
  representation,
  standalone,
  type Field,
  type FunctionRepresentation,
  type Operation,
  type Representation,
} from "./representation.ts";
import { exchange, mixed, replaceLine, standard } from "./testdata/exports.ts";

const nodes = parseExport(exchange);
const base = parseExport(standard);

const rejects = (changed: Representation, message: RegExp): void => {
  assert.throws(() => lower(nodes, base, changed), message);
};

const withFields = (
  record: string,
  change: (field: Field) => readonly Field[],
): Representation => ({
  ...representation,
  records: representation.records.map((candidate) =>
    candidate.name === record
      ? { ...candidate, fields: candidate.fields.flatMap(change) }
      : candidate,
  ),
});

const withOperation = (
  name: string,
  change: (operation: Operation) => Operation,
): Representation => ({
  ...representation,
  primitives: representation.primitives.map((primitive) =>
    primitive.name === name ? { name, operation: change(primitive.operation) } : primitive,
  ),
});

const withHelpers = (
  change: (helper: FunctionRepresentation) => readonly FunctionRepresentation[],
): Representation => ({ ...representation, helpers: representation.helpers.flatMap(change) });

const without = (name: string): Representation =>
  withHelpers((helper) => (helper.name === name ? [] : [helper]));

const retyped = (record: string, name: string, type: Field["type"]): Representation =>
  withFields(record, (field) => [field.name === name ? { name, type } : field]);

test("lowers the exchange export with its representation", () => {
  const { declarations, tables } = lower(nodes, base, representation);
  assert.deepEqual(
    declarations.flatMap(({ kind, name }) => (kind === "function" ? [name] : [])),
    [
      "check_redirect",
      "check_client",
      "check_absent_pair",
      "check_verifier",
      "decide",
      "check_issue",
      "revoke",
      "apply",
      "exchange_with",
      "replay_of",
      "answer",
      "numbered_reply",
      "numbered",
      "reply_for",
      "ruled",
      "unknown_code_reply",
      "present_at",
      "issue_at",
      "issue_checked",
      "rule",
    ],
  );
  assert.deepEqual(
    tables.map(({ record, field, empty }) => `${record}.${field} ${empty}`),
    ["state.codes absent", "state.tokens no_token"],
  );
});

test("rejects a record without a declaration", () => {
  const records = representation.records.filter(({ name }) => name !== "verdict");
  rejects({ ...representation, records }, /record "verdict" is not declared/);
});

test("rejects a declared record that the export does not have", () => {
  const extra = { name: "ledger", fields: [] };
  const records = [...representation.records, extra];
  rejects({ ...representation, records }, /record "ledger" is declared but is not in the export/);
});

test("rejects a record with a missing field", () => {
  const changed = withFields("presentation", (field) => (field.name === "token" ? [] : [field]));
  rejects(changed, /field "authentication" of record "presentation" does not have the declared type/);
});

test("rejects a field that the representation adds", () => {
  const changed = withFields("grant", (field) =>
    field.name === "challenge" ? [field, { ...field, name: "owner" }] : [field],
  );
  rejects(changed, /of record "grant" (is not at the declared position|has no accessor)/);
});

test("rejects an accessor that reads another position", () => {
  const lines = exchange.split("\n");
  const accessor = lines.findIndex((line) => line.endsWith(" representation_field_0_0"));
  const body = lines.findLastIndex((line, index) => index < accessor && /^proj \d+ 0$/.test(line));
  const line = lines[body] ?? "";
  const changed = replaceLine(exchange, body + 1, line, line.replace(/ 0$/, " 1"));
  assert.throws(
    () => lower(parseExport(changed), base, representation),
    /field "client" of record "grant" is not at the declared position/,
  );
});

test("rejects a field declared with another type", () => {
  rejects(
    retyped("state", "codes", { kind: "table", key: "authorization_code", value: "token_slot" }),
    /field "codes" of record "state" does not have the declared type/,
  );
});

test("rejects a time declared as an identifier", () => {
  rejects(
    retyped("grant", "expires_at", { kind: "number", meaning: "token_id" }),
    /expected "token_id" but found "time"/,
  );
});

test("rejects a table keyed by another identifier", () => {
  rejects(
    retyped("state", "tokens", { kind: "table", key: "client_id", value: "token_slot" }),
    /expected "client_id" but found "token_id"/,
  );
});

test("rejects a function without a declaration", () => {
  rejects(without("numbered"), /"numbered" is not declared as generated, primitive or helper/);
});

test("rejects a declaration of a function that does not exist", () => {
  const helpers = [...representation.helpers, { name: "refresh", naturals: [] }];
  rejects({ ...representation, helpers }, /"refresh" is declared but is not a function/);
});

test("rejects a function declared twice", () => {
  const helpers = [...representation.helpers, { name: "rule", naturals: [] }];
  rejects({ ...representation, helpers }, /"rule" is declared more than once/);
});

test("rejects a natural number parameter without a meaning", () => {
  const changed = withHelpers((helper) => [
    helper.name === "judge" ? { name: "judge", naturals: [] } : helper,
  ]);
  rejects(changed, /"judge" has a natural number parameter without a declared meaning/);
});

test("rejects a meaning without a natural number parameter", () => {
  const changed = withHelpers((helper) => [
    helper.name === "revoke" ? { name: "revoke", naturals: ["time"] } : helper,
  ]);
  rejects(changed, /"revoke" has fewer natural numbers than declared/);
});

test("rejects a comparison of another kind of identifier", () => {
  const changed = withOperation("match_client", (operation) =>
    operation.kind === "identifier_match" ? { ...operation, identifier: "token_id" } : operation,
  );
  rejects(changed, /expected "token_id" but found "client_id"/);
});

test("rejects a primitive with constructors of another type", () => {
  const changed = withOperation("timeliness_at", () => ({
    kind: "time_before",
    before: "same_client",
    otherwise: "different_client",
  }));
  rejects(changed, /primitive "timeliness_at" does not have the declared operation/);
});

test("rejects a table update that is left expanded", () => {
  const primitives = representation.primitives.filter(({ name }) => name !== "put");
  const helpers = [...representation.helpers, { name: "put", naturals: [] }];
  rejects(
    { ...representation, primitives, helpers },
    /in "apply": .*a constant table of "state.codes" must give "absent" for every key/,
  );
});

test("rejects a time comparison that is not a primitive", () => {
  const primitives = representation.primitives.filter(({ name }) => name !== "timeliness_at");
  const helpers: readonly FunctionRepresentation[] = [
    ...representation.helpers,
    { name: "timeliness_at", naturals: ["time", "time"] },
  ];
  rejects(
    { ...representation, primitives, helpers },
    /function "timeliness_at" does not have one lambda per parameter/,
  );
});

test("rejects tables without an initial constant", () => {
  rejects({ ...representation, initial: null }, /there is no initial constant/);
});

test("rejects a constant declared as a helper", () => {
  const changed = standalone(["flip", "pick", "wrap", "open_flipped", "default_box", "unbox"]);
  const helpers = [{ name: "fallback", naturals: [] }];
  assert.throws(
    () => lower(parseExport(mixed), [], { ...changed, helpers }),
    /"fallback" is declared as helper but is a constant/,
  );
});

test("rejects a table update declared on another function", () => {
  const primitives = representation.primitives.map((primitive) =>
    primitive.name === "put" ? { ...primitive, name: "revoke" } : primitive,
  );
  const helpers = [
    ...representation.helpers.filter(({ name }) => name !== "revoke"),
    { name: "put", naturals: [] },
  ];
  rejects(
    { ...representation, primitives, helpers },
    /primitive "revoke" does not have the declared operation/,
  );
});
