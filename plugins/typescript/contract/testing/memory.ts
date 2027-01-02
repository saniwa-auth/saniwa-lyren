import { TokenSeen, type Connection, type Subject } from "../conformance.ts";
import { ok } from "../result.ts";
import type { Binding } from "../rule-judge.ts";
import type { AuthorizationCode, Grant, IssuedToken, Spent, TokenId } from "../rules.ts";
import { Found, type Storage } from "../storage.ts";

export type Tables = Readonly<{
  codes: Map<AuthorizationCode, Found<Grant, Spent>>;
  tokens: Map<TokenId, IssuedToken>;
}>;

export const turn = (): Promise<void> => Promise.resolve();

export const memoryStorage = (tables: Tables): Storage<Grant, Spent> => ({
  issue: async ({ code, granted }) => {
    await turn();
    if (tables.codes.has(code)) return ok("already_registered");
    tables.codes.set(code, Found.unused(granted));
    return ok("saved");
  },
  find: async (code) => {
    await turn();
    return ok(tables.codes.get(code) ?? Found.absent());
  },
  exchange: async ({ code, token, spent }) => {
    await turn();
    if (tables.codes.get(code)?.kind !== "unused") return ok("code_not_unused");
    if (tables.tokens.has(token)) return ok("token_taken");
    tables.codes.set(code, Found.used(spent));
    tables.tokens.set(token, { code, client: spent.granted.client, status: "active" });
    return ok("exchanged");
  },
  revoke: async ({ code, token }) => {
    await turn();
    const issued = tables.tokens.get(token);
    if (issued?.code !== code) return ok("token_not_recorded");
    tables.tokens.set(token, { ...issued, status: "revoked" });
    return ok("revoked");
  },
});

export const memoryToken =
  (tables: Tables): Connection<Grant, Spent>["token"] =>
  async (id) => {
    await turn();
    const issued = tables.tokens.get(id);
    if (issued === undefined) return ok(TokenSeen.noToken());
    return ok(issued.status === "active" ? TokenSeen.active(issued.client) : TokenSeen.revoked());
  };

export const memoryBinding: Binding<Grant, Spent> = {
  granted: ({ client, expiresAt, version, challenge, kind }) => ({ client, expiresAt, version, challenge, kind }),
  spent: (_, granted, token) => ({ granted, token }),
  grantOf: (granted) => granted,
  spentOf: (spent) => spent,
};

export const memorySubject = (
  storageOf: (tables: Tables) => Storage<Grant, Spent> = memoryStorage,
  tokenOf: (tables: Tables) => Connection<Grant, Spent>["token"] = memoryToken,
): Subject<Grant, Spent> => {
  const tables: Tables = { codes: new Map(), tokens: new Map() };
  return {
    connect: async () => ({ storage: storageOf(tables), token: tokenOf(tables), close: async () => {} }),
    binding: memoryBinding,
  };
};
