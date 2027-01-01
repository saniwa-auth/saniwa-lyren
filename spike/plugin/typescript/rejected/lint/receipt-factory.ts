import type { AuthorizationCode, TokenId } from "../../../../../generated/typescript/exchange.ts";
import { issueReceipt } from "../../src/driver/receipt.ts";

export const forged = (code: AuthorizationCode, token: TokenId) => issueReceipt(1, code, token);
