import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { loadSessions, type Sessions } from "../worker/app/client/sessions.ts";
import { loadCore } from "../worker/app/provider/core.ts";
import { derive, type Derivation } from "../worker/plugins/password.ts";
import { createSchema, maximumRows, type Limits, type Sql } from "../worker/plugins/store.ts";

const generated = new URL("../worker/generated/", import.meta.url);

export const core = loadCore(
  new WebAssembly.Module(readFileSync(new URL("idp.wasm", generated))),
  JSON.parse(readFileSync(new URL("idp.abi.json", generated), "utf8")),
);

export const database = (): Sql => {
  const db = new DatabaseSync(":memory:");
  return {
    all: (query, ...bindings) => db.prepare(query).all(...bindings),
    transaction: (run) => {
      db.exec("BEGIN");
      try {
        const result = run();
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
};

export const clientStore = async (limits: Limits = maximumRows): Promise<{ sql: Sql; sessions: Sessions }> => {
  const sql = database();
  createSchema(sql);
  return { sql, sessions: await loadSessions(sql, limits) };
};

const derived = new Map<string, Uint8Array>();

// Most tests sign in, and each hash would take a fifth of a second.
export const hashing = {
  derive: async (input: Derivation): Promise<Uint8Array> => {
    const key = JSON.stringify(input);
    const known = derived.get(key) ?? derive(input);
    derived.set(key, known);
    return known;
  },
  equal: (one: Uint8Array, other: Uint8Array): boolean => timingSafeEqual(one, other),
};
