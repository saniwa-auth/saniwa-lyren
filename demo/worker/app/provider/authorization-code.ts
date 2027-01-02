import { Judgement, type HostError } from "../../../../plugins/typescript/contract/flow.ts";
import type { Operations } from "../../../../plugins/typescript/contract/plugin.ts";
import { ExchangeRecord, IssueRecord, ReplayRecord } from "../../../../plugins/typescript/contract/storage.ts";
import { readToken, STORE_FULL, type Context } from "../../plugins/authorization-code.ts";
import { StoreFull } from "../../plugins/store.ts";
import { codeOf, timeOf, tokenOf } from "./domain/brand.ts";
import { Code, type UnusedCode, type UsedCode } from "./domain/code.ts";
import { issueCode, IssueRequest, type IssueFailure } from "./domain/issuance.ts";
import { Presented, redeemCode, type RedeemFailure, type Refusal } from "./domain/redemption.ts";
import type { Reply, Time } from "./domain/rules.ts";

export type CodeOperations = Operations<Context, UnusedCode, UsedCode>;

type Unanswered =
  | Readonly<{ kind: "refused"; reply: Refusal; tokenExpiresAt: Time }>
  | Readonly<{ kind: "failed"; error: RedeemFailure }>;

type Ruled = Readonly<{ reply: Reply; token_expires_at: Time }>;

// A throw rolls back the transaction of the caller, which holds every write of the request.
const abandon = (action: "issued" | "exchanged", error: HostError): never => {
  if (error.kind !== "storage" || error.error.kind !== "failed") throw new Error(`no code is ${action}: ${error.kind}`);
  if (error.error.cause === STORE_FULL) throw new StoreFull();
  throw new Error(`no code is ${action}: ${error.error.cause}`);
};

export const issueAuthorizationCode = (
  codes: CodeOperations,
  context: Context,
  issue: unknown,
  digest: unknown,
): void => {
  const request = IssueRequest.parse(issue);
  const key = codeOf(digest);
  const at = timeOf(context.now);
  if (request.kind === "err" || key === undefined || at === undefined) throw new Error("the issue cannot be read");
  const issued = codes.issue<IssueFailure>(context, key, (found) => {
    const row = found.kind === "absent" ? null : Code.row(found.value);
    const code = issueCode(request.value, key, at, row);
    return code.kind === "ok" ? Judgement.write(IssueRecord.of(key, code.value)) : Judgement.refuse(code.error);
  });
  if (issued.kind === "err") abandon("issued", issued.error);
  else if (issued.value.kind === "refused") throw new Error(`no code is issued: ${issued.value.refusal}`);
};

export const exchangeAuthorizationCode = (
  codes: CodeOperations,
  context: Context,
  exchange: unknown,
  digest: unknown,
  fresh: unknown,
): Ruled => {
  const presented = Presented.parse(exchange);
  const key = codeOf(digest);
  const token = tokenOf(fresh);
  const at = timeOf(context.now);
  if (presented.kind === "err" || key === undefined || token === undefined || at === undefined) {
    throw new Error("the exchange cannot be read");
  }
  const settled = codes.exchange<Unanswered>(context, key, (found) => {
    const code = found.kind === "absent" ? null : found.value;
    const spent = Code.spentToken(code);
    const rows = { fresh: readToken(context, token), spent: spent === null ? null : readToken(context, spent) };
    const redeemed = redeemCode(presented.value, key, code, token, rows, at);
    if (redeemed.kind === "err") return Judgement.refuse({ kind: "failed", error: redeemed.error });
    const { value } = redeemed;
    if (value.reply === "accepted") return Judgement.write(ExchangeRecord.of(key, token, value.code));
    const refusal: Unanswered = { kind: "refused", reply: value.reply, tokenExpiresAt: value.tokenExpiresAt };
    return value.revoked === null
      ? Judgement.refuse(refusal)
      : Judgement.revoke(ReplayRecord.of(key, value.revoked.key), refusal);
  });
  if (settled.kind === "err") return abandon("exchanged", settled.error);
  if (settled.value.kind === "granted") {
    return { reply: "accepted", token_expires_at: settled.value.record.spent.tokenExpiresAt };
  }
  const { refusal } = settled.value;
  if (refusal.kind === "failed") throw new Error(`no code is exchanged: ${refusal.error}`);
  return { reply: refusal.reply, token_expires_at: refusal.tokenExpiresAt };
};
