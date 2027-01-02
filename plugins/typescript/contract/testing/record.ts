import { Digest, PluginName } from "../brand.ts";
import type { Report, ReportItem } from "../conformance.ts";
import { DEFAULT_RUNS, ITEM_NAMES } from "../items.ts";
import { VerificationRecord } from "../record.ts";
import { InScope, SUPPORTED } from "../scope.ts";

export const passing: Report = {
  items: ITEM_NAMES.map(
    (name): ReportItem => ({ name, runs: DEFAULT_RUNS[name], violations: [], violated: 0, unsettled: 0 }),
  ),
};

export const digest = Digest.of(`sha256:${"0".repeat(64)}`);

export const inScope = (): InScope => {
  const established = InScope.establish(SUPPORTED);
  if (established.kind === "err") throw new TypeError("the supported configuration is out of scope");
  return established.value;
};

export const recordOf = (plugin: string): VerificationRecord => {
  const composed = VerificationRecord.compose(inScope(), PluginName.of(plugin), digest, passing);
  if (composed.kind === "err") throw new TypeError(`no record: ${composed.error.kind}`);
  return composed.value;
};
