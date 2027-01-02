import {
  attemptPair,
  attemptSource,
  authorizationCode,
  browserId,
  clientId,
  count,
  duration,
  loginId,
  logoutId,
  nonceValue,
  round,
  sessionId,
  time,
  tokenId,
  userId,
  type AttemptPair,
  type AttemptSource,
  type AuthorizationCode,
  type BrowserId,
  type ClientId,
  type Count,
  type Duration,
  type LoginId,
  type LogoutId,
  type NonceValue,
  type Parsed,
  type Round,
  type SessionId,
  type Time,
  type TokenId,
  type UserId,
} from "./rules.ts";

declare const brand: unique symbol;
type Brand<Value, Name extends string> = Value & { readonly [brand]: Name };

export type Issuer = Brand<string, "Issuer">;
export type ParameterValue = Brand<string, "ParameterValue">;
export type RedirectUri = Brand<string, "RedirectUri">;
export type Challenge = Brand<string, "Challenge">;
export type Subject = Brand<string, "Subject">;
export type Nonce = NonceValue;
export type Scope = Brand<string, "Scope">;
export type SessionKey = Brand<string, "SessionKey">;
export type SecretDigest = Brand<string, "SecretDigest">;
export type KeyId = Brand<string, "KeyId">;
export type ClientState = Brand<string, "ClientState">;
export type CookieId = Brand<string, "CookieId">;
export type CookieSecret = Brand<string, "CookieSecret">;
export type CookieValue = Brand<string, "CookieValue">;
export type Seconds = Brand<number, "Seconds">;

const spelled =
  <Value>(pattern: RegExp) =>
  (value: unknown): Value | undefined =>
    typeof value === "string" && pattern.test(value) ? (value as Value) : undefined;

const filled = /^[\s\S]+$/;
const digest = /^[A-Za-z0-9_-]{43}$/;
const anything = /^[\s\S]*$/;

export const Issuer = spelled<Issuer>(filled);
export const ParameterValue = spelled<ParameterValue>(filled);
export const RedirectUri = spelled<RedirectUri>(filled);
export const Challenge = spelled<Challenge>(digest);
export const Subject = spelled<Subject>(/^[\x20-\x7e]{1,255}$/);
export const Scope = spelled<Scope>(filled);
export const SessionKey = spelled<SessionKey>(digest);
export const SecretDigest = spelled<SecretDigest>(digest);
export const KeyId = spelled<KeyId>(filled);
export const ClientState = spelled<ClientState>(anything);
export const CookieId = spelled<CookieId>(anything);
export const CookieSecret = spelled<CookieSecret>(anything);
export const CookieValue = spelled<CookieValue>(anything);

export const noCookieValue = "" as CookieValue;

export const cookieValue = (id: CookieId, secret: CookieSecret | null): CookieValue =>
  (secret === null ? `${id}` : `${id}.${secret}`) as CookieValue;

export const Seconds = (value: number): Seconds => Math.max(0, Math.floor(value)) as Seconds;

const accepted = <Value>(parsed: Parsed<Value>): Value | undefined => (parsed.kind === "ok" ? parsed.value : undefined);

export const Nonce = (value: unknown): Nonce | undefined =>
  typeof value === "string" ? accepted(nonceValue(value)) : undefined;

export const clientOf = (value: unknown): ClientId | undefined =>
  typeof value === "string" ? accepted(clientId(value)) : undefined;

export const codeOf = (value: unknown): AuthorizationCode | undefined =>
  typeof value === "string" ? accepted(authorizationCode(value)) : undefined;

export const tokenOf = (value: unknown): TokenId | undefined =>
  typeof value === "string" ? accepted(tokenId(value)) : undefined;

export const sessionOf = (value: unknown): SessionId | undefined =>
  typeof value === "string" ? accepted(sessionId(value)) : undefined;

export const loginOf = (value: unknown): LoginId | undefined =>
  typeof value === "string" ? accepted(loginId(value)) : undefined;

export const browserOf = (value: unknown): BrowserId | undefined =>
  typeof value === "string" ? accepted(browserId(value)) : undefined;

export const userOf = (value: unknown): UserId | undefined =>
  typeof value === "string" ? accepted(userId(value)) : undefined;

export const logoutOf = (value: unknown): LogoutId | undefined =>
  typeof value === "string" ? accepted(logoutId(value)) : undefined;

export const timeOf = (value: unknown): Time | undefined =>
  typeof value === "number" ? accepted(time(value)) : undefined;

export const durationOf = (value: unknown): Duration | undefined =>
  typeof value === "number" ? accepted(duration(value)) : undefined;

export const attemptSourceOf = (value: unknown): AttemptSource | undefined =>
  typeof value === "string" ? accepted(attemptSource(value)) : undefined;

export const attemptPairOf = (value: unknown): AttemptPair | undefined =>
  typeof value === "string" ? accepted(attemptPair(value)) : undefined;

export const countOf = (value: unknown): Count | undefined =>
  typeof value === "number" ? accepted(count(value)) : undefined;

export const roundOf = (value: unknown): Round | undefined =>
  typeof value === "number" ? accepted(round(value)) : undefined;

// The rules take no count or round below 0, and 0 limits and returns the same as any such value.
export const atLeastZero = (value: unknown): unknown => (typeof value === "number" ? Math.max(0, value) : value);

export const timeAfter = (at: Time, lifetime: Seconds | Duration): Time | undefined => accepted(time(at + lifetime));

export const timeBefore = (at: Time, lifetime: Duration): Time | undefined => accepted(time(at - lifetime));
