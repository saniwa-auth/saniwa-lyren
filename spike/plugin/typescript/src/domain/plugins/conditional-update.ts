import type { Grant } from "../../../../../../generated/typescript/exchange.ts";
import type { ClaimReceipt } from "../../driver/receipt.ts";
import { authorize } from "../authorization.ts";
import type { Answer, Granted, Operation, Plugin, Refusal, Request, Response, Row } from "../contract.ts";
import type { Storage } from "../storage.ts";

//@ declare-type ClientId = string
//@ declare-type TokenId = string
//@ declare-type Time = number
//@ declare-type ClaimReceipt = number
//@ type State
export type Reading = { readonly kind: "reading"; readonly request: Request };
//@ type State
export type Claiming = { readonly kind: "claiming" };
//@ type State
export type Refused = { readonly kind: "refused"; readonly refusal: Refusal };
//@ type State
export type Pending = Reading | Claiming;
//@ type State
export type Compared = Claiming | Refused;
//@ type State
export type Succeeded = { readonly kind: "granted"; readonly receipt: ClaimReceipt };
export type State = Reading | Claiming | Granted | Refused;

function reading(request: Request): Reading {
  //@ verify
  //@ ensures \result.kind === "reading"
  //@ ensures answer(\result).kind !== "granted"
  return { kind: "reading", request };
}

function refused(refusal: Refusal): Refused {
  //@ verify
  //@ ensures \result.kind === "refused"
  return { kind: "refused", refusal };
}

function saw<Record>(from: Reading, row: Row<Record>, decode: (record: Record) => Grant): Compared {
  //@ verify
  //@ requires from.kind === "reading"
  //@ ensures \result.kind === "claiming" || \result.kind === "refused"
  switch (row.kind) {
    case "used":
      return refused("already_used");
    case "unused": {
      const authorization = authorize(decode(row.record), from.request);
      return authorization.kind === "authorized" ? { kind: "claiming" } : refused(authorization.refusal);
    }
    default: {
      const missing: never = row;
      return missing;
    }
  }
}

function claimed(_from: Claiming, receipt: ClaimReceipt): Succeeded {
  //@ verify
  //@ requires _from.kind === "claiming"
  //@ ensures \result.kind === "granted"
  return { kind: "granted", receipt };
}

function missed(from: Pending): Refused {
  //@ verify
  //@ requires from.kind === "reading" || from.kind === "claiming"
  //@ ensures \result.kind === "refused"
  return refused(from.kind === "reading" ? "unknown_code" : "already_used");
}

export const State = { reading, refused, saw, claimed, missed };

export function next<Record>(state: State): Operation<Record> {
  //@ verify
  //@ inline-ensures
  //@ ensures \result.kind !== "write"
  switch (state.kind) {
    case "reading":
      return { kind: "read" };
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

export function resume<Record>(decode: (record: Record) => Grant, state: State, response: Response<Record>): State {
  //@ verify
  //@ ensures answer(\result).kind === "granted" ==> (answer(state).kind === "granted" || response.kind === "claimed")
  if (state.kind === "granted" || state.kind === "refused") return state;
  switch (response.kind) {
    case "saw":
      return state.kind === "reading" ? saw(state, response.row, decode) : refused("unexpected_response");
    case "claimed":
      return state.kind === "claiming" ? claimed(state, response.receipt) : refused("unexpected_response");
    case "missed":
      return missed(state);
    case "wrote":
    case "quiet":
      return refused("unexpected_response");
    default: {
      const missing: never = response;
      return missing;
    }
  }
}

export function answer(state: State): Answer {
  //@ verify
  switch (state.kind) {
    case "reading":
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

export const conditionalUpdate = <Record>(storage: Storage<Record>): Plugin<Record, State> => ({
  storage,
  claims: { singleWinner: "checked_within_bounds", honorsExpiry: storage.expiryEvidence },
  begin: State.reading,
  next,
  resume: (state, response) => resume(storage.decode, state, response),
  answer,
});
