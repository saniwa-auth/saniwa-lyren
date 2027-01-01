import type { Time, TokenId, ClientId } from "../../../../../generated/typescript/exchange.ts";
import { Request } from "../../src/domain/contract.ts";

export const swapped = (client: ClientId, token: TokenId, now: Time) => Request.of(token, client, now);
