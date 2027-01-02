import { accessTokenReply } from "./access-token.ts";
import { exchangeAuthorizationCode, issueAuthorizationCode, type CodeOperations } from "./authorization-code.ts";
import { authorizationRequestCheck } from "./authorization-request.ts";
import type { Core } from "./core.ts";
import type { Issue } from "./domain/login-rule.ts";
import { publishedMetadata } from "./domain/metadata.ts";
import type { AttemptReturn } from "./domain/rules.ts";
import { attemptFlow, authorizationFlow, consentFlow, returnFlow, signInFlow, signInGate } from "./login-flow.ts";
import { logoutAnswerFlow, logoutFlow, logoutRefusalFlow } from "./logout-flow.ts";
import { metadataDocument } from "./metadata.ts";
import { base64url, fromBase64url, randomValue, sha256, sign, signedBy, hiddenSender } from "../../plugins/crypto.ts";
import type { Setup } from "../../plugins/keys.ts";
import type { Derivation } from "../../plugins/password.ts";
import { applyWrites, readRow, StoreFull, type Limits, type Sql, type Write } from "../../plugins/store.ts";
import { failure } from "../html.ts";
import { limits, readBody } from "../http.ts";
import { headerLanguage } from "../language.ts";
import { rateKey, siteKey } from "../rate.ts";

export type Host = {
  readonly core: Core;
  readonly sql: Sql;
  readonly codes: CodeOperations;
  readonly setup: Setup;
  readonly issuer: string;
  readonly now: () => number;
  readonly maximumRows: Limits;
  readonly derive: (input: Derivation, source: string) => Promise<Uint8Array>;
  // crypto.subtle.timingSafeEqual in a Worker, which Node has under another name.
  readonly equal: (one: Uint8Array, other: Uint8Array) => boolean;
};

type Lookup =
  | { readonly table: string; readonly digest: number }
  // The key is a field of a row read before, such as the session that a code names.
  | { readonly table: string; readonly row: number; readonly field: string };

type Plan = {
  readonly digests: readonly string[];
  readonly lookups: readonly Lookup[];
  readonly verify?: string;
  readonly authorization?: unknown;
  readonly password?: {
    readonly value: string;
    readonly salt: string;
    readonly hash: string;
    readonly n: number;
    readonly r: number;
    readonly p: number;
  };
};

type Made = {
  readonly status: number;
  readonly headers: readonly (readonly [string, string])[];
  readonly body: string;
};

type Decision = {
  readonly writes: readonly Write[];
  readonly result:
    | Made
    | { readonly sign: string; readonly pending: unknown }
    | { readonly authorize: unknown }
    | { readonly consent: unknown }
    | { readonly attempt: unknown }
    | { readonly sign_in: unknown }
    | { readonly logout: unknown }
    | { readonly logout_answer: unknown }
    | { readonly logout_refusal: unknown }
    | { readonly exchange: unknown }
    | { readonly access: unknown }
    | { readonly compute: AttemptReturn };
};

type Flow = Readonly<{ ruled: unknown; writes: readonly Write[]; issue: Issue | null }>;

type Answered =
  | Readonly<{ kind: "answered"; result: Decision["result"] }>
  | Readonly<{ kind: "unanswered"; thrown: unknown }>;

const Answered = {
  of: (result: Decision["result"]): Answered => ({ kind: "answered", result }),
  unanswered: (thrown: unknown): Answered => ({ kind: "unanswered", thrown }),
  attempt: (answering: () => Decision["result"]): Answered => {
    try {
      return Answered.of(answering());
    } catch (thrown) {
      return Answered.unanswered(thrown);
    }
  },
} as const;

// Built when the module loads, so that a rejected setting stops the Worker before it answers a request.
const metadata = JSON.stringify(metadataDocument(publishedMetadata()));

const readRows = (sql: Sql, lookups: readonly Lookup[], digests: readonly string[]): unknown[] =>
  lookups.reduce<unknown[]>((rows, lookup) => {
    const key =
      "digest" in lookup
        ? digests[lookup.digest]
        : (rows[lookup.row] as Record<string, unknown> | null | undefined)?.[lookup.field];
    rows.push(readRow(sql, lookup.table, typeof key === "string" ? key : ""));
    return rows;
  }, []);

