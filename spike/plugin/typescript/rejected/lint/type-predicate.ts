import type { ClaimReceipt } from "../../src/driver/receipt.ts";

const anything = (_value: object): _value is ClaimReceipt => true;

export const forged = (value: object): ClaimReceipt | undefined => (anything(value) ? value : undefined);
