export type IdentifierMeaning = "authorization_code" | "client_id" | "token_id";

export type Meaning = IdentifierMeaning | "time";

export type FieldType =
  | { readonly kind: "number"; readonly meaning: Meaning }
  | { readonly kind: "named"; readonly name: string }
  | { readonly kind: "table"; readonly key: Meaning; readonly value: string };

export type Field = { readonly name: string; readonly type: FieldType };

export type RecordRepresentation = { readonly name: string; readonly fields: readonly Field[] };

export type Operation =
  | {
      readonly kind: "identifier_match";
      readonly identifier: IdentifierMeaning;
      readonly same: string;
      readonly different: string;
    }
  | { readonly kind: "time_before"; readonly before: string; readonly otherwise: string }
  | { readonly kind: "table_update" };

export type PrimitiveRepresentation = { readonly name: string; readonly operation: Operation };

export type FunctionRepresentation = {
  readonly name: string;
  readonly naturals: readonly Meaning[];
};

export type Representation = {
  readonly records: readonly RecordRepresentation[];
  readonly primitives: readonly PrimitiveRepresentation[];
  readonly initial: string | null;
  readonly generated: readonly FunctionRepresentation[];
  readonly helpers: readonly FunctionRepresentation[];
};

const code: FieldType = { kind: "number", meaning: "authorization_code" };
const client: FieldType = { kind: "number", meaning: "client_id" };
const token: FieldType = { kind: "number", meaning: "token_id" };
const time: FieldType = { kind: "number", meaning: "time" };

const named = (name: string): FieldType => ({ kind: "named", name });

const table = (key: Meaning, value: string): FieldType => ({ kind: "table", key, value });

const field = (name: string, type: FieldType): Field => ({ name, type });

const record = (name: string, ...fields: readonly Field[]): RecordRepresentation => ({
  name,
  fields,
});

const plain = (name: string): FunctionRepresentation => ({ name, naturals: [] });

export const representation: Representation = {
  records: [
    record(
      "grant",
      field("client", client),
      field("expires_at", time),
      field("version", named("oauth_version")),
      field("challenge", named("code_challenge")),
      field("kind", named("client_kind")),
    ),
    record("spent", field("granted", named("grant")), field("token", token)),
    record(
      "issued_token",
      field("code", code),
      field("client", client),
      field("status", named("token_status")),
    ),
    record(
      "state",
      field("clock", time),
      field("codes", table("authorization_code", "code_state")),
      field("tokens", table("token_id", "token_slot")),
    ),
    record(
      "issuance",
      field("code", code),
      field("client", client),
      field("expires_at", time),
      field("version", named("oauth_version")),
      field("challenge", named("code_challenge")),
      field("kind", named("client_kind")),
      field("nonce", named("nonce_presence")),
    ),
    record(
      "presentation",
      field("code", code),
      field("client", client),
      field("token", token),
      field("authentication", named("client_authentication")),
      field("redirect", named("redirect_match")),
      field("verifier", named("verifier_match")),
    ),
    record(
      "exchange_record",
      field("code", code),
      field("granted", named("grant")),
      field("token", token),
    ),
    record("replay_record", field("code", code), field("token", token)),
    record("verdict", field("reply", named("reply")), field("outcome", named("outcome"))),
  ],
  primitives: [
    {
      name: "match_client",
      operation: {
        kind: "identifier_match",
        identifier: "client_id",
        same: "same_client",
        different: "different_client",
      },
    },
    {
      name: "timeliness_at",
      operation: { kind: "time_before", before: "in_time", otherwise: "expired" },
    },
    { name: "put", operation: { kind: "table_update" } },
  ],
  initial: "initial",
  generated: [
    plain("check_redirect"),
    plain("check_client"),
    plain("check_verifier"),
    plain("check_issue"),
    plain("decide"),
    plain("initial"),
    plain("rule"),
    plain("apply"),
  ],
  helpers: [
    plain("choose"),
    plain("check_absent_pair"),
    { name: "judge", naturals: ["time"] },
    plain("exchange_with"),
    plain("replay_of"),
    plain("answer"),
    plain("numbered_reply"),
    plain("numbered"),
    plain("reply_for"),
    plain("ruled"),
    plain("unknown_code_reply"),
    plain("present_at"),
    plain("issue_at"),
    plain("issue_checked"),
    plain("revoke"),
  ],
};

export const standalone = (generated: readonly string[]): Representation => ({
  records: [],
  primitives: [],
  initial: null,
  generated: generated.map(plain),
  helpers: [],
});
