import { matchClient, timelinessAt, type Grant } from "../../../../../generated/typescript/exchange.ts";
import type { Authorization, Request } from "./contract.ts";

export const authorize = (grant: Grant, request: Request): Authorization => {
  const clientMatch = matchClient(request.client, grant.client);
  switch (clientMatch) {
    case "different_client":
      return { kind: "refused", refusal: "other_client" };
    case "same_client": {
      const timeliness = timelinessAt(request.now, grant.expiresAt);
      switch (timeliness) {
        case "expired":
          return { kind: "refused", refusal: "expired" };
        case "in_time":
          return { kind: "authorized", grant };
        default: {
          const missing: never = timeliness;
          return missing;
        }
      }
    }
    default: {
      const missing: never = clientMatch;
      return missing;
    }
  }
};
