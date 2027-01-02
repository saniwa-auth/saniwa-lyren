import { Judgement, type HostError } from "../../../../plugins/typescript/contract/flow.ts";
import type { Operations } from "../../../../plugins/typescript/contract/plugin.ts";
import { ExchangeWrite, RevocationWrite } from "../../../../plugins/typescript/contract/storage.ts";
import { readToken, STORE_FULL, type Context } from "../../plugins/authorization-code.ts";
import { readRow, StoreFull } from "../../plugins/store.ts";
import { codeOf, timeOf, tokenOf } from "./domain/brand.ts";
import { Code, type UnusedCode, type UsedCode } from "./domain/code.ts";
import { IdTokenClaims } from "./domain/id-token.ts";
import { issueCode, type IssueFailure, type IssueRequest } from "./domain/issuance.ts";
import { Presented, redeemCode, type RedeemFailure, type Refusal } from "./domain/redemption.ts";
import type { AuthorizationCode, IdentityClaims, Time } from "./domain/rules.ts";

export type CodeOperations = Operations<Context, UnusedCode, UsedCode>;

type Unanswered =
  | Readonly<{ kind: "refused"; reply: Refusal; tokenExpiresAt: Time }>
  | Readonly<{ kind: "failed"; error: RedeemFailure }>;

type Ruled =
  | Readonly<{ reply: "accepted"; token_expires_at: Time; claims: IdTokenClaims }>
  | Readonly<{ reply: Refusal; token_expires_at: Time }>;

type Exchange =
  | Readonly<{ kind: "without_revocation"; ruled: Ruled }>
  | Readonly<{ kind: "revocation_to_commit"; ruled: Ruled }>;

const Exchange = {
  withoutRevocation: (ruled: Ruled): Exchange => ({ kind: "without_revocation", ruled }),
  revocationToCommit: (ruled: Ruled): Exchange => ({ kind: "revocation_to_commit", ruled }),
} as const;

const ruledOf = (refusal: Unanswered): Ruled => {
  if (refusal.kind === "failed") throw new Error(`no code is exchanged: ${refusal.error}`);
  return { reply: refusal.reply, token_expires_at: refusal.tokenExpiresAt };
};

// A throw rolls back the transaction of the caller, which holds every write of the request.
const abandon = (action: "issued" | "exchanged", error: HostError): never => {
  if (error.kind !== "storage" || error.error.kind !== "failed") throw new Error(`no code is ${action}: ${error.kind}`);
  if (error.error.cause === STORE_FULL) throw new StoreFull();
  throw new Error(`no code is ${action}: ${error.error.cause}`);
};

export const issueAuthorizationCode = (
  codes: CodeOperations,
  context: Context,
  request: IssueRequest,
  key: AuthorizationCode,
): void => {
  const at = timeOf(context.now);
  if (at === undefined) throw new Error("the issue cannot be read");
  const issued = codes.issue<{ code: typeof key }, IssueFailure>(context, { code: key }, (_, found) => {
    const row = found.kind === "absent" ? null : Code.row(found.value);
    const code = issueCode(request, key, at, row);
    return code.kind === "ok" ? Judgement.write(code.value) : Judgement.refuse(code.error);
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
): Exchange => {
  const presented = Presented.parse(exchange);
  const key = codeOf(digest);
  const token = tokenOf(fresh);
  const at = timeOf(context.now);
  if (presented.kind === "err" || key === undefined || token === undefined || at === undefined) {
    throw new Error("the exchange cannot be read");
  }
  // The plugin returns only the code that it stored, so the claims of that judgement are kept beside it.
  const answers = new Map<UsedCode, IdentityClaims>();
  const settled = codes.exchange<{ code: typeof key }, Unanswered>(context, { code: key }, (_, found) => {
    const code = found.kind === "absent" ? null : found.value;
    const spent = Code.spentToken(code);
    const named = code?.session ?? null;
    const rows = {
      fresh: readToken(context, token),
      spent: spent === null ? null : readToken(context, spent),
      session: named === null ? null : readRow(context.sql, "session", named),
    };
    const redeemed = redeemCode(presented.value, key, code, token, rows, at);
    if (redeemed.kind === "err") return Judgement.refuse({ kind: "failed", error: redeemed.error });
    const { value } = redeemed;
    if (value.reply === "accepted") {
      answers.set(value.code, value.claims);
      return Judgement.write(ExchangeWrite.of(token, value.code));
    }
    const refusal: Unanswered = { kind: "refused", reply: value.reply, tokenExpiresAt: value.tokenExpiresAt };
    return value.revoked === null
      ? Judgement.refuse(refusal)
      : Judgement.revoke(RevocationWrite.of(value.revoked.key), refusal);
  });
  if (settled.kind === "err") return abandon("exchanged", settled.error);
  const { value } = settled;
  switch (value.kind) {
    case "granted": {
      const { spent } = value.record;
      const claims = answers.get(spent);
      if (claims === undefined) throw new Error("no code is exchanged: the claims are missing");
      return Exchange.withoutRevocation({
        reply: "accepted",
        token_expires_at: spent.tokenExpiresAt,
        claims: IdTokenClaims.of(claims),
      });
    }
    case "refused":
      return Exchange.withoutRevocation(ruledOf(value.refusal));
    case "revocation_to_commit":
      return Exchange.revocationToCommit(ruledOf(value.refusalAfterCommit));
    default:
      return value satisfies never;
  }
};
