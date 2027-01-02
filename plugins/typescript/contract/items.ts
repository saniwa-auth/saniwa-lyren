import { Count } from "./brand.ts";

export type ItemName =
  | "operations"
  | "sequential"
  | "concurrent_issue"
  | "interleavings"
  | "concurrent_exchange"
  | "replay_during_exchange"
  | "expiry_and_reread"
  | "identifiers";

export const ITEM_NAMES: readonly ItemName[] = [
  "operations",
  "sequential",
  "concurrent_issue",
  "interleavings",
  "concurrent_exchange",
  "replay_during_exchange",
  "expiry_and_reread",
  "identifiers",
];

export const DEFAULT_RUNS: Readonly<Record<ItemName, Count>> = {
  operations: Count.of(25),
  sequential: Count.of(60),
  concurrent_issue: Count.of(200),
  interleavings: Count.of(6),
  concurrent_exchange: Count.of(200),
  replay_during_exchange: Count.of(500),
  expiry_and_reread: Count.of(330),
  identifiers: Count.of(84),
};
