import type { Cause } from "./brand.ts";
import { err, type Result } from "./result.ts";
import type { AuthorizationCode, ReplayRecord as RuleReplayRecord, TokenId } from "./rules.ts";

export type StorageError =
  /** The database aborted the operation without any effect, so running it again is safe. */
  | Readonly<{ kind: "serialization" }>
  | Readonly<{ kind: "failed"; cause: Cause }>
  /** The connection was lost, so the result of a write is unknown. */
  | Readonly<{ kind: "connection_lost" }>;

export type TransactionError = Extract<StorageError, Readonly<{ kind: "failed" }>>;

export const StorageError = {
  serialization: (): StorageError => ({ kind: "serialization" }),
  failed: (cause: Cause): TransactionError => ({ kind: "failed", cause }),
  connectionLost: (): StorageError => ({ kind: "connection_lost" }),
} as const;

export type Issued = "saved" | "already_registered";

export type Exchanged = "exchanged" | "code_not_unused" | "token_taken";

export type Revocation = "revoked" | "token_not_recorded";

export type Found<Granted, Spent> =
  | Readonly<{ kind: "absent" }>
  | Readonly<{ kind: "unused"; value: Granted }>
  | Readonly<{ kind: "used"; value: Spent }>;

export const Found = {
  absent: (): Found<never, never> => ({ kind: "absent" }),
  unused: <Granted>(value: Granted): Found<Granted, never> => ({ kind: "unused", value }),
  used: <Spent>(value: Spent): Found<never, Spent> => ({ kind: "used", value }),
} as const;

export type IssueRecord<Granted> = Readonly<{ code: AuthorizationCode; granted: Granted }>;

export const IssueRecord = {
  of: <Granted>(code: AuthorizationCode, granted: Granted): IssueRecord<Granted> => ({ code, granted }),
} as const;

export type ExchangeRecord<Spent> = Readonly<{ code: AuthorizationCode; token: TokenId; spent: Spent }>;

export const ExchangeRecord = {
  of: <Spent>(code: AuthorizationCode, token: TokenId, spent: Spent): ExchangeRecord<Spent> => ({
    code,
    token,
    spent,
  }),
} as const;

export type ReplayRecord = RuleReplayRecord;

export const ReplayRecord = {
  of: (code: AuthorizationCode, token: TokenId): ReplayRecord => ({ code, token }),
} as const;

export type ExchangeWrite<Spent> = Readonly<{ token: TokenId; spent: Spent }>;

export const ExchangeWrite = {
  of: <Spent>(token: TokenId, spent: Spent): ExchangeWrite<Spent> => ({ token, spent }),
} as const;

export type RevocationWrite = Readonly<{ token: TokenId }>;

export const RevocationWrite = {
  of: (token: TokenId): RevocationWrite => ({ token }),
} as const;

/** A plugin may delete an unused code once it has expired. It must keep a used code and its token until the token can no longer be accepted, because a replay has to find and revoke that token. It must not delete the token before the code. */
export type Storage<Granted, Spent> = Readonly<{
  /** Saves the code only if it is not registered. */
  issue: (record: IssueRecord<Granted>) => Promise<Result<Issued, StorageError>>;
  find: (code: AuthorizationCode) => Promise<Result<Found<Granted, Spent>, StorageError>>;
  /** Uses an unused code and records the token in one atomic step, or changes nothing. */
  exchange: (record: ExchangeRecord<Spent>) => Promise<Result<Exchanged, StorageError>>;
  /** Revokes the token that the exchange of this code recorded. Revoking it again also returns "revoked". */
  revoke: (record: ReplayRecord) => Promise<Result<Revocation, StorageError>>;
}>;

/** Runs inside a synchronous transaction of the caller, who must roll it back when an operation returns an error. */
export type TransactionStorage<Granted, Spent> = Readonly<{
  issue: (record: IssueRecord<Granted>) => Result<Issued, TransactionError>;
  find: (code: AuthorizationCode) => Result<Found<Granted, Spent>, TransactionError>;
  exchange: (record: ExchangeRecord<Spent>) => Result<Exchanged, TransactionError>;
  revoke: (record: ReplayRecord) => Result<Revocation, TransactionError>;
}>;

/** Returns "serialization" only if nothing was written. A commit with an unknown result is "connection_lost". */
export type Classify = (thrown: unknown) => StorageError | undefined;

export const separately = <Granted, Spent>(
  transaction: <Value>(run: () => Value) => Value,
  storage: TransactionStorage<Granted, Spent>,
  classify: Classify,
): Storage<Granted, Spent> => {
  const alone = async <Value>(
    operation: () => Result<Value, TransactionError>,
  ): Promise<Result<Value, StorageError>> => {
    const rollbacks: Readonly<{ error: TransactionError }>[] = [];
    try {
      return transaction(() => {
        const result = operation();
        if (result.kind === "err") {
          const rollback = { error: result.error };
          rollbacks.push(rollback);
          throw rollback;
        }
        return result;
      });
    } catch (thrown) {
      const rollback = rollbacks.find((candidate) => candidate === thrown);
      if (rollback !== undefined) return err(rollback.error);
      const error = classify(thrown);
      if (error === undefined) throw thrown;
      return err(error);
    }
  };
  return {
    issue: (record) => alone(() => storage.issue(record)),
    find: (code) => alone(() => storage.find(code)),
    exchange: (record) => alone(() => storage.exchange(record)),
    revoke: (record) => alone(() => storage.revoke(record)),
  };
};
