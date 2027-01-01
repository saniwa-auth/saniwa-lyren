import { err, ok, type Result } from "../../result.ts";
import {
  Challenge,
  clientOf,
  Nonce,
  RedirectUri,
  Scope,
  SessionKey,
  Subject,
  timeAfter,
  timeOf,
} from "./brand.ts";
import { Code, type Attributes, type Unused } from "./code.ts";
import { demoClient } from "./registration.ts";
import {
  apply,
  rule,
  stateCodesAt,
  type AuthorizationCode,
  type ClientId,
  type Issuance,
  type Reply,
  type Time,
} from "./rules.ts";

export type IssueRequest = Attributes & Readonly<{ client: ClientId }>;

type Asked = Readonly<
  Record<
    "client" | "redirect_uri" | "challenge" | "subject" | "nonce" | "scope" | "auth_time" | "session",
    unknown
  >
>;

export const IssueRequest = {
  parse: (value: unknown): Result<IssueRequest, "malformed_request"> => {
    if (typeof value !== "object" || value === null) return err("malformed_request");
    const fields = value as Asked;
    const client = clientOf(fields.client);
    const redirectUri = RedirectUri(fields.redirect_uri);
    const challenge = fields.challenge === null ? null : Challenge(fields.challenge);
    const subject = Subject(fields.subject);
    const nonce = fields.nonce === null ? null : Nonce(fields.nonce);
    const scope = Scope(fields.scope);
    const authTime = timeOf(fields.auth_time);
    const session = SessionKey(fields.session);
    if (client === undefined || redirectUri === undefined || challenge === undefined || subject === undefined) {
      return err("malformed_request");
    }
    if (nonce === undefined || scope === undefined || authTime === undefined || session === undefined) {
      return err("malformed_request");
    }
    return ok({ client, redirectUri, challenge, subject, nonce, scope, authTime, session });
  },
} as const;

export type IssueFailure = Exclude<Reply, "accepted"> | "expiry_out_of_range" | "code_not_issued";

export const issueCode = (
  request: IssueRequest,
  key: AuthorizationCode,
  now: Time,
  row: unknown,
): Result<Code<Unused>, IssueFailure> => {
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
  const state = Code.stateAt(key, row, issuance, now);
  const verdict = rule(state, { kind: "issue_code", value: issuance });
  if (verdict.reply !== "accepted") return err(verdict.reply);
  if (verdict.outcome.kind !== "happened" || verdict.outcome.value.kind !== "code_issued") return err("code_not_issued");
  const held = stateCodesAt(apply(state, verdict.outcome.value).codes, key);
  return held.kind === "unused" ? ok(Code.of(key, held, request)) : err("code_not_issued");
};
