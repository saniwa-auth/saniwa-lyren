import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { loadCore } from "../worker/src/core.ts";
import type { Sql } from "../worker/src/store.ts";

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
