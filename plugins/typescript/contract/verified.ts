import type { PluginName } from "./brand.ts";
import { exchangeInTransaction, issueInTransaction } from "./host.ts";
import type { Operations, Plugin } from "./plugin.ts";
import { VerificationRecord, type ItemError } from "./record.ts";
import { err, ok, type Result } from "./result.ts";
import { InScope, type OutOfScope } from "./scope.ts";

export type VerificationError =
  | Readonly<{ kind: "missing_record" }>
  | Readonly<{ kind: "unreadable_record" }>
  | Readonly<{ kind: "unsupported_configuration"; reason: OutOfScope }>
  | Readonly<{ kind: "another_plugin"; recorded: PluginName }>
  | Readonly<{ kind: "incomplete_items"; reason: ItemError }>;

export const VerificationError = {
  missingRecord: (): VerificationError => ({ kind: "missing_record" }),
  unreadableRecord: (): VerificationError => ({ kind: "unreadable_record" }),
  unsupportedConfiguration: (reason: OutOfScope): VerificationError => ({ kind: "unsupported_configuration", reason }),
  anotherPlugin: (recorded: PluginName): VerificationError => ({ kind: "another_plugin", recorded }),
  incompleteItems: (reason: ItemError): VerificationError => ({ kind: "incomplete_items", reason }),
} as const;

const verified: unique symbol = Symbol("verified");
const connected: unique symbol = Symbol("connected");

export type Verified<Context, Granted, Spent> = Readonly<{ [verified]: Plugin<Context, Granted, Spent> }>;

export type Provider<Context, Granted, Spent> = Operations<Context, Granted, Spent> &
  Readonly<{ kind: "verified"; [connected]: true }>;

export const Verified = {
  of: <Context, Granted, Spent>(
    record: unknown,
    plugin: Plugin<Context, Granted, Spent>,
  ): Result<Verified<Context, Granted, Spent>, VerificationError> => {
    if (record === undefined || record === null) return err(VerificationError.missingRecord());
    const parsed = VerificationRecord.parse(record);
    if (parsed.kind === "err") return err(VerificationError.unreadableRecord());
    const { scope, items } = parsed.value;
    const inScope = InScope.establish(scope);
    if (inScope.kind === "err") return err(VerificationError.unsupportedConfiguration(inScope.error));
    if (parsed.value.plugin !== plugin.name) return err(VerificationError.anotherPlugin(parsed.value.plugin));
    const checked = VerificationRecord.checkItems(items);
    if (checked.kind === "err") return err(VerificationError.incompleteItems(checked.error));
    return ok({ [verified]: plugin });
  },
} as const;

export const connect = <Context, Granted, Spent>(
  checked: Verified<Context, Granted, Spent>,
): Provider<Context, Granted, Spent> => {
  const plugin = checked[verified];
  return {
    kind: "verified",
    [connected]: true,
    issue: (context, issuance, judge) => issueInTransaction(plugin.open(context), issuance, judge),
    exchange: (context, presentation, judge) => exchangeInTransaction(plugin.open(context), presentation, judge),
  };
};
