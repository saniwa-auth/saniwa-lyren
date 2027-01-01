import type { Grant } from "../../../../../generated/typescript/exchange.ts";
import type { Columns } from "../../src/domain/storage.ts";

export const encode = (grant: Grant): Columns => ({ owner: grant.client });
