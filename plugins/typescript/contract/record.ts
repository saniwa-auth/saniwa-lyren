import { Count, Digest, Fields, FormatVersion, PluginName } from "./brand.ts";
import type { Report } from "./conformance.ts";
import { DEFAULT_RUNS, ITEM_NAMES, type ItemName } from "./items.ts";
import { err, ok, type Result } from "./result.ts";
import { Configuration, InScope } from "./scope.ts";

export const RECORD_FORMAT: FormatVersion = FormatVersion(1);

export type RecordedItem = Readonly<{ name: ItemName; runs: Count; result: "tested" }>;

export type VerificationRecord = Readonly<{
  format: FormatVersion;
  scope: Configuration;
  plugin: PluginName;
  digest: Digest;
  items: readonly RecordedItem[];
}>;

export type ItemError =
  | Readonly<{ kind: "missing_item"; item: ItemName }>
  | Readonly<{ kind: "repeated_item"; item: ItemName }>
  | Readonly<{ kind: "too_few_runs"; item: ItemName; runs: Count; required: Count }>;

export const ItemError = {
  missing: (item: ItemName): ItemError => ({ kind: "missing_item", item }),
  repeated: (item: ItemName): ItemError => ({ kind: "repeated_item", item }),
  tooFewRuns: (item: ItemName, runs: Count, required: Count): ItemError => ({
    kind: "too_few_runs",
    item,
    runs,
    required,
  }),
} as const;

export type CompositionError =
  | ItemError
  | Readonly<{ kind: "violated"; item: ItemName; violated: Count }>
  | Readonly<{ kind: "unsettled"; item: ItemName; unsettled: Count }>;

export const CompositionError = {
  violated: (item: ItemName, violated: Count): CompositionError => ({ kind: "violated", item, violated }),
  unsettled: (item: ItemName, unsettled: Count): CompositionError => ({ kind: "unsettled", item, unsettled }),
} as const;

const recordedItem = (name: ItemName, runs: Count): RecordedItem => ({ name, runs, result: "tested" });

const parsedItem = (value: unknown): RecordedItem | undefined => {
  const fields = Fields.of(value);
  const name = ITEM_NAMES.find((candidate) => candidate === fields?.["name"]);
  const runs = Count.parse(fields?.["runs"]);
  if (name === undefined || runs === undefined || fields?.["result"] !== "tested") return undefined;
  return recordedItem(name, runs);
};

export const VerificationRecord = {
  checkItems: (items: readonly RecordedItem[]): Result<readonly RecordedItem[], ItemError> => {
    for (const name of ITEM_NAMES) {
      const [item, second] = items.filter((candidate) => candidate.name === name);
      if (item === undefined) return err(ItemError.missing(name));
      if (second !== undefined) return err(ItemError.repeated(name));
      const required = DEFAULT_RUNS[name];
      if (item.runs < required) return err(ItemError.tooFewRuns(name, item.runs, required));
    }
    return ok(items);
  },

  compose: (
    inScope: InScope,
    plugin: PluginName,
    digest: Digest,
    report: Report,
  ): Result<VerificationRecord, CompositionError> => {
    const violated = report.items.find((item) => item.violated > 0);
    if (violated !== undefined) return err(CompositionError.violated(violated.name, Count.of(violated.violated)));
    // Every supported storage runs its transactions synchronously, so no request may give up.
    const gaveUp = report.items.find((item) => item.unsettled > 0);
    if (gaveUp !== undefined) return err(CompositionError.unsettled(gaveUp.name, Count.of(gaveUp.unsettled)));
    const checked = VerificationRecord.checkItems(
      report.items.map((item) => recordedItem(item.name, Count.of(item.runs))),
    );
    if (checked.kind === "err") return checked;
    const scope = InScope.configuration(inScope);
    return ok({ format: RECORD_FORMAT, scope, plugin, digest, items: checked.value });
  },

  parse: (value: unknown): Result<VerificationRecord, "unreadable_record"> => {
    const fields = Fields.of(value);
    if (fields === undefined || fields["format"] !== RECORD_FORMAT || !Array.isArray(fields["items"])) {
      return err("unreadable_record");
    }
    const scope = Configuration.parse(fields["scope"]);
    const plugin = PluginName.parse(fields["plugin"]);
    const digest = Digest.parse(fields["digest"]);
    const parsed = fields["items"].map(parsedItem);
    const items = parsed.filter((item) => item !== undefined);
    if (scope === undefined || plugin === undefined || digest === undefined || items.length !== parsed.length) {
      return err("unreadable_record");
    }
    return ok({ format: RECORD_FORMAT, scope, plugin, digest, items });
  },
} as const;
