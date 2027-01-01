import type { ClaimReceipt } from "../../src/driver/receipt.ts";
import { State, type Reading } from "../../src/domain/plugins/conditional-update.ts";

export const skip = (reading: Reading, receipt: ClaimReceipt) => State.claimed(reading, receipt);
