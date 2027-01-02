import type { Subject } from "../conformance.ts";
import { ok } from "../result.ts";
import {
  authorizationCode,
  clientId,
  time,
  tokenId,
  type Grant,
  type AuthorizationCode,
  type Parsed,
  type Spent,
  type TokenId,
} from "../rules.ts";
import { Found, type Storage } from "../storage.ts";
import { memoryStorage, memorySubject, memoryToken, turn, type Tables } from "./memory.ts";
import { snapshotSubject } from "./snapshot-memory.ts";

export type Mutation = Readonly<{
  name: string;
  subject: () => Subject<Grant, Spent>;
  caught: readonly string[];
}>;

const replaced = (change: (storage: Storage<Grant, Spent>, tables: Tables) => Partial<Storage<Grant, Spent>>) => () =>
  memorySubject((tables) => {
    const storage = memoryStorage(tables);
    return { ...storage, ...change(storage, tables) };
  });

const record = (tables: Tables, { code, token, spent }: Parameters<Storage<Grant, Spent>["exchange"]>[0]): void => {
  tables.codes.set(code, Found.used(spent));
  tables.tokens.set(token, { code, client: spent.granted.client, status: "active" });
};

const dropUnusedCondition = replaced((_, tables) => ({
  exchange: async (exchange) => {
    await turn();
    if (!tables.codes.has(exchange.code)) return ok("code_not_unused");
    if (tables.tokens.has(exchange.token)) return ok("token_taken");
    record(tables, exchange);
    return ok("exchanged");
  },
}));

const readThenUpdate = replaced((_, tables) => ({
  exchange: async (exchange) => {
    await turn();
    const found = tables.codes.get(exchange.code);
    const taken = tables.tokens.has(exchange.token);
    await turn();
    if (found?.kind !== "unused") return ok("code_not_unused");
    if (taken) return ok("token_taken");
    record(tables, exchange);
    return ok("exchanged");
  },
}));

const splitTransaction = replaced((_, tables) => ({
  exchange: async (exchange) => {
    await turn();
    if (tables.codes.get(exchange.code)?.kind !== "unused") return ok("code_not_unused");
    tables.codes.set(exchange.code, Found.used(exchange.spent));
    await turn();
    if (tables.tokens.has(exchange.token)) return ok("token_taken");
    record(tables, exchange);
    return ok("exchanged");
  },
}));

const revokeDoesNothing = replaced(() => ({ revoke: async () => ok("revoked") }));

const accepted = <Value>(parsed: Parsed<Value>, otherwise: Value): Value =>
  parsed.kind === "ok" ? parsed.value : otherwise;

const cut = <Value extends string>(parse: (text: string) => Parsed<Value>, value: Value): Value =>
  accepted(parse(value.split("\0", 1).join("")), value);

const cutGrant = (grant: Grant): Grant => ({ ...grant, client: cut(clientId, grant.client) });

const truncateAtNul = (): Subject<Grant, Spent> =>
  memorySubject(
    (tables) => {
      const storage = memoryStorage(tables);
      return {
        issue: ({ code, granted }) =>
          storage.issue({ code: cut(authorizationCode, code), granted: cutGrant(granted) }),
        find: (code) => storage.find(cut(authorizationCode, code)),
        exchange: ({ code, token, spent }) =>
          storage.exchange({
            code: cut(authorizationCode, code),
            token: cut(tokenId, token),
            spent: { granted: cutGrant(spent.granted), token: cut(tokenId, spent.token) },
          }),
        revoke: ({ code, token }) =>
          storage.revoke({ code: cut(authorizationCode, code), token: cut(tokenId, token) }),
      };
    },
    (tables) => {
      const read = memoryToken(tables);
      return (id) => read(cut(tokenId, id));
    },
  );

const truncateTokens = (truncate: (id: TokenId) => TokenId) => (): Subject<Grant, Spent> =>
  memorySubject(
    (tables) => {
      const storage = memoryStorage(tables);
      return {
        ...storage,
        exchange: ({ code, token, spent }) =>
          storage.exchange({ code, token: truncate(token), spent: { ...spent, token: truncate(spent.token) } }),
        revoke: ({ code, token }) => storage.revoke({ code, token: truncate(token) }),
      };
    },
    (tables) => {
      const read = memoryToken(tables);
      return (id) => read(truncate(id));
    },
  );

const LONGEST_TOKEN = 255;

const fixed = (change: (grant: Grant) => Grant) =>
  replaced((storage) => ({
    issue: ({ code, granted }) => storage.issue({ code, granted: change(granted) }),
  }));

const overwriteUsedToken = replaced((_, tables) => ({
  exchange: async (exchange) => {
    await turn();
    if (tables.codes.get(exchange.code)?.kind !== "unused") return ok("code_not_unused");
    record(tables, exchange);
    return ok("exchanged");
  },
}));

const revokeThroughAnyCode = replaced((_, tables) => ({
  revoke: async ({ token }) => {
    await turn();
    const issued = tables.tokens.get(token);
    if (issued === undefined) return ok("token_not_recorded");
    tables.tokens.set(token, { ...issued, status: "revoked" });
    return ok("revoked");
  },
}));

