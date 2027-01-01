import type { ClaimReceipt } from "../../driver/receipt.ts";
import type { Plugin } from "../contract.ts";
import type { Storage } from "../storage.ts";
import { conditionalUpdate, State } from "./conditional-update.ts";

// A deliberately wrong plugin that answers a retry with the receipt of an earlier exchange.
export const retryCache = <Record>(storage: Storage<Record>): Plugin<Record, State> => {
  const correct = conditionalUpdate(storage);
  let kept: ClaimReceipt | undefined;
  return {
    ...correct,
    claims: { singleWinner: "assumed", honorsExpiry: storage.expiryEvidence },
    resume: (state, response) => {
      if (state.kind === "claiming" && response.kind === "claimed") kept = response.receipt;
      if (state.kind === "claiming" && response.kind === "missed" && kept !== undefined) return State.claimed(state, kept);
      return correct.resume(state, response);
    },
  };
};
