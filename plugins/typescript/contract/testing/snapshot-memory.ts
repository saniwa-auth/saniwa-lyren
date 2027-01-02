import type { Subject } from "../conformance.ts";
import { err, ok, type Result } from "../result.ts";
import type { AuthorizationCode, Grant, Spent } from "../rules.ts";
import { Found, StorageError, type Storage } from "../storage.ts";
import { memoryStorage, memorySubject, turn, type Tables } from "./memory.ts";

export type Conflict = "first_committer_wins" | "row_held_until_commit" | "every_overlap_aborts";

const CONFLICTS: readonly Conflict[] = ["first_committer_wins", "row_held_until_commit", "every_overlap_aborts"];

// Long enough for a request to use up its retries while the row is still held.
const HELD_TURNS = 500;

type Planned<Value> =
  | Readonly<{ kind: "answer"; value: Value }>
  | Readonly<{ kind: "write"; value: Value; apply: () => void }>;

const Planned = {
  answer: <Value>(value: Value): Planned<Value> => ({ kind: "answer", value }),
  write: <Value>(value: Value, apply: () => void): Planned<Value> => ({ kind: "write", value, apply }),
} as const;

type Row = Readonly<{
  conflict: Conflict;
  open: Set<symbol>;
  doomed: Set<symbol>;
  committed: Set<symbol>;
}>;

const snapshotStorage = (
  tables: Tables,
  rows: Map<AuthorizationCode, Row>,
  leaking: readonly Conflict[],
): Storage<Grant, Spent> => {
  const rowOf = (code: AuthorizationCode): Row => {
    const row = rows.get(code) ?? {
      conflict: CONFLICTS[rows.size % CONFLICTS.length] ?? "first_committer_wins",
      open: new Set<symbol>(),
      doomed: new Set<symbol>(),
      committed: new Set<symbol>(),
    };
    rows.set(code, row);
    return row;
  };
  const commit = async <Value>(
    code: AuthorizationCode,
    plan: () => Planned<Value>,
  ): Promise<Result<Value, StorageError>> => {
    await turn();
    const row = rowOf(code);
    const planned = plan();
    if (planned.kind === "answer") return ok(planned.value);
    const abort = () => {
      if (leaking.includes(row.conflict)) planned.apply();
      return err(StorageError.serialization());
    };
    if (row.conflict === "row_held_until_commit" && row.open.size > 0) return abort();
    const writer = Symbol();
    const snapshot = row.committed.size;
    row.open.add(writer);
    if (row.conflict === "every_overlap_aborts" && row.open.size > 1) {
      for (const overlapping of row.open) row.doomed.add(overlapping);
    }
    const turns = row.conflict === "row_held_until_commit" ? HELD_TURNS : 1;
    for (let count = 0; count < turns; count += 1) await turn();
    row.open.delete(writer);
    if (row.doomed.has(writer) || row.committed.size !== snapshot) return abort();
    row.committed.add(writer);
    planned.apply();
    return ok(planned.value);
  };
  return {
    issue: ({ code, granted }) =>
      commit(code, () =>
        tables.codes.has(code)
          ? Planned.answer("already_registered")
          : Planned.write("saved", () => tables.codes.set(code, Found.unused(granted))),
      ),
    find: memoryStorage(tables).find,
    exchange: ({ code, token, spent }) =>
      commit(code, () => {
        if (tables.codes.get(code)?.kind !== "unused") return Planned.answer("code_not_unused");
        if (tables.tokens.has(token)) return Planned.answer("token_taken");
        return Planned.write("exchanged", () => {
          tables.codes.set(code, Found.used(spent));
          tables.tokens.set(token, { code, client: spent.granted.client, status: "active" });
        });
      }),
    revoke: ({ code, token }) =>
      commit(code, () => {
        const issued = tables.tokens.get(token);
        if (issued?.code !== code) return Planned.answer("token_not_recorded");
        if (issued.status === "revoked") return Planned.answer("revoked");
        return Planned.write("revoked", () => tables.tokens.set(token, { ...issued, status: "revoked" }));
      }),
  };
};

export const snapshotSubject = (leaking: readonly Conflict[] = []): Subject<Grant, Spent> => {
  const rows = new Map<AuthorizationCode, Row>();
  return memorySubject((tables) => snapshotStorage(tables, rows, leaking));
};
