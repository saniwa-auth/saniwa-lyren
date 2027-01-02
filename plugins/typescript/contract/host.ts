import {
  drive,
  driveInTransaction,
  Judgement,
  type HostError,
  type Port,
  type Settled,
  type TokenMark,
  type TransactionPort,
  type TransactionSettled,
  type Unrevoked,
  type Wrote,
} from "./flow.ts";
import { ok, type Result } from "./result.ts";
import type { AuthorizationCode } from "./rules.ts";
import {
  ExchangeRecord,
  IssueRecord,
  ReplayRecord,
  type ExchangeWrite,
  type Exchanged,
  type Found,
  type Issued,
  type RevocationWrite,
  type Storage,
  type TransactionStorage,
} from "./storage.ts";

export type Coded = Readonly<{ code: AuthorizationCode }>;

export type Judge<Presented, Granted, Spent, Write, Revoke, Refusal> = (
  presented: Presented,
  found: Found<Granted, Spent>,
  mark: TokenMark,
) => Judgement<Write, Revoke, Refusal>;

export type IssueJudge<Presented, Granted, Spent, Refusal> = Judge<Presented, Granted, Spent, Granted, never, Refusal>;

export type ExchangeJudge<Presented, Granted, Spent, Refusal> = Judge<
  Presented,
  Granted,
  Spent,
  ExchangeWrite<Spent>,
  RevocationWrite,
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

const issueJudged = <Presented extends Coded, Granted, Spent, Refusal>(
  presented: Presented,
  judge: IssueJudge<Presented, Granted, Spent, Refusal>,
) => {
  const { code } = presented;
  return {
    code,
    judged: (found: Found<Granted, Spent>, mark: TokenMark): Judgement<IssueRecord<Granted>, never, Refusal> =>
      Judgement.map(
        judge(presented, found, mark),
        (granted) => IssueRecord.of(code, granted),
        (none) => none,
      ),
  };
};

const exchangeJudged = <Presented extends Coded, Granted, Spent, Refusal>(
  presented: Presented,
  judge: ExchangeJudge<Presented, Granted, Spent, Refusal>,
) => {
  const { code } = presented;
  return {
    code,
    judged: (
      found: Found<Granted, Spent>,
      mark: TokenMark,
    ): Judgement<ExchangeRecord<Spent>, ReplayRecord, Refusal> =>
      Judgement.map(
        judge(presented, found, mark),
        ({ token, spent }) => ExchangeRecord.of(code, token, spent),
        ({ token }) => ReplayRecord.of(code, token),
      ),
  };
};

export const issuePort = <Presented extends Coded, Granted, Spent, Refusal>(
  storage: Storage<Granted, Spent>,
  issuance: Presented,
  judge: IssueJudge<Presented, Granted, Spent, Refusal>,
): Port<IssueRecord<Granted>, never, Refusal> => {
  const { code, judged } = issueJudged(issuance, judge);
  return {
    judge: async (mark) => mapped(await storage.find(code), (found) => judged(found, mark)),
    write: async (record) => mapped(await storage.issue(record), issueWrote),
    revoke: (record) => storage.revoke(record),
  };
};

export const exchangePort = <Presented extends Coded, Granted, Spent, Refusal>(
  storage: Storage<Granted, Spent>,
  presentation: Presented,
  judge: ExchangeJudge<Presented, Granted, Spent, Refusal>,
): Port<ExchangeRecord<Spent>, ReplayRecord, Refusal> => {
  const { code, judged } = exchangeJudged(presentation, judge);
  return {
    judge: async (mark) => mapped(await storage.find(code), (found) => judged(found, mark)),
    write: async (record) => mapped(await storage.exchange(record), exchangeWrote),
    revoke: (record) => storage.revoke(record),
  };
};

export const issueTransactionPort = <Presented extends Coded, Granted, Spent, Refusal>(
  storage: TransactionStorage<Granted, Spent>,
  issuance: Presented,
  judge: IssueJudge<Presented, Granted, Spent, Refusal>,
): TransactionPort<IssueRecord<Granted>, never, Refusal> => {
  const { code, judged } = issueJudged(issuance, judge);
  return {
    judge: (mark) => mapped(storage.find(code), (found) => judged(found, mark)),
    write: (record) => mapped(storage.issue(record), issueWrote),
    revoke: (record) => storage.revoke(record),
  };
};

export const exchangeTransactionPort = <Presented extends Coded, Granted, Spent, Refusal>(
  storage: TransactionStorage<Granted, Spent>,
  presentation: Presented,
  judge: ExchangeJudge<Presented, Granted, Spent, Refusal>,
): TransactionPort<ExchangeRecord<Spent>, ReplayRecord, Refusal> => {
  const { code, judged } = exchangeJudged(presentation, judge);
  return {
    judge: (mark) => mapped(storage.find(code), (found) => judged(found, mark)),
    write: (record) => mapped(storage.exchange(record), exchangeWrote),
    revoke: (record) => storage.revoke(record),
  };
};

const unrevoked = <Write, Refusal>(
  settled: Settled<Write, never, Refusal> | TransactionSettled<Write, never, Refusal>,
): Unrevoked<Write, Refusal> => {
  switch (settled.kind) {
    case "granted":
    case "refused":
      return settled;
    case "revoked":
    case "revocation_to_commit":
      return settled.record satisfies never;
    default:
      return settled satisfies never;
  }
};

export const issue = async <Presented extends Coded, Granted, Spent, Refusal>(
  storage: Storage<Granted, Spent>,
  issuance: Presented,
  judge: IssueJudge<Presented, Granted, Spent, Refusal>,
): Promise<Result<Unrevoked<IssueRecord<Granted>, Refusal>, HostError>> =>
  mapped(await drive(issuePort(storage, issuance, judge)), unrevoked);

export const exchange = <Presented extends Coded, Granted, Spent, Refusal>(
  storage: Storage<Granted, Spent>,
  presentation: Presented,
  judge: ExchangeJudge<Presented, Granted, Spent, Refusal>,
): Promise<Result<Settled<ExchangeRecord<Spent>, ReplayRecord, Refusal>, HostError>> =>
  drive(exchangePort(storage, presentation, judge));

export const issueInTransaction = <Presented extends Coded, Granted, Spent, Refusal>(
  storage: TransactionStorage<Granted, Spent>,
  issuance: Presented,
  judge: IssueJudge<Presented, Granted, Spent, Refusal>,
): Result<Unrevoked<IssueRecord<Granted>, Refusal>, HostError> =>
  mapped(driveInTransaction(issueTransactionPort(storage, issuance, judge)), unrevoked);

export const exchangeInTransaction = <Presented extends Coded, Granted, Spent, Refusal>(
  storage: TransactionStorage<Granted, Spent>,
  presentation: Presented,
  judge: ExchangeJudge<Presented, Granted, Spent, Refusal>,
): Result<TransactionSettled<ExchangeRecord<Spent>, ReplayRecord, Refusal>, HostError> =>
  driveInTransaction(exchangeTransactionPort(storage, presentation, judge));
