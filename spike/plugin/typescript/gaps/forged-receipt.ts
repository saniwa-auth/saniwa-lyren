import type { ClaimReceipt } from "../src/driver/receipt.ts";

// Each function type checks and lints, and yields a value typed as a receipt that no claim produced.

export function forgeWithOverload(): ClaimReceipt;
export function forgeWithOverload(): unknown {
  return {};
}

export const copyWithStructuredClone = (receipt: ClaimReceipt): ClaimReceipt => structuredClone(receipt);

export const copyWithObjectAssign = (receipt: ClaimReceipt): ClaimReceipt => Object.assign({}, receipt);
