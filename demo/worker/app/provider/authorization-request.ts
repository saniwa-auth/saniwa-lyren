import { AuthorizationFacts } from "./domain/authorization-request.ts";
import { Issuer } from "./domain/brand.ts";
import type { RequestCheck } from "./domain/rules.ts";

export const authorizationRequestCheck = (facts: unknown, issuer: unknown): RequestCheck => {
  const read = AuthorizationFacts.parse(facts);
  const at = Issuer(issuer);
  if (read.kind === "err" || at === undefined) throw new Error("the authorization request cannot be read");
  return AuthorizationFacts.check(read.value, at);
};
