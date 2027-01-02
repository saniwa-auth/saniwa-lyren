import type { PluginName } from "./brand.ts";
import type { HostError, TransactionSettled, Unrevoked } from "./flow.ts";
import type { Coded, ExchangeJudge, IssueJudge } from "./host.ts";
import type { Result } from "./result.ts";
import type { ExchangeRecord, IssueRecord, ReplayRecord, TransactionStorage } from "./storage.ts";

export type Plugin<Context, Granted, Spent> = Readonly<{
  name: PluginName;
  open: (context: Context) => TransactionStorage<Granted, Spent>;
}>;

export type Operations<Context, Granted, Spent> = Readonly<{
  issue: <Presented extends Coded, Refusal>(
    context: Context,
    issuance: Presented,
    judge: IssueJudge<Presented, Granted, Spent, Refusal>,
  ) => Result<Unrevoked<IssueRecord<Granted>, Refusal>, HostError>;
  exchange: <Presented extends Coded, Refusal>(
    context: Context,
    presentation: Presented,
    judge: ExchangeJudge<Presented, Granted, Spent, Refusal>,
  ) => Result<TransactionSettled<ExchangeRecord<Spent>, ReplayRecord, Refusal>, HostError>;
}>;
