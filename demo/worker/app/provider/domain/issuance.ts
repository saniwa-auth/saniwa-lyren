import { err, ok, type Result } from "../../result.ts";
import { Scope, SessionKey, Subject, timeAfter } from "./brand.ts";
import { Code, type Attributes, type UnusedCode } from "./code.ts";
import { demoClient } from "./registration.ts";
import {
  apply,
  initial,
  rule,
  stateCodesAt,
  type AuthorizationCode,
  type ClientId,
  type CodeBinding,
  type Issuance,
  type Reply,
  type Time,
} from "./rules.ts";

export type IssueRequest = Attributes & Readonly<{ client: ClientId; session: SessionKey }>;

export const IssueRequest = {
  of: (
    binding: CodeBinding,
    asked: Pick<Attributes, "redirectUri" | "challenge" | "nonce">,
  ): Result<IssueRequest, "malformed_request"> => {
    const subject = Subject(binding.user);
    const session = SessionKey(binding.session);
    const scope = Scope("openid");
    if (subject === undefined || session === undefined || scope === undefined) return err("malformed_request");
    const { redirectUri, challenge, nonce } = asked;
    const { client, signedInAt: authTime } = binding;
    return ok({ client, redirectUri, challenge, subject, nonce, scope, authTime, session });
  },
} as const;

export type IssueFailure = Exclude<Reply, "accepted"> | "unreadable_row" | "expiry_out_of_range" | "code_not_issued";

export const issueCode = (
  request: IssueRequest,
  key: AuthorizationCode,
  now: Time,
  row: unknown,
): Result<UnusedCode, IssueFailure> => {
  const kept = Code.restore(key, row);
  if (kept.kind === "err") return kept;
  const expiresAt = timeAfter(now, demoClient.codeLifetime);
  if (expiresAt === undefined) return err("expiry_out_of_range");
  const issuance: Issuance = {
    code: key,
    client: request.client,
    expiresAt,
    version: demoClient.version,
    challenge: request.challenge === null ? "without_challenge" : "with_challenge",
    kind: demoClient.kind,
    nonce: request.nonce === null ? "without_nonce" : "with_nonce",
  };
  const state = Code.stateAt(kept.value, initial.tokens, now);
  const verdict = rule(state, { kind: "issue_code", value: issuance });
  if (verdict.reply !== "accepted") return err(verdict.reply);
  if (verdict.outcome.kind !== "happened" || verdict.outcome.value.kind !== "code_issued") return err("code_not_issued");
  const held = stateCodesAt(apply(state, verdict.outcome.value).codes, key);
  return held.kind === "unused" ? ok(Code.unused(key, held, request)) : err("code_not_issued");
};
