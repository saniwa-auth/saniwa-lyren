import { err, ok, type Result } from "../../result.ts";
import { Challenge, clientOf, RedirectUri, timeAfter } from "./brand.ts";
import { Code, type UsedCode } from "./code.ts";
import { demoClient } from "./registration.ts";
import {
  apply,
  exchangeForUser,
  initial,
  initialLogin,
  put,
  stateCodesAt,
  stateTokensAt,
  timelinessAt,
  unknownCodeReply,
  type AuthorizationCode,
  type ClientAuthentication,
  type ClientId,
  type LoginState,
  type Presentation,
  type RedirectMatch,
  type Reply,
  type State,
  type Time,
  type TokenId,
  type VerifierMatch,
} from "./rules.ts";
import { Session } from "./session.ts";
import { Token, type ActiveToken, type Occupant, type RevokedToken } from "./token.ts";

export type Presented = Readonly<{
  client: ClientId | null;
  authentication: ClientAuthentication;
  redirectUri: RedirectUri | null;
  verifierDigest: Challenge | null;
}>;

type Asked = Readonly<Record<"client" | "authentication" | "redirect_uri" | "verifier_digest", unknown>>;

export const Presented = {
  parse: (value: unknown): Result<Presented, "malformed_request"> => {
    if (typeof value !== "object" || value === null) return err("malformed_request");
    const fields = value as Asked;
    const client = fields.client === "" ? null : clientOf(fields.client);
    const redirectUri = fields.redirect_uri === null ? null : RedirectUri(fields.redirect_uri);
    const verifierDigest = fields.verifier_digest === null ? null : Challenge(fields.verifier_digest);
    const { authentication } = fields;
    if (client === undefined || redirectUri === undefined || verifierDigest === undefined) {
      return err("malformed_request");
    }
    if (authentication !== "authenticated" && authentication !== "unauthenticated") return err("malformed_request");
    return ok({ client, authentication, redirectUri, verifierDigest });
  },
} as const;

export type Refusal = Exclude<Reply, "accepted" | "host_reused_number">;

export type Redeemed =
  | Readonly<{ reply: "accepted"; tokenExpiresAt: Time; code: UsedCode; token: ActiveToken }>
  | Readonly<{ reply: Refusal; tokenExpiresAt: Time; revoked: RevokedToken | null }>;

export type RedeemFailure = "unreadable_row" | "expiry_out_of_range" | "host_reused_number" | "token_not_issued";

const redirectMatch = (code: Code | null, presented: RedirectUri | null): RedirectMatch => {
  if (presented === null) return "no_redirect_uri";
  return code?.redirectUri === presented ? "same_redirect_uri" : "different_redirect_uri";
};

const verifierMatch = (code: Code | null, digest: Challenge | null): VerifierMatch => {
  if (digest === null) return "no_verifier";
  return code?.challenge === digest ? "verifier_matches" : "verifier_differs";
};

const tokensOf = (
  key: AuthorizationCode,
  code: Code | null,
  fresh: TokenId,
  occupants: Readonly<{ fresh: Occupant | null; spent: Occupant | null }>,
  now: Time,
): State["tokens"] => {
  if (code === null) return initial.tokens;
  const { client } = Code.granted(code);
  const taken = Token.held(initial.tokens, fresh, occupants.fresh, key, client);
  if (!("tokenExpiresAt" in code) || timelinessAt(now, code.tokenExpiresAt) === "expired") return taken;
  return Token.held(taken, code.held.value.token, occupants.spent, key, client);
};

const loginStateOf = (key: AuthorizationCode, code: Code | null, row: unknown): LoginState => {
  const binding = Code.binding(code);
  const named = binding.kind === "bound_to" ? binding.value.session : null;
  return {
    sessions:
      named === null
        ? initialLogin.sessions
        : put(initialLogin.sessions, named, Session.slot(Session.restore(named, row))),
    logins: initialLogin.logins,
    bindings: put(initialLogin.bindings, key, binding),
  };
};

export const redeemCode = (
  presented: Presented,
  key: AuthorizationCode,
  code: Code | null,
  fresh: TokenId,
  rows: Readonly<{ fresh: unknown; spent: unknown; session: unknown }>,
  now: Time,
): Result<Redeemed, RedeemFailure> => {
  const taken = Token.restore(rows.fresh);
  const spentBefore = Token.restore(rows.spent);
  if (taken.kind === "err" || spentBefore.kind === "err") return err("unreadable_row");
  const tokenExpiresAt = timeAfter(now, demoClient.tokenLifetime);
  if (tokenExpiresAt === undefined) return err("expiry_out_of_range");
  const refused = (reply: Refusal, revoked: RevokedToken | null = null): Result<Redeemed, never> =>
    ok({ reply, tokenExpiresAt, revoked });
  if (presented.client === null) {
    const reply = unknownCodeReply(presented.authentication);
    return reply === "accepted" || reply === "host_reused_number" ? err("token_not_issued") : refused(reply);
  }
  const occupants = { fresh: taken.value, spent: spentBefore.value };
  const state = Code.stateAt(code, tokensOf(key, code, fresh, occupants, now), now);
  const presentation: Presentation = {
    code: key,
    client: presented.client,
    token: fresh,
    authentication: presented.authentication,
    redirect: redirectMatch(code, presented.redirectUri),
    verifier: verifierMatch(code, presented.verifierDigest),
  };
  const verdict = exchangeForUser(state, loginStateOf(key, code, rows.session), presentation);
  if (verdict.reply === "host_reused_number") return err(verdict.reply);
  if (verdict.outcome.kind !== "happened") {
    return verdict.reply === "accepted" ? err("token_not_issued") : refused(verdict.reply);
  }
  const event = verdict.outcome.value;
  const next = apply(state, event);
  if (event.kind === "replay_detected") {
    const slot = stateTokensAt(next.tokens, event.value.token);
    if (verdict.reply === "accepted") return err("token_not_issued");
    const revoked =
      code !== null && "tokenExpiresAt" in code && slot.kind === "token_of" && slot.value.status === "revoked"
        ? Token.revoked(event.value.token, code.tokenExpiresAt)
        : null;
    return refused(verdict.reply, revoked);
  }
  const held = stateCodesAt(next.codes, key);
  const slot = stateTokensAt(next.tokens, fresh);
  if (code === null || held.kind !== "used" || slot.kind !== "token_of" || verdict.reply !== "accepted") {
    return err("token_not_issued");
  }
  const spent = Code.used(key, held, code, tokenExpiresAt);
  return ok({ reply: "accepted", tokenExpiresAt, code: spent, token: Token.active(fresh, slot.value, spent) });
};
