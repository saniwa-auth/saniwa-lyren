import { exchangeInTransaction, issueInTransaction } from "./host.ts";
import type { Operations, Plugin } from "./plugin.ts";

export type UnverifiedProvider<Context, Granted, Spent> = Operations<Context, Granted, Spent> &
  Readonly<{ kind: "unverified" }>;

export const connectUnverified = <Context, Granted, Spent>(
  plugin: Plugin<Context, Granted, Spent>,
): UnverifiedProvider<Context, Granted, Spent> => ({
  kind: "unverified",
  issue: (context, issuance, judge) => issueInTransaction(plugin.open(context), issuance, judge),
  exchange: (context, presentation, judge) => exchangeInTransaction(plugin.open(context), presentation, judge),
});
