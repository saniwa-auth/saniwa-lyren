import { authorizationCode, type AuthorizationCode } from "../../../../../generated/typescript/exchange.ts";

export const first = (codes: readonly AuthorizationCode[]): AuthorizationCode => codes[0]!;
export const parsed = authorizationCode("code");