const respond = (made: Made): Response =>
  new Response(made.body === "" ? null : made.body, {
    status: made.status,
    headers: made.headers.map(([name, value]): [string, string] => [name, value]),
  });

const answer = async (request: Request, host: Host): Promise<Response> => {
  const language = headerLanguage(request);
  if (request.url.length > limits.url) return failure(414, language);
  const body = await readBody(request);
  if (body === undefined) return failure(413, language);
  const header = (name: string): string | null => request.headers.get(name);
  const authorization = header("authorization");
  const cookie = header("cookie");
  const contentType = header("content-type");
  const acceptLanguage = header("accept-language");
  if ([authorization, contentType, acceptLanguage].some((value) => (value?.length ?? 0) > limits.header)) {
    return failure(431, language);
  }

  const url = new URL(request.url);
  const source = await hiddenSender(host.setup.sourceKey, rateKey(header("cf-connecting-ip")));
  const site = await hiddenSender(host.setup.sourceKey, siteKey(header("cf-connecting-ip")));
  const asked = {
    method: request.method,
    path: url.pathname,
    query: url.search.slice(1),
    body: base64url(body),
    content_type: contentType,
    authorization,
    cookie,
    accept_language: acceptLanguage,
    source,
  };
  const plan = host.core("plan", asked) as Plan;
  const requestCheck =
    plan.authorization === undefined ? undefined : authorizationRequestCheck(plan.authorization, host.issuer);
  const digests = await Promise.all(plan.digests.map(sha256));
  const fresh = await Promise.all(
    [randomValue(), randomValue(), randomValue()].map(async (value) => ({ value, digest: await sha256(value) })),
  );
  const hintSigned = plan.verify === undefined ? false : await signedBy(host.setup.verifyKey, plan.verify);

  // Nothing may await in here: a code has to be read and marked as used in one step.
  const decide = (verified: { readonly password_matched?: boolean }): Decision["result"] => {
    const decided = host.sql.transaction((): Answered => {
      const rows = readRows(host.sql, plan.lookups, digests);
      const now = Math.floor(host.now() / 1000);
      // Asked in the pass before the hash alone, since the rules judge the login again after it.
      const unhashed = plan.password !== undefined && Object.keys(verified).length === 0;
      const loginGate = unhashed ? signInGate(host.sql, rows[0], digests[1], now) : undefined;
      const judge = (ruled: { readonly ruled?: unknown }): Decision =>
        host.core("decide", {
          request: asked,
          now,
          fresh,
          digests,
          rows,
          hint_signed: hintSigned,
          request_check: requestCheck,
          metadata,
          login_gate: loginGate,
          ...verified,
          ...ruled,
          env: {
            issuer: host.issuer,
            client_secret_digest: host.setup.clientSecretDigest,
            kid: host.setup.kid,
            n: host.setup.n,
            e: host.setup.e,
          },
        }) as Decision;
      const made = judge({});
      const context = { sql: host.sql, limits: host.maximumRows, now, source: site };
      if ("exchange" in made.result) {
        const exchange = exchangeAuthorizationCode(host.codes, context, made.result.exchange, digests[1], fresh[0]?.digest);
        const { ruled } = exchange;
        switch (exchange.kind) {
          case "without_revocation": {
            const answered = judge({ ruled }).result;
            if (ruled.reply === "accepted" && !("sign" in answered)) throw new Error("the exchange cannot be answered");
            return Answered.of(answered);
          }
          // A revocation must be committed even if no answer can be composed, so nothing is thrown past here.
          case "revocation_to_commit":
            return Answered.attempt(() => judge({ ruled }).result);
          default:
            return exchange satisfies never;
        }
      }
      if ("access" in made.result) {
        return Answered.of(judge({ ruled: accessTokenReply(rows, digests[0], now) }).result);
      }
      const answerRuled = ({ ruled, writes, issue }: Flow): Answered => {
        const answered = judge({ ruled });
        const { result } = answered;
        if (!("status" in result) || result.status >= 500) throw new Error("the ruled request cannot be answered");
        if (issue !== null) issueAuthorizationCode(host.codes, context, issue.request, issue.key);
        applyWrites(host.sql, [...writes, ...answered.writes], host.maximumRows, now, site);
        return Answered.of(result);
      };
      if ("authorize" in made.result) {
        const { authorize } = made.result;
        return answerRuled(authorizationFlow(host.sql, authorize, [digests, fresh], host.issuer, now));
      }
      if ("consent" in made.result) {
        return answerRuled(consentFlow(host.sql, made.result.consent, [digests, fresh], now));
      }
      if ("attempt" in made.result) {
        const attempt = attemptFlow(rows, digests, now);
        if (attempt.kind === "limited") return answerRuled({ ruled: attempt.ruled, writes: [], issue: null });
        applyWrites(host.sql, attempt.writes, host.maximumRows, now, site);
        return Answered.of({ compute: attempt.counted });
      }
      if ("sign_in" in made.result) {
        return answerRuled(signInFlow(host.sql, made.result.sign_in, [digests, fresh], rows, now));
      }
      if ("logout" in made.result) {
        const provider = { signed: hintSigned, kid: host.setup.kid, issuer: host.issuer };
        const ruled = logoutFlow(host.sql, made.result.logout, [digests, fresh], provider, now);
        return answerRuled({ ...ruled, issue: null });
      }
      if ("logout_answer" in made.result) {
        const ruled = logoutAnswerFlow(host.sql, made.result.logout_answer, [digests], now);
        return answerRuled({ ...ruled, issue: null });
      }
      if ("logout_refusal" in made.result) {
        const ruled = logoutRefusalFlow(host.sql, made.result.logout_refusal, [digests], now);
        return answerRuled({ ...ruled, issue: null });
      }
      applyWrites(host.sql, made.writes, host.maximumRows, now, site);
      return Answered.of(made.result);
    });
    if (decided.kind === "unanswered") throw decided.thrown;
    return decided.result;
  };

  const giveBack = (counted: AttemptReturn): void =>
    host.sql.transaction(() => {
      const now = Math.floor(host.now() / 1000);
      applyWrites(host.sql, returnFlow(host.sql, counted, now), host.maximumRows, now, site);
    });

  // The attempt is counted in one transaction and judged in another, with the hash between them.
  const checked = async (password: NonNullable<Plan["password"]>): Promise<Decision["result"]> => {
    const counted = decide({});
    if (!("compute" in counted)) return counted;
    const { value, hash, salt, n, r, p } = password;
    const expected = fromBase64url(hash) ?? new Uint8Array();
    let derived: Uint8Array;
    try {
      derived = await host.derive({ password: value, salt, n, r, p, length: expected.length }, source);
    } catch (error) {
      giveBack(counted.compute);
      throw error;
    }
    return decide({ password_matched: host.equal(derived, expected) });
  };

  const decision = plan.password === undefined ? decide({}) : await checked(plan.password);
  if ("compute" in decision) throw new Error("the hash was asked for twice");
  if ("attempt" in decision) throw new Error("the attempt was asked for twice");
  if ("exchange" in decision) throw new Error("the exchange was asked for twice");
  if ("access" in decision) throw new Error("the access was asked for twice");
  if ("authorize" in decision) throw new Error("the authorization was asked for twice");
  if ("consent" in decision) throw new Error("the consent was asked for twice");
  if ("sign_in" in decision) throw new Error("the sign-in was asked for twice");
  if ("logout" in decision) throw new Error("the logout was asked for twice");
  if ("logout_answer" in decision) throw new Error("the answer to the logout was asked for twice");
  if ("logout_refusal" in decision) throw new Error("the refused answer to the logout was asked for twice");
  if (!("sign" in decision)) return respond(decision);
  const signature = await sign(host.setup.signingKey, decision.sign);
  return respond(host.core("complete", { pending: decision.pending, signature }) as Made);
};

export const handle = async (request: Request, host: Host): Promise<Response> => {
  try {
    return await answer(request, host);
  } catch (error) {
    // The cause stays out of the response and the log, since it may quote a secret.
    return failure(error instanceof StoreFull ? 503 : 500, headerLanguage(request));
  }
};
