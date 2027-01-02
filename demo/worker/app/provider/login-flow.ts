import { readRow, type Sql } from "../../plugins/store.ts";
import { AuthorizeFacts } from "./domain/authorization-request.ts";
import { authorize, AuthorizeKeys, type Authorized } from "./domain/authorize.ts";
import { Issuer, timeOf } from "./domain/brand.ts";

export const authorizationFlow = (
  sql: Sql,
  facts: unknown,
  drawn: Parameters<typeof AuthorizeKeys.parse>,
  issuer: unknown,
  now: unknown,
): Authorized => {
  const read = AuthorizeFacts.parse(facts);
  const keys = AuthorizeKeys.parse(...drawn);
  const at = Issuer(issuer);
  const time = timeOf(now);
  if (read.kind === "err" || keys.kind === "err" || at === undefined || time === undefined) {
    throw new Error("the authorization cannot be read");
  }
  const rows = {
    session: readRow(sql, "session", keys.value.session),
    login: readRow(sql, "login", keys.value.login),
    code: readRow(sql, "code", keys.value.code),
  };
  const authorized = authorize(read.value, keys.value, rows, at, time);
  if (authorized.kind === "err") throw new Error(`the authorization is not answered: ${authorized.error}`);
  return authorized.value;
};
