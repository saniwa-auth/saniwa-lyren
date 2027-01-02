import { parseLanguage, type Language } from "../../language.ts";
import {
  AccessToken,
  AuthorizationCode,
  AuthorizationState,
  CodeVerifier,
  Instant,
  Nonce,
  Seconds,
} from "./brand.ts";

export type Started = Readonly<{
  kind: "started";
  language: Language;
  state: AuthorizationState;
  nonce: Nonce;
  verifier: CodeVerifier;
}>;

export type CodeReceived = Readonly<{
  kind: "code_received";
  language: Language;
  state: AuthorizationState;
  nonce: Nonce;
  verifier: CodeVerifier;
  code: AuthorizationCode;
  receivedAt: Instant;
}>;

export type Exchanged = Readonly<{
  kind: "exchanged";
  language: Language;
  state: AuthorizationState;
  nonce: Nonce;
  verifier: CodeVerifier;
  code: AuthorizationCode;
  accessToken: AccessToken;
}>;

export type Attempt = Started | CodeReceived | Exchanged;

export type Operation = "exchange" | "wrong_verifier" | "replay";

export type CodeCommand = Readonly<{ operation: "exchange" | "wrong_verifier"; attempt: CodeReceived }>;

export type Command = CodeCommand | Readonly<{ operation: "replay"; attempt: Exchanged }>;

// The same as codeLifetime in demo/worker/app/provider/domain/registration.ts.
const codeLifetime = Seconds(60);

const start = (language: Language, state: AuthorizationState, nonce: Nonce, verifier: CodeVerifier): Started => ({
  kind: "started",
  language,
  state,
  nonce,
  verifier,
});

const receive = (attempt: Started, code: AuthorizationCode, at: Instant): CodeReceived => ({
  kind: "code_received",
  language: attempt.language,
  state: attempt.state,
  nonce: attempt.nonce,
  verifier: attempt.verifier,
  code,
  receivedAt: at,
});

const spent = (attempt: Started, code: AuthorizationCode, accessToken: AccessToken): Exchanged => ({
  kind: "exchanged",
  language: attempt.language,
  state: attempt.state,
  nonce: attempt.nonce,
  verifier: attempt.verifier,
  code,
  accessToken,
});

const redeem = (attempt: CodeReceived, accessToken: AccessToken): Exchanged =>
  spent(start(attempt.language, attempt.state, attempt.nonce, attempt.verifier), attempt.code, accessToken);

export const Attempt = {
  start,
  receive,
  redeem,

  arrive: (attempt: Attempt, code: AuthorizationCode, at: Instant): CodeReceived | Exchanged | undefined => {
    if (attempt.kind === "started") return receive(attempt, code, at);
    return attempt.code === code ? attempt : undefined;
  },

  operations: (attempt: Attempt): readonly Operation[] => {
    switch (attempt.kind) {
      case "started":
        return [];
      case "code_received":
        return ["exchange", "wrong_verifier"];
      case "exchanged":
        return ["replay"];
    }
  },

  command: (attempt: Attempt, asked: unknown): Command | undefined => {
    if (attempt.kind === "code_received" && (asked === "exchange" || asked === "wrong_verifier")) {
      return { operation: asked, attempt };
    }
    if (attempt.kind === "exchanged" && asked === "replay") return { operation: asked, attempt };
    return undefined;
  },

  // A refusal of the right code_verifier leaves nothing to do, since the code is expired or used.
  afterRefusal: (command: CodeCommand, error: unknown): CodeReceived | undefined =>
    command.operation === "exchange" && error === "invalid_grant" ? undefined : command.attempt,

  secondsLeft: (attempt: CodeReceived, now: Instant): Seconds => Seconds(codeLifetime - (now - attempt.receivedAt)),

  fields: (attempt: Attempt): readonly unknown[] => {
    const { kind, language, state, nonce, verifier } = attempt;
    switch (attempt.kind) {
      case "started":
        return [kind, language, state, nonce, verifier];
      case "code_received":
        return [kind, language, state, nonce, verifier, attempt.code, attempt.receivedAt];
      case "exchanged":
        return [kind, language, state, nonce, verifier, attempt.code, attempt.accessToken];
    }
  },

  // The fields come from a cookie that the browser can change.
  restore: (fields: readonly unknown[]): Attempt | undefined => {
    const [kind, language, state, nonce, verifier, code, last] = fields;
    // A cookie written before screens had a language has no such field, and is refused.
    const restored = {
      language: parseLanguage(language),
      state: AuthorizationState(state),
      nonce: Nonce(nonce),
      verifier: CodeVerifier(verifier),
    };
    if (restored.language === undefined || restored.state === undefined) return undefined;
    if (restored.nonce === undefined || restored.verifier === undefined) return undefined;
    const started = start(restored.language, restored.state, restored.nonce, restored.verifier);
    if (kind === "started") return fields.length === 5 ? started : undefined;
    const received = AuthorizationCode(code);
    if (received === undefined || fields.length !== 7) return undefined;
    if (kind === "code_received") {
      const at = Instant(last);
      return at === undefined ? undefined : receive(started, received, at);
    }
    const accessToken = AccessToken(last);
    if (kind !== "exchanged" || accessToken === undefined) return undefined;
    return spent(started, received, accessToken);
  },
} as const;
