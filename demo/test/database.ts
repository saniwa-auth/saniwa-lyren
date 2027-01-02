import { DatabaseSync } from "node:sqlite";
import type { Sql } from "../worker/plugins/store.ts";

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
