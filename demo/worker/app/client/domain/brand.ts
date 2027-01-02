declare const brand: unique symbol;
type Brand<Value, Name extends string> = Value & { readonly [brand]: Name };

export type AuthorizationState = Brand<string, "AuthorizationState">;
export type Nonce = Brand<string, "Nonce">;
export type CodeVerifier = Brand<string, "CodeVerifier">;
export type AuthorizationCode = Brand<string, "AuthorizationCode">;
export type AccessToken = Brand<string, "AccessToken">;
export type AttemptId = Brand<string, "AttemptId">;
export type Prompt = Brand<string, "Prompt">;
export type Subject = Brand<string, "Subject">;
export type Sid = Brand<string, "Sid">;
export type IdToken = Brand<string, "IdToken">;
export type ClientSessionId = Brand<string, "ClientSessionId">;
export type LogoutState = Brand<string, "LogoutState">;
export type Instant = Brand<number, "Instant">;
export type Seconds = Brand<number, "Seconds">;

const spelled =
  <Value>(pattern: RegExp) =>
  (value: unknown): Value | undefined =>
    typeof value === "string" && pattern.test(value) ? (value as Value) : undefined;

// A value is kept in a cookie between dots, so none of them may hold one.
const word = /^[A-Za-z0-9_-]{1,256}$/;

export const AuthorizationState = spelled<AuthorizationState>(word);
export const Nonce = spelled<Nonce>(word);
export const CodeVerifier = spelled<CodeVerifier>(/^[A-Za-z0-9_-]{43,128}$/);
export const AuthorizationCode = spelled<AuthorizationCode>(word);
export const AccessToken = spelled<AccessToken>(word);
export const AttemptId = spelled<AttemptId>(/^[A-Za-z0-9_-]{16}$/);
export const Prompt = spelled<Prompt>(/^login$/);
export const Subject = spelled<Subject>(/^[\x20-\x7e]{1,255}$/);
export const Sid = spelled<Sid>(word);
export const IdToken = spelled<IdToken>(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
export const ClientSessionId = spelled<ClientSessionId>(/^[A-Za-z0-9_-]{43}$/);
export const LogoutState = spelled<LogoutState>(word);

export const Instant = (value: unknown): Instant | undefined => {
  const seconds = typeof value === "string" && /^\d{1,12}$/.test(value) ? Number(value) : value;
  return typeof seconds === "number" && Number.isSafeInteger(seconds) && seconds >= 0 ? (seconds as Instant) : undefined;
};

export const Seconds = (value: number): Seconds => Math.max(0, Math.floor(value)) as Seconds;
