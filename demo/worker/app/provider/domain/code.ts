import { err, ok, type Result } from "../../result.ts";
import {
  Challenge,
  clientOf,
  Nonce,
  RedirectUri,
  Scope,
  SessionKey,
  sessionOf,
  Subject,
  timeOf,
  tokenOf,
  userOf,
} from "./brand.ts";
import { RecordedNonce } from "./id-token.ts";
import { demoClient } from "./registration.ts";
import {
  initial,
  initialIdentity,
  put,
  type AuthorizationCode,
  type BindingSlot,
  type ClientId,
  type ClientKind,
  type CodeState,
  type Grant,
  type IdentityState,
  type OauthVersion,
  type State,
  type Time,
  type TokenId,
} from "./rules.ts";

type Unused = Extract<CodeState, { readonly kind: "unused" }>;
type Used = Extract<CodeState, { readonly kind: "used" }>;

export type Attributes = Readonly<{
  redirectUri: RedirectUri;
  challenge: Challenge | null;
  subject: Subject;
  nonce: Nonce | null;
  scope: Scope;
  authTime: Time;
  session: SessionKey | null;
}>;

export type UnusedCode = Attributes & Readonly<{ key: AuthorizationCode; held: Unused }>;
export type UsedCode = Attributes & Readonly<{ key: AuthorizationCode; held: Used; tokenExpiresAt: Time }>;
export type Code = UnusedCode | UsedCode;

type CodeRow = Readonly<{
  client: ClientId;
  redirect_uri: RedirectUri;
  challenge: Challenge | null;
  subject: Subject;
  nonce: Nonce | null;
  scope: Scope;
  auth_time: Time;
  expires_at: Time;
  session: SessionKey | null;
  version: OauthVersion;
  kind: ClientKind;
  token_key?: TokenId;
  token_expires_at?: Time;
}>;

type Stored = Readonly<Record<keyof CodeRow, unknown>>;

const versionOf = (value: unknown): OauthVersion | undefined => {
  if (value === undefined) return demoClient.version;
  return value === "oauth_2_0" || value === "oauth_2_1" ? value : undefined;
};

const kindOf = (value: unknown): ClientKind | undefined => {
  if (value === undefined) return demoClient.kind;
  return value === "confidential" || value === "public" ? value : undefined;
};

const attributesOf = (attributes: Attributes): Attributes => ({
  redirectUri: attributes.redirectUri,
  challenge: attributes.challenge,
  subject: attributes.subject,
  nonce: attributes.nonce,
  scope: attributes.scope,
  authTime: attributes.authTime,
  session: attributes.session,
});

export const Code = {
  unused: (key: AuthorizationCode, held: Unused, attributes: Attributes): UnusedCode => ({
    key,
    held,
    ...attributesOf(attributes),
  }),

  used: (key: AuthorizationCode, held: Used, attributes: Attributes, tokenExpiresAt: Time): UsedCode => ({
    key,
    held,
    tokenExpiresAt,
    ...attributesOf(attributes),
  }),

  isUsed: (code: Code): code is UsedCode => "tokenExpiresAt" in code,

  granted: (code: Code): Grant => ("tokenExpiresAt" in code ? code.held.value.granted : code.held.value),

  spentToken: (code: Code | null): TokenId | null =>
    code !== null && "tokenExpiresAt" in code ? code.held.value.token : null,

  binding: (code: Code | null): BindingSlot => {
    if (code === null) return { kind: "no_binding" };
    const user = userOf(code.subject);
    const session = sessionOf(code.session);
    if (user === undefined || session === undefined) return { kind: "no_binding" };
    const { client } = Code.granted(code);
    return { kind: "bound_to", value: { client, user, session, signedInAt: code.authTime } };
  },

  restore: (key: AuthorizationCode, row: unknown): Result<Code | null, "unreadable_row"> => {
    if (row === null) return ok(null);
    if (typeof row !== "object") return err("unreadable_row");
    const fields = row as Stored;
    const client = clientOf(fields.client);
    const redirectUri = RedirectUri(fields.redirect_uri);
    const challenge = fields.challenge === null ? null : Challenge(fields.challenge);
    const subject = Subject(fields.subject);
    const nonce = (fields.nonce ?? null) === null ? null : Nonce(fields.nonce);
    const scope = Scope(fields.scope);
    const authTime = timeOf(fields.auth_time);
    const expiresAt = timeOf(fields.expires_at);
    const session = (fields.session ?? null) === null ? null : SessionKey(fields.session);
    const version = versionOf(fields.version);
    const kind = kindOf(fields.kind);
    if (client === undefined || redirectUri === undefined || challenge === undefined || subject === undefined) {
      return err("unreadable_row");
    }
    if (nonce === undefined || scope === undefined || authTime === undefined || expiresAt === undefined) {
      return err("unreadable_row");
    }
    if (session === undefined || version === undefined || kind === undefined) return err("unreadable_row");
    const granted: Grant = {
      client,
      expiresAt,
      version,
      challenge: challenge === null ? "without_challenge" : "with_challenge",
      kind,
    };
    const attributes: Attributes = { redirectUri, challenge, subject, nonce, scope, authTime, session };
    if ((fields.token_key ?? null) === null) {
      return ok(Code.unused(key, { kind: "unused", value: granted }, attributes));
    }
    const token = tokenOf(fields.token_key);
    const tokenExpiresAt = timeOf(fields.token_expires_at);
    if (token === undefined || tokenExpiresAt === undefined) return err("unreadable_row");
    return ok(Code.used(key, { kind: "used", value: { granted, token } }, attributes, tokenExpiresAt));
  },

  identityAt: (code: Code | null, tokens: State["tokens"], at: Time): IdentityState => ({
    current: Code.stateAt(code, tokens, at),
    nonces: code === null ? initialIdentity.nonces : put(initialIdentity.nonces, code.key, RecordedNonce.slot(code.nonce)),
  }),

  stateAt: (code: Code | null, tokens: State["tokens"], at: Time): State => ({
    clock: at,
    codes: code === null ? initial.codes : put(initial.codes, code.key, code.held),
    tokens,
  }),

  row: (code: Code): CodeRow => {
    const granted = Code.granted(code);
    const row: CodeRow = {
      client: granted.client,
      redirect_uri: code.redirectUri,
      challenge: code.challenge,
      subject: code.subject,
      nonce: code.nonce,
      scope: code.scope,
      auth_time: code.authTime,
      expires_at: granted.expiresAt,
      session: code.session,
      version: granted.version,
      kind: granted.kind,
    };
    return "tokenExpiresAt" in code
      ? { ...row, token_key: code.held.value.token, token_expires_at: code.tokenExpiresAt }
      : row;
  },
} as const;
