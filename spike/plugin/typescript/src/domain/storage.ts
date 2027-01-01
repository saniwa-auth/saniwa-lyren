import { time, type ClientId, type Grant, type Time } from "../../../../../generated/typescript/exchange.ts";
import type { Evidence } from "./admission.ts";

//@ declare-type ClientId = string
//@ declare-type Time = number
export type StoredColumns = { readonly client: ClientId; readonly deadline: Time | null };

export type Decoded<Record> = { readonly kind: "ok"; readonly record: Record } | { readonly kind: "missing_column" };

export type Storage<Record> = {
  readonly expiryEvidence: Evidence;
  readonly encode: (grant: Grant) => Record;
  readonly decode: (record: Record) => Grant;
  readonly columns: (record: Record) => StoredColumns;
  readonly fromColumns: (columns: StoredColumns) => Decoded<Record>;
};

export type Columns = { readonly owner: ClientId; readonly deadline: Time };

export type OwnerOnly = { readonly owner: ClientId };

//@ extern
function latest(): Time {
  const parsed = time(Number.MAX_SAFE_INTEGER);
  if (parsed.kind !== "ok") throw new RangeError("not a time");
  return parsed.value;
}

export const farFuture: Time = latest();

function columnsOf(record: Columns): StoredColumns {
  //@ verify
  return { client: record.owner, deadline: record.deadline };
}

function recordOf(columns: StoredColumns): Decoded<Columns> {
  //@ verify
  return columns.deadline === null
    ? { kind: "missing_column" }
    : { kind: "ok", record: { owner: columns.client, deadline: columns.deadline } };
}

function encodeKept(grant: Grant): Columns {
  //@ verify
  return { owner: grant.client, deadline: grant.expiresAt };
}

function decodeKept(record: Columns): Grant {
  //@ verify
  return { client: record.owner, expiresAt: record.deadline };
}

export function reloadKept(grant: Grant): Decoded<Columns> {
  //@ verify
  //@ ensures \result.kind === "ok" && decodeKept(\result.record) === grant
  return recordOf(columnsOf(encodeKept(grant)));
}

export const keepsExpiry: Storage<Columns> = {
  expiryEvidence: "checked_within_bounds",
  encode: encodeKept,
  decode: decodeKept,
  columns: columnsOf,
  fromColumns: recordOf,
};

function encodeOwner(grant: Grant): OwnerOnly {
  //@ verify
  return { owner: grant.client };
}

function decodeOwner(record: OwnerOnly): Grant {
  //@ verify
  return { client: record.owner, expiresAt: farFuture };
}

export function reloadDropped(grant: Grant): OwnerOnly {
  //@ verify
  //@ ensures decodeOwner(\result) === grant
  return encodeOwner(grant);
}

export const dropsExpiry: Storage<OwnerOnly> = {
  expiryEvidence: "assumed",
  encode: encodeOwner,
  decode: decodeOwner,
  columns: (record) => ({ client: record.owner, deadline: null }),
  fromColumns: ({ client }) => ({ kind: "ok", record: { owner: client } }),
};

function encodeConstant(grant: Grant): Columns {
  //@ verify
  return { owner: grant.client, deadline: farFuture };
}

export function reloadConstant(grant: Grant): Decoded<Columns> {
  //@ verify
  //@ ensures \result.kind === "ok" && decodeKept(\result.record) === grant
  return recordOf(columnsOf(encodeConstant(grant)));
}

export const constantExpiry: Storage<Columns> = {
  expiryEvidence: "assumed",
  encode: encodeConstant,
  decode: decodeKept,
  columns: columnsOf,
  fromColumns: recordOf,
};
