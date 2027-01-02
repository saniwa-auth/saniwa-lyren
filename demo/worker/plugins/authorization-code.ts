import { Cause, PluginName } from "../../../plugins/typescript/contract/brand.ts";
import type { Plugin } from "../../../plugins/typescript/contract/plugin.ts";
import { err, ok, type Result } from "../../../plugins/typescript/contract/result.ts";
import type { AuthorizationCode, TokenId } from "../../../plugins/typescript/contract/rules.ts";
import {
  StorageError,
  type Found,
  type TransactionError,
  type TransactionStorage,
} from "../../../plugins/typescript/contract/storage.ts";
import { applyWrites, readRow, StoreFull, type Limits, type Sql, type Write } from "./store.ts";

export type Context = Readonly<{ sql: Sql; limits: Limits; now: number; source: string | null }>;

export type Row = Readonly<{ value: unknown; expiresAt: number }>;

export type Codec<Unused, Used> = Readonly<{
  restore: (key: AuthorizationCode, row: unknown) => Result<Found<Unused, Used>, Cause>;
  unusedRow: (code: Unused) => Row;
  usedRow: (code: Used) => Row;
  tokenRow: (code: Used) => Row;
  revokedRow: (token: TokenId, code: Used) => Row;
  tokenOf: (code: Used) => TokenId;
}>;

export const STORE_FULL: Cause = Cause("the store is full");

export const readToken = (context: Context, id: TokenId): unknown => readRow(context.sql, "token", id);

const writeOf = (table: string, key: string, row: Row): Write => ({
  table,
  key,
  value: row.value,
  expires_at: row.expiresAt,
});

const write = (context: Context, writes: readonly Write[]): Result<null, TransactionError> => {
  try {
    applyWrites(context.sql, writes, context.limits, context.now, context.source);
  } catch (error) {
    if (error instanceof StoreFull) return err(StorageError.failed(STORE_FULL));
    throw error;
  }
  return ok(null);
};

// Nothing here awaits, so no other request can run between a read and the write that follows it.
const storage = <Unused, Used>(
  codec: Codec<Unused, Used>,
  context: Context,
): TransactionStorage<Unused, Used> => {
  const find = (code: AuthorizationCode): Result<Found<Unused, Used>, TransactionError> => {
    const restored = codec.restore(code, readRow(context.sql, "code", code));
    return restored.kind === "ok" ? restored : err(StorageError.failed(restored.error));
  };
  return {
    find,

    issue: ({ code, granted }) => {
      if (readRow(context.sql, "code", code) !== null) return ok("already_registered");
      const written = write(context, [writeOf("code", code, codec.unusedRow(granted))]);
      return written.kind === "ok" ? ok("saved") : written;
    },

    exchange: ({ code, token, spent }) => {
      const found = find(code);
      if (found.kind === "err") return found;
      if (found.value.kind !== "unused") return ok("code_not_unused");
      if (readToken(context, token) !== null) return ok("token_taken");
      const written = write(context, [
        writeOf("code", code, codec.usedRow(spent)),
        writeOf("token", token, codec.tokenRow(spent)),
      ]);
      return written.kind === "ok" ? ok("exchanged") : written;
    },

    revoke: ({ code, token }) => {
      const found = find(code);
      if (found.kind === "err") return found;
      if (found.value.kind !== "used" || codec.tokenOf(found.value.value) !== token) return ok("token_not_recorded");
      if (readToken(context, token) === null) return ok("token_not_recorded");
      const written = write(context, [writeOf("token", token, codec.revokedRow(token, found.value.value))]);
      return written.kind === "ok" ? ok("revoked") : written;
    },
  };
};

export const authorizationCodePlugin = <Unused, Used>(
  codec: Codec<Unused, Used>,
): Plugin<Context, Unused, Used> => ({
  name: PluginName.of("demo-durable-object"),
  open: (context) => storage(codec, context),
});
