import {
  drive,
  driveInTransaction,
  type HostError,
  type Judgement,
  type Port,
  type Settled,
  type TokenMark,
  type TransactionPort,
  type Wrote,
} from "./flow.ts";
import { ok, type Result } from "./result.ts";
import type { AuthorizationCode } from "./rules.ts";
import type {
  ExchangeRecord,
  Exchanged,
  Found,
  IssueRecord,
  Issued,
  ReplayRecord,
  Storage,
  TransactionStorage,
} from "./storage.ts";

export type Judge<Granted, Spent, Write, Revoke, Refusal> = (
  found: Found<Granted, Spent>,
  mark: TokenMark,
) => Judgement<Write, Revoke, Refusal>;

export type IssueJudge<Granted, Spent, Refusal> = Judge<Granted, Spent, IssueRecord<Granted>, never, Refusal>;

export type ExchangeJudge<Granted, Spent, Refusal> = Judge<
  Granted,
  Spent,
  ExchangeRecord<Spent>,
  ReplayRecord,
  Refusal
>;

const issueWrote = (issued: Issued): Wrote => {
  switch (issued) {
    case "saved":
      return "applied";
    case "already_registered":
      return "record_lost";
    default:
      return issued satisfies never;
  }
};

const exchangeWrote = (exchanged: Exchanged): Wrote => {
  switch (exchanged) {
    case "exchanged":
      return "applied";
    case "code_not_unused":
      return "record_lost";
    case "token_taken":
      return "token_lost";
    default:
      return exchanged satisfies never;
  }
};

const mapped = <Value, Mapped, Failure>(
  result: Result<Value, Failure>,
  map: (value: Value) => Mapped,
): Result<Mapped, Failure> => (result.kind === "ok" ? ok(map(result.value)) : result);

export const issuePort = <Granted, Spent, Refusal>(
  storage: Storage<Granted, Spent>,
  code: AuthorizationCode,
  judge: IssueJudge<Granted, Spent, Refusal>,
): Port<IssueRecord<Granted>, never, Refusal> => ({
  judge: async (mark) => mapped(await storage.find(code), (found) => judge(found, mark)),
  write: async (record) => mapped(await storage.issue(record), issueWrote),
  revoke: (record) => storage.revoke(record),
});

export const exchangePort = <Granted, Spent, Refusal>(
  storage: Storage<Granted, Spent>,
  code: AuthorizationCode,
  judge: ExchangeJudge<Granted, Spent, Refusal>,
): Port<ExchangeRecord<Spent>, ReplayRecord, Refusal> => ({
  judge: async (mark) => mapped(await storage.find(code), (found) => judge(found, mark)),
  write: async (record) => mapped(await storage.exchange(record), exchangeWrote),
  revoke: (record) => storage.revoke(record),
});

export const issueTransactionPort = <Granted, Spent, Refusal>(
  storage: TransactionStorage<Granted, Spent>,
  code: AuthorizationCode,
  judge: IssueJudge<Granted, Spent, Refusal>,
): TransactionPort<IssueRecord<Granted>, never, Refusal> => ({
  judge: (mark) => mapped(storage.find(code), (found) => judge(found, mark)),
  write: (record) => mapped(storage.issue(record), issueWrote),
  revoke: (record) => storage.revoke(record),
});

export const exchangeTransactionPort = <Granted, Spent, Refusal>(
  storage: TransactionStorage<Granted, Spent>,
  code: AuthorizationCode,
  judge: ExchangeJudge<Granted, Spent, Refusal>,
): TransactionPort<ExchangeRecord<Spent>, ReplayRecord, Refusal> => ({
  judge: (mark) => mapped(storage.find(code), (found) => judge(found, mark)),
  write: (record) => mapped(storage.exchange(record), exchangeWrote),
  revoke: (record) => storage.revoke(record),
});

export const issue = <Granted, Spent, Refusal>(
  storage: Storage<Granted, Spent>,
  code: AuthorizationCode,
  judge: IssueJudge<Granted, Spent, Refusal>,
): Promise<Result<Settled<IssueRecord<Granted>, Refusal>, HostError>> => drive(issuePort(storage, code, judge));

export const exchange = <Granted, Spent, Refusal>(
  storage: Storage<Granted, Spent>,
  code: AuthorizationCode,
  judge: ExchangeJudge<Granted, Spent, Refusal>,
): Promise<Result<Settled<ExchangeRecord<Spent>, Refusal>, HostError>> =>
  drive(exchangePort(storage, code, judge));

export const issueInTransaction = <Granted, Spent, Refusal>(
  storage: TransactionStorage<Granted, Spent>,
  code: AuthorizationCode,
  judge: IssueJudge<Granted, Spent, Refusal>,
): Result<Settled<IssueRecord<Granted>, Refusal>, HostError> =>
  driveInTransaction(issueTransactionPort(storage, code, judge));

export const exchangeInTransaction = <Granted, Spent, Refusal>(
  storage: TransactionStorage<Granted, Spent>,
  code: AuthorizationCode,
  judge: ExchangeJudge<Granted, Spent, Refusal>,
): Result<Settled<ExchangeRecord<Spent>, Refusal>, HostError> =>
  driveInTransaction(exchangeTransactionPort(storage, code, judge));
