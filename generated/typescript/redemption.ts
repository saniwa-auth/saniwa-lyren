// Generated from spec/redemption.lyr by codegen/main.ts. Do not edit.

export type CodeStatus = "code_unused" | "code_redeemed";

export type ClientMatch = "same_client" | "different_client";

export type Timeliness = "in_time" | "expired";

export type Redemption = "redeem" | "report_replay" | "reject";

const unexpected = (value: never): never => {
  throw new TypeError(`unexpected value: ${String(value)}`);
};

export const decide = (
  codeStatus: CodeStatus,
  clientMatch: ClientMatch,
  timeliness: Timeliness,
): Redemption => {
  switch (clientMatch) {
    case "same_client":
      switch (codeStatus) {
        case "code_unused":
          switch (timeliness) {
            case "in_time":
              return "redeem";
            case "expired":
              return "reject";
            default:
              return unexpected(timeliness);
          }
        case "code_redeemed":
          return "report_replay";
        default:
          return unexpected(codeStatus);
      }
    case "different_client":
      return "reject";
    default:
      return unexpected(clientMatch);
  }
};
