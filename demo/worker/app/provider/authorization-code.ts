import { readRow, type Sql, type Write } from "../../plugins/store.ts";
import { codeOf, timeOf } from "./domain/brand.ts";
import { Code } from "./domain/code.ts";
import { issueCode, IssueRequest } from "./domain/issuance.ts";

export const authorizationCodeWrite = (sql: Sql, issue: unknown, digest: unknown, now: unknown): Write => {
  const request = IssueRequest.parse(issue);
  const key = codeOf(digest);
  const at = timeOf(now);
  if (request.kind === "err" || key === undefined || at === undefined) throw new Error("the issue cannot be read");
  const issued = issueCode(request.value, key, at, readRow(sql, "code", key));
  if (issued.kind === "err") throw new Error(`no code is issued: ${issued.error}`);
  const row = Code.row(issued.value);
  return { table: "code", key, value: row, expires_at: row.expires_at };
};
