import type { Plugin } from "../../src/domain/contract.ts";
import { readThenWrite, type State } from "../../src/domain/plugins/read-then-write.ts";
import { keepsExpiry, type Columns } from "../../src/domain/storage.ts";

export const strict: Plugin<Columns, State<Columns>> = { ...readThenWrite(keepsExpiry), claims: { singleWinner: "assumed", honorsExpiry: "assumed" } };
