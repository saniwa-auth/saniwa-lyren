import type { PluginName } from "./brand.ts";
import type { HostError, Settled } from "./flow.ts";
import type { ExchangeJudge, IssueJudge } from "./host.ts";
import type { Result } from "./result.ts";
import type { AuthorizationCode } from "./rules.ts";
import type { ExchangeRecord, IssueRecord, TransactionStorage } from "./storage.ts";

export type Plugin<Context, Granted, Spent> = Readonly<{
  name: PluginName;
  open: (context: Context) => TransactionStorage<Granted, Spent>;
}>;

export type Operations<Context, Granted, Spent> = Readonly<{
  issue: <Refusal>(
    context: Context,
    code: AuthorizationCode,
    judge: IssueJudge<Granted, Spent, Refusal>,
  ) => Result<Settled<IssueRecord<Granted>, Refusal>, HostError>;
  exchange: <Refusal>(
    context: Context,
    code: AuthorizationCode,
    judge: ExchangeJudge<Granted, Spent, Refusal>,
  ) => Result<Settled<ExchangeRecord<Spent>, Refusal>, HostError>;
}>;
