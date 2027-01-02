import { err, ok, type Result } from "../../result.ts";
import { clientOf, type Scope, type SessionKey, type Subject } from "./brand.ts";
import type { UsedCode } from "./code.ts";
import {
  put,
  type AuthorizationCode,
  type ClientId,
  type IssuedToken,
  type State,
  type Time,
  type TokenId,
} from "./rules.ts";

export type Occupant = Readonly<{ status: "active"; client: ClientId }> | Readonly<{ status: "revoked" }>;

export type ActiveToken = Readonly<{
  status: "active";
  key: TokenId;
  client: ClientId;
  subject: Subject;
  scope: Scope;
  expiresAt: Time;
  session: SessionKey | null;
}>;

export type RevokedToken = Readonly<{ status: "revoked"; key: TokenId; expiresAt: Time }>;

export type Token = ActiveToken | RevokedToken;

export type TokenRow =
  | Readonly<{
      status: "active";
      client: ClientId;
      subject: Subject;
      scope: Scope;
      expires_at: Time;
      session: SessionKey | null;
    }>
  | Readonly<{ status: "revoked" }>;

type Stored = Readonly<Record<"status" | "client", unknown>>;

export const Token = {
  restore: (row: unknown): Result<Occupant | null, "unreadable_row"> => {
    if (row === null) return ok(null);
    if (typeof row !== "object") return err("unreadable_row");
    const fields = row as Stored;
    if (fields.status === "revoked") return ok({ status: "revoked" });
    const client = clientOf(fields.client);
    if (fields.status !== "active" || client === undefined) return err("unreadable_row");
    return ok({ status: "active", client });
  },

  held: (
    tokens: State["tokens"],
    key: TokenId,
    occupant: Occupant | null,
    code: AuthorizationCode,
    client: ClientId,
  ): State["tokens"] => {
    if (occupant === null) return tokens;
    const owner = occupant.status === "active" ? occupant.client : client;
    return put(tokens, key, { kind: "token_of", value: { code, client: owner, status: occupant.status } });
  },

  active: (key: TokenId, issued: IssuedToken, code: UsedCode): ActiveToken => ({
    status: "active",
    key,
    client: issued.client,
    subject: code.subject,
    scope: code.scope,
    expiresAt: code.tokenExpiresAt,
    session: code.session,
  }),

  of: (code: UsedCode): ActiveToken => {
    const { token, granted } = code.held.value;
    return Token.active(token, { code: code.key, client: granted.client, status: "active" }, code);
  },

  revoked: (key: TokenId, expiresAt: Time): RevokedToken => ({ status: "revoked", key, expiresAt }),

  row: (token: Token): TokenRow =>
    token.status === "revoked"
      ? { status: "revoked" }
      : {
          status: "active",
          client: token.client,
          subject: token.subject,
          scope: token.scope,
          expires_at: token.expiresAt,
          session: token.session,
        },
} as const;
