import { DatabaseSync } from "node:sqlite";

import { Cause } from "../brand.ts";
import { TokenSeen, type Subject } from "../conformance.ts";
import { err, ok, type Result } from "../result.ts";
import { clientId, type AuthorizationCode, type Grant, type Spent, type TokenId } from "../rules.ts";
import { Found, separately, StorageError, type TransactionStorage } from "../storage.ts";
import { memoryBinding } from "./memory.ts";

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, granted TEXT NOT NULL, spent TEXT);
  CREATE TABLE IF NOT EXISTS tokens (token TEXT PRIMARY KEY, code TEXT NOT NULL, client TEXT NOT NULL, revoked INTEGER NOT NULL);
`;

const SQLITE_BUSY = 5;

const decoded = <Value>(column: unknown): Value => JSON.parse(String(column));

const transactionStorage = (database: DatabaseSync): TransactionStorage<Grant, Spent> => {
  const unused = (code: AuthorizationCode): boolean =>
    database.prepare("SELECT 1 FROM codes WHERE code = ? AND spent IS NULL").get(code) !== undefined;
  return {
    issue: ({ code, granted }) => {
      const { changes } = database
        .prepare("INSERT INTO codes (code, granted) VALUES (?, ?) ON CONFLICT (code) DO NOTHING")
        .run(code, JSON.stringify(granted));
      return ok(changes === 1 ? "saved" : "already_registered");
    },
    find: (code) => {
      const row = database.prepare("SELECT granted, spent FROM codes WHERE code = ?").get(code);
      if (row === undefined) return ok(Found.absent());
      return ok(row["spent"] === null ? Found.unused(decoded(row["granted"])) : Found.used(decoded(row["spent"])));
    },
    exchange: ({ code, token, spent }) => {
      // A taken token is not an error, so nothing rolls back and it is checked before any change.
      if (database.prepare("SELECT 1 FROM tokens WHERE token = ?").get(token) !== undefined) {
        return ok(unused(code) ? "token_taken" : "code_not_unused");
      }
      const { changes } = database
        .prepare("UPDATE codes SET spent = ? WHERE code = ? AND spent IS NULL")
        .run(JSON.stringify(spent), code);
      if (changes !== 1) return ok("code_not_unused");
      database
        .prepare("INSERT INTO tokens (token, code, client, revoked) VALUES (?, ?, ?, 0)")
        .run(token, code, spent.granted.client);
      return ok("exchanged");
    },
    revoke: ({ code, token }) => {
      const { changes } = database
        .prepare("UPDATE tokens SET revoked = 1 WHERE token = ? AND code = ?")
        .run(token, code);
      return ok(changes === 1 ? "revoked" : "token_not_recorded");
    },
  };
};

export const classifySqlite = (thrown: unknown): StorageError | undefined =>
  thrown instanceof Error && "errcode" in thrown && thrown.errcode === SQLITE_BUSY
    ? StorageError.serialization()
    : undefined;

export const transactionMemory = (path = ":memory:") => {
  const database = new DatabaseSync(path);
  database.exec(SCHEMA);
  const transaction = <Value>(run: () => Value): Value => {
    database.exec("BEGIN IMMEDIATE");
    try {
      const value = run();
      database.exec("COMMIT");
      return value;
    } catch (thrown) {
      database.exec("ROLLBACK");
      throw thrown;
    }
  };
  const token = (id: TokenId): Result<TokenSeen, StorageError> => {
    const row = database.prepare("SELECT client, revoked FROM tokens WHERE token = ?").get(id);
    if (row === undefined) return ok(TokenSeen.noToken());
    if (row["revoked"] !== 0) return ok(TokenSeen.revoked());
    const client = clientId(String(row["client"]));
    if (client.kind === "rejected") return err(StorageError.failed(Cause("a stored client is empty")));
    return ok(TokenSeen.active(client.value));
  };
  return { database, transaction, storage: transactionStorage(database), token };
};

export const transactionMemorySubject = (): Subject<Grant, Spent> => {
  const { transaction, storage, token } = transactionMemory();
  return {
    connect: async () => ({
      storage: separately(transaction, storage, classifySqlite),
      token: async (id) => token(id),
      close: async () => {},
    }),
    binding: memoryBinding,
  };
};
