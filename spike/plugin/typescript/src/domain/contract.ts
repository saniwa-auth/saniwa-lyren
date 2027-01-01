import type { ClientId, Grant, Time, TokenId } from "../../../../../generated/typescript/exchange.ts";
import type { ClaimReceipt } from "../driver/receipt.ts";
import type { Claims } from "./admission.ts";
import type { Storage } from "./storage.ts";

export type Request = { readonly client: ClientId; readonly token: TokenId; readonly now: Time };

export const Request = {
  of: (client: ClientId, token: TokenId, now: Time): Request => ({ client, token, now }),
};

export type Refusal = "unknown_code" | "other_client" | "expired" | "already_used" | "unexpected_response";

export type Row<Record> =
  | { readonly kind: "unused"; readonly record: Record }
  | { readonly kind: "used"; readonly record: Record; readonly by: TokenId };
export type UnusedRow<Record> = Extract<Row<Record>, { readonly kind: "unused" }>;
export type UsedRow<Record> = Extract<Row<Record>, { readonly kind: "used" }>;

export const Row = {
  unused: <Record>(record: Record): UnusedRow<Record> => ({ kind: "unused", record }),
  used: <Record>(record: Record, by: TokenId): UsedRow<Record> => ({ kind: "used", record, by }),
  markUsed: <Record>(row: UnusedRow<Record>, by: TokenId): UsedRow<Record> => ({ kind: "used", record: row.record, by }),
};

export type Operation<Record> =
  | { readonly kind: "read" }
  | { readonly kind: "write"; readonly row: Row<Record> }
  | { readonly kind: "claim" }
  | { readonly kind: "rest" };

export type Response<Record> =
  | { readonly kind: "saw"; readonly row: Row<Record> }
  | { readonly kind: "wrote" }
  | { readonly kind: "claimed"; readonly receipt: ClaimReceipt }
  | { readonly kind: "missed" }
  | { readonly kind: "quiet" };

export const Response = {
  saw: <Record>(row: Row<Record>): Response<Record> => ({ kind: "saw", row }),
  wrote: <Record>(): Response<Record> => ({ kind: "wrote" }),
  claimed: <Record>(receipt: ClaimReceipt): Response<Record> => ({ kind: "claimed", receipt }),
  missed: <Record>(): Response<Record> => ({ kind: "missed" }),
  quiet: <Record>(): Response<Record> => ({ kind: "quiet" }),
};

export type Granted = { readonly kind: "granted"; readonly receipt: ClaimReceipt };

export type Answer =
  | { readonly kind: "pending" }
  | Granted
  | { readonly kind: "refused"; readonly refusal: Refusal };

export type Plugin<Record, State> = {
  readonly storage: Storage<Record>;
  readonly claims: Claims;
  readonly begin: (request: Request) => State;
  readonly next: (state: State) => Operation<Record>;
  readonly resume: (state: State, response: Response<Record>) => State;
  readonly answer: (state: State) => Answer;
};

export type Authorization = { readonly kind: "authorized"; readonly grant: Grant } | { readonly kind: "refused"; readonly refusal: Refusal };

// The loose contract exists only to show what is lost without receipts.
export type LooseResponse<Record> =
  | { readonly kind: "saw"; readonly row: Row<Record> }
  | { readonly kind: "wrote" }
  | { readonly kind: "claimed" }
  | { readonly kind: "missed" }
  | { readonly kind: "quiet" };

export const LooseResponse = {
  saw: <Record>(row: Row<Record>): LooseResponse<Record> => ({ kind: "saw", row }),
  wrote: <Record>(): LooseResponse<Record> => ({ kind: "wrote" }),
  claimed: <Record>(): LooseResponse<Record> => ({ kind: "claimed" }),
  missed: <Record>(): LooseResponse<Record> => ({ kind: "missed" }),
  quiet: <Record>(): LooseResponse<Record> => ({ kind: "quiet" }),
};

export type LooseAnswer =
  | { readonly kind: "pending" }
  | { readonly kind: "granted" }
  | { readonly kind: "refused"; readonly refusal: Refusal };

export type LoosePlugin<Record, State> = {
  readonly storage: Storage<Record>;
  readonly begin: (request: Request) => State;
  readonly next: (state: State) => Operation<Record>;
  readonly resume: (state: State, response: LooseResponse<Record>) => State;
  readonly answer: (state: State) => LooseAnswer;
};
