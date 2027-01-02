import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { connectUnverified } from "../../plugins/typescript/contract/development.ts";
import { loadSessions, type Sessions } from "../worker/app/client/sessions.ts";
import { codeStorage } from "../worker/app/provider/code-storage.ts";
import { loadCore } from "../worker/app/provider/core.ts";
import { derive, type Derivation } from "../worker/plugins/password.ts";
import { createSchema, maximumRows, type Limits, type Sql } from "../worker/plugins/store.ts";
import { database } from "./database.ts";

const generated = new URL("../worker/generated/", import.meta.url);

export const core = loadCore(
  new WebAssembly.Module(readFileSync(new URL("idp.wasm", generated))),
  JSON.parse(readFileSync(new URL("idp.abi.json", generated), "utf8")),
);

export { database };

export const clientStore = async (limits: Limits = maximumRows): Promise<{ sql: Sql; sessions: Sessions }> => {
  const sql = database();
  createSchema(sql);
  return { sql, sessions: await loadSessions(sql, limits) };
};

const derived = new Map<string, Uint8Array>();

// Most tests sign in, and each hash would take a fifth of a second.
export const hashing = {
  codes: connectUnverified(codeStorage),
  derive: async (input: Derivation): Promise<Uint8Array> => {
    const key = JSON.stringify(input);
    const known = derived.get(key) ?? derive(input);
    derived.set(key, known);
    return known;
  },
  equal: (one: Uint8Array, other: Uint8Array): boolean => timingSafeEqual(one, other),
};