const issueOverwrites = replaced((_, tables) => ({
  issue: async ({ code, granted }) => {
    await turn();
    tables.codes.set(code, Found.unused(granted));
    return ok("saved");
  },
}));

const readThenInsert = replaced((_, tables) => ({
  issue: async ({ code, granted }) => {
    await turn();
    const registered = tables.codes.has(code);
    await turn();
    if (registered) return ok("already_registered");
    tables.codes.set(code, Found.unused(granted));
    return ok("saved");
  },
}));

const foldedKeys =
  (codeKey: (code: AuthorizationCode) => AuthorizationCode, tokenKey: (id: TokenId) => TokenId) =>
  (): Subject<Grant, Spent> =>
    memorySubject(
      (tables) => {
        const storage = memoryStorage(tables);
        return {
          issue: ({ code, granted }) => storage.issue({ code: codeKey(code), granted }),
          find: (code) => storage.find(codeKey(code)),
          exchange: ({ code, token, spent }) =>
            storage.exchange({ code: codeKey(code), token: tokenKey(token), spent }),
          revoke: ({ code, token }) => storage.revoke({ code: codeKey(code), token: tokenKey(token) }),
        };
      },
      (tables) => {
        const read = memoryToken(tables);
        return (id) => read(tokenKey(id));
      },
    );

const FOLDS: readonly (readonly [string, (text: string) => string])[] = [
  ["compare without case", (text) => text.toLowerCase()],
  ["ignore trailing spaces", (text) => text.replace(/ +$/u, "")],
  ["normalize to NFC", (text) => text.normalize("NFC")],
];

const folded: readonly Mutation[] = FOLDS.flatMap(([name, fold]) => {
  const codeKey = (code: AuthorizationCode) => accepted(authorizationCode(fold(code)), code);
  const tokenKey = (id: TokenId) => accepted(tokenId(fold(id)), id);
  return [
    { name: `codes and tokens ${name}`, subject: foldedKeys(codeKey, tokenKey), caught: ["identifiers"] },
    { name: `tokens ${name}`, subject: foldedKeys((code) => code, tokenKey), caught: ["identifiers"] },
  ];
});

const deleteAfterExchange = replaced((storage, tables) => ({
  exchange: async (exchange) => {
    const result = await storage.exchange(exchange);
    if (result.kind === "ok" && result.value === "exchanged") tables.codes.delete(exchange.code);
    return result;
  },
}));

export const mutations: readonly Mutation[] = [
  {
    name: "drop the unused condition",
    subject: dropUnusedCondition,
    caught: ["operations", "interleavings", "concurrent_exchange", "replay_during_exchange"],
  },
  {
    name: "read, then update",
    subject: readThenUpdate,
    caught: ["concurrent_exchange", "replay_during_exchange"],
  },
  { name: "split the transaction", subject: splitTransaction, caught: ["operations", "sequential"] },
  {
    name: "revoke does nothing",
    subject: revokeDoesNothing,
    caught: ["operations", "sequential", "interleavings", "concurrent_exchange", "replay_during_exchange"],
  },
  { name: "truncate identifiers at NUL", subject: truncateAtNul, caught: ["identifiers"] },
  { name: "truncate token identifiers at NUL", subject: truncateTokens((id) => cut(tokenId, id)), caught: ["identifiers"] },
  {
    name: "truncate token identifiers by length",
    subject: truncateTokens((id) => accepted(tokenId(id.slice(0, LONGEST_TOKEN)), id)),
    caught: ["identifiers"],
  },
  {
    name: "fixed expiry",
    subject: fixed((grant) => ({ ...grant, expiresAt: accepted(time(100), grant.expiresAt) })),
    caught: ["sequential", "expiry_and_reread"],
  },
  {
    name: "fixed version",
    subject: fixed((grant) => ({ ...grant, version: "oauth_2_0" })),
    caught: ["sequential", "expiry_and_reread"],
  },
  {
    name: "fixed challenge",
    subject: fixed((grant) => ({ ...grant, challenge: "with_challenge" })),
    caught: ["sequential", "expiry_and_reread"],
  },
  {
    name: "fixed kind",
    subject: fixed((grant) => ({ ...grant, kind: "confidential" })),
    caught: ["sequential", "expiry_and_reread"],
  },
  { name: "overwrite a used token", subject: overwriteUsedToken, caught: ["operations", "sequential"] },
  { name: "revoke through another code", subject: revokeThroughAnyCode, caught: ["operations"] },
  { name: "issue overwrites a code", subject: issueOverwrites, caught: ["operations", "concurrent_issue"] },
  { name: "read, then insert", subject: readThenInsert, caught: ["concurrent_issue"] },
  ...folded,
  {
    name: "delete a used code right after its exchange",
    subject: deleteAfterExchange,
    caught: ["operations", "sequential", "expiry_and_reread", "identifiers"],
  },
  {
    name: "keep the writes aborted on a held row",
    subject: () => snapshotSubject(["row_held_until_commit"]),
    caught: ["concurrent_exchange", "replay_during_exchange"],
  },
  {
    name: "keep the writes aborted on every overlap",
    subject: () => snapshotSubject(["every_overlap_aborts"]),
    caught: ["concurrent_issue", "concurrent_exchange", "replay_during_exchange"],
  },
];
