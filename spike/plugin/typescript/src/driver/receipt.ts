import type { AuthorizationCode, TokenId } from "../../../../../generated/typescript/exchange.ts";

export type Settlement = "settled" | "not_issued_or_already_settled" | "claimed_for_another_exchange";

class ClaimReceipt {
  // Membership is by object identity, so a copy or a forged object is never in this set.
  static readonly #unsettled = new WeakSet<ClaimReceipt>();
  readonly #code: AuthorizationCode;
  readonly #token: TokenId;

  private constructor(code: AuthorizationCode, token: TokenId) {
    this.#code = code;
    this.#token = token;
  }

  static issue(updatedRows: unknown, code: AuthorizationCode, token: TokenId): ClaimReceipt | undefined {
    if (updatedRows !== 1) return undefined;
    const receipt = new ClaimReceipt(code, token);
    ClaimReceipt.#unsettled.add(receipt);
    return receipt;
  }

  static settle(receipt: ClaimReceipt, code: AuthorizationCode, token: TokenId): Settlement {
    if (!ClaimReceipt.#unsettled.has(receipt)) return "not_issued_or_already_settled";
    if (receipt.#code !== code || receipt.#token !== token) return "claimed_for_another_exchange";
    ClaimReceipt.#unsettled.delete(receipt);
    return "settled";
  }
}

export type { ClaimReceipt };

export const issueReceipt = (updatedRows: unknown, code: AuthorizationCode, token: TokenId): ClaimReceipt | undefined =>
  ClaimReceipt.issue(updatedRows, code, token);

export const settleReceipt = (receipt: ClaimReceipt, code: AuthorizationCode, token: TokenId): Settlement =>
  ClaimReceipt.settle(receipt, code, token);
