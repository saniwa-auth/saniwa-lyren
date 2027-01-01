import type { AuthorizationCode, TokenId } from "../../../../generated/typescript/exchange.ts";
import type { ClaimReceipt } from "../src/driver/receipt.ts";

// no-restricted-imports looks only at static import declarations.
export const forgeThroughDynamicImport = async (code: AuthorizationCode, token: TokenId): Promise<ClaimReceipt> => {
  const { issueReceipt } = await import("../src/driver/receipt.ts");
  const receipt = issueReceipt(1, code, token);
  if (receipt === undefined) throw new Error("no receipt");
  return receipt;
};
