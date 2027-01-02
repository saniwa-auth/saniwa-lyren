import { readRow, type Sql, type Write } from "../../plugins/store.ts";
import { codeOf, timeOf, tokenOf } from "./domain/brand.ts";
import { Code } from "./domain/code.ts";
import { issueCode, IssueRequest } from "./domain/issuance.ts";
import { Presented, redeemCode, type Redeemed } from "./domain/redemption.ts";
import { Token } from "./domain/token.ts";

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

const tokenWrite = (token: Token): Write => ({
  table: "token",
  key: token.key,
  value: Token.row(token),
  expires_at: token.expiresAt,
});

const redemptionWrites = (redeemed: Redeemed): readonly Write[] => {
  if (redeemed.reply !== "accepted") return redeemed.revoked === null ? [] : [tokenWrite(redeemed.revoked)];
  const { code, token } = redeemed;
  return [{ table: "code", key: code.key, value: Code.row(code), expires_at: token.expiresAt }, tokenWrite(token)];
};

export const authorizationCodeExchange = (sql: Sql, exchange: unknown, digest: unknown, fresh: unknown, now: unknown) => {
  const presented = Presented.parse(exchange);
  const key = codeOf(digest);
  const token = tokenOf(fresh);
  const at = timeOf(now);
  if (presented.kind === "err" || key === undefined || token === undefined || at === undefined) {
    throw new Error("the exchange cannot be read");
  }
  const code = Code.restore(key, readRow(sql, "code", key));
  if (code.kind === "err") throw new Error(`no code is exchanged: ${code.error}`);
  const spent = Code.spentToken(code.value);
  const rows = { fresh: readRow(sql, "token", token), spent: spent === null ? null : readRow(sql, "token", spent) };
  const redeemed = redeemCode(presented.value, key, code.value, token, rows, at);
  if (redeemed.kind === "err") throw new Error(`no code is exchanged: ${redeemed.error}`);
  const { reply, tokenExpiresAt } = redeemed.value;
  return { ruled: { reply, token_expires_at: tokenExpiresAt }, writes: redemptionWrites(redeemed.value) };
};
