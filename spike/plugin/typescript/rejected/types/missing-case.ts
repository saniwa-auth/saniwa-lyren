import type { Refusal } from "../../src/domain/contract.ts";

export const retryable = (refusal: Refusal) => {
  switch (refusal) {
    case "unknown_code":
    case "other_client":
    case "expired":
    case "already_used":
      return "no";
    default: {
      const missing: never = refusal;
      return missing;
    }
  }
};
