import type { Challenge, Nonce, RedirectUri, Scope, SessionKey, Subject } from "./brand.ts";
import {
  initial,
  put,
  type AuthorizationCode,
  type ClientId,
  type ClientKind,
  type CodeState,
  type Grant,
  type OauthVersion,
  type State,
  type Time,
} from "./rules.ts";

export type Unused = Extract<CodeState, { readonly kind: "unused" }>;

export type Attributes = Readonly<{
  redirectUri: RedirectUri;
  challenge: Challenge | null;
  subject: Subject;
  nonce: Nonce | null;
  scope: Scope;
  authTime: Time;
  session: SessionKey;
}>;

export type Code<Held extends CodeState = CodeState> = Attributes & Readonly<{ key: AuthorizationCode; held: Held }>;

export type CodeRow = Readonly<{
  client: ClientId;
  redirect_uri: RedirectUri;
  challenge: Challenge | null;
  subject: Subject;
  nonce: Nonce | null;
  scope: Scope;
  auth_time: Time;
  expires_at: Time;
  session: SessionKey;
  version: OauthVersion;
  kind: ClientKind;
}>;

export const Code = {
  of: <Held extends CodeState>(key: AuthorizationCode, held: Held, attributes: Attributes): Code<Held> => ({
    key,
    held,
    redirectUri: attributes.redirectUri,
    challenge: attributes.challenge,
    subject: attributes.subject,
    nonce: attributes.nonce,
    scope: attributes.scope,
    authTime: attributes.authTime,
    session: attributes.session,
  }),

  stateAt: (key: AuthorizationCode, row: unknown, grant: Grant, at: Time): State => ({
    clock: at,
    codes: row === null ? initial.codes : put(initial.codes, key, { kind: "unused", value: grant }),
    tokens: initial.tokens,
  }),

  row: (code: Code<Unused>): CodeRow => ({
    client: code.held.value.client,
    redirect_uri: code.redirectUri,
    challenge: code.challenge,
    subject: code.subject,
    nonce: code.nonce,
    scope: code.scope,
    auth_time: code.authTime,
    expires_at: code.held.value.expiresAt,
    session: code.session,
    version: code.held.value.version,
    kind: code.held.value.kind,
  }),
} as const;
