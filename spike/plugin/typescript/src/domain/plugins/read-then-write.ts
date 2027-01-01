import type { Grant } from "../../../../../../generated/typescript/exchange.ts";
import { authorize } from "../authorization.ts";
import type { LooseAnswer, LoosePlugin, LooseResponse, Operation, Refusal, Request, Row } from "../contract.ts";
import type { Storage } from "../storage.ts";

//@ declare-type ClientId = string
//@ declare-type TokenId = string
//@ declare-type Time = number
export type State<Record> =
  | { readonly kind: "reading"; readonly request: Request }
  | { readonly kind: "writing"; readonly row: Row<Record> }
  | { readonly kind: "granted" }
  | { readonly kind: "refused"; readonly refusal: Refusal };

function reading<Record>(request: Request): State<Record> {
  return { kind: "reading", request };
}

function refused<Record>(refusal: Refusal): State<Record> {
  return { kind: "refused", refusal };
}

function saw<Record>(request: Request, row: Row<Record>, decode: (record: Record) => Grant): State<Record> {
  //@ verify
  //@ ensures \result.kind === "writing" || \result.kind === "refused"
  switch (row.kind) {
    case "used":
      return { kind: "refused", refusal: "already_used" };
    case "unused": {
      const authorization = authorize(decode(row.record), request);
      return authorization.kind === "authorized"
        ? { kind: "writing", row: { kind: "used", record: row.record, by: request.token } }
        : { kind: "refused", refusal: authorization.refusal };
    }
    default: {
      const missing: never = row;
      return missing;
    }
  }
}

export const State = { reading, refused, saw };

export function next<Record>(state: State<Record>): Operation<Record> {
  //@ verify
  //@ ensures \result.kind !== "write"
  switch (state.kind) {
    case "reading":
      return { kind: "read" };
    case "writing":
      return { kind: "write", row: state.row };
    case "granted":
    case "refused":
      return { kind: "rest" };
    default: {
      const missing: never = state;
      return missing;
    }
  }
}

export function resume<Record>(decode: (record: Record) => Grant, state: State<Record>, response: LooseResponse<Record>): State<Record> {
  //@ verify
  //@ ensures answer(\result).kind === "granted" ==> (answer(state).kind === "granted" || response.kind === "claimed")
  if (state.kind === "granted" || state.kind === "refused") return state;
  if (state.kind === "reading" && response.kind === "saw") return saw(state.request, response.row, decode);
  if (state.kind === "writing" && response.kind === "wrote") return { kind: "granted" };
  return { kind: "refused", refusal: "unexpected_response" };
}

export function answer<Record>(state: State<Record>): LooseAnswer {
  //@ verify
  switch (state.kind) {
    case "reading":
    case "writing":
      return { kind: "pending" };
    case "granted":
      return { kind: "granted" };
    case "refused":
      return { kind: "refused", refusal: state.refusal };
    default: {
      const missing: never = state;
      return missing;
    }
  }
}

export const readThenWrite = <Record>(storage: Storage<Record>): LoosePlugin<Record, State<Record>> => ({
  storage,
  begin: State.reading,
  next,
  resume: (state, response) => resume(storage.decode, state, response),
  answer,
});
