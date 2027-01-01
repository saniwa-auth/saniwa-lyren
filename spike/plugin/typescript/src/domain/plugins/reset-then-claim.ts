import type { Grant } from "../../../../../../generated/typescript/exchange.ts";
import type { ClaimReceipt } from "../../driver/receipt.ts";
import { authorize } from "../authorization.ts";
import type { Answer, Operation, Plugin, Refusal, Request, Response } from "../contract.ts";
import type { Storage } from "../storage.ts";

//@ declare-type ClientId = string
//@ declare-type TokenId = string
//@ declare-type Time = number
//@ declare-type ClaimReceipt = number
export type State<Record> =
  | { readonly kind: "reading"; readonly request: Request }
  | { readonly kind: "resetting"; readonly record: Record }
  | { readonly kind: "claiming" }
  | { readonly kind: "granted"; readonly receipt: ClaimReceipt }
  | { readonly kind: "refused"; readonly refusal: Refusal };

function reading<Record>(request: Request): State<Record> {
  return { kind: "reading", request };
}

function refused<Record>(refusal: Refusal): State<Record> {
  return { kind: "refused", refusal };
}

export const State = { reading, refused };

export function next<Record>(state: State<Record>): Operation<Record> {
  //@ verify
  //@ ensures \result.kind !== "write"
  switch (state.kind) {
    case "reading":
      return { kind: "read" };
    case "resetting":
      return { kind: "write", row: { kind: "unused", record: state.record } };
    case "claiming":
      return { kind: "claim" };
    case "granted":
    case "refused":
      return { kind: "rest" };
    default: {
      const missing: never = state;
      return missing;
    }
  }
}

export function resume<Record>(decode: (record: Record) => Grant, state: State<Record>, response: Response<Record>): State<Record> {
  //@ verify
  //@ ensures answer(\result).kind === "granted" ==> (answer(state).kind === "granted" || response.kind === "claimed")
  if (state.kind === "granted" || state.kind === "refused") return state;
  if (state.kind === "reading" && response.kind === "saw") {
    const row = response.row;
    const authorization = authorize(decode(row.record), state.request);
    return authorization.kind === "authorized"
      ? { kind: "resetting", record: row.record }
      : { kind: "refused", refusal: authorization.refusal };
  }
  if (state.kind === "resetting" && response.kind === "wrote") return { kind: "claiming" };
  if (state.kind === "claiming" && response.kind === "claimed") return { kind: "granted", receipt: response.receipt };
  return { kind: "refused", refusal: "unexpected_response" };
}

export function answer<Record>(state: State<Record>): Answer {
  //@ verify
  switch (state.kind) {
    case "reading":
    case "resetting":
    case "claiming":
      return { kind: "pending" };
    case "granted":
      return { kind: "granted", receipt: state.receipt };
    case "refused":
      return { kind: "refused", refusal: state.refusal };
    default: {
      const missing: never = state;
      return missing;
    }
  }
}

// A deliberately wrong plugin that satisfies the receipt types and still breaks single use.
export const resetThenClaim = <Record>(storage: Storage<Record>): Plugin<Record, State<Record>> => ({
  storage,
  claims: { singleWinner: "assumed", honorsExpiry: storage.expiryEvidence },
  begin: State.reading,
  next,
  resume: (state, response) => resume(storage.decode, state, response),
  answer,
});
