import type { Core } from "./core.ts";
import { base64url, randomValue, sha256, sign, type Setup } from "./crypto.ts";
import { failure } from "./html.ts";
import { headerLanguage } from "./language.ts";
import { applyWrites, readRow, StoreFull, type Limits, type Sql, type Write } from "./store.ts";

export type Host = {
  readonly core: Core;
  readonly sql: Sql;
  readonly setup: Setup;
  readonly issuer: string;
  readonly now: () => number;
  readonly maximumRows: Limits;
};

type Plan = {
  readonly digests: readonly string[];
  readonly lookups: readonly { readonly table: string; readonly digest: number }[];
};

type Made = {
  readonly status: number;
  readonly headers: readonly (readonly [string, string])[];
  readonly body: string;
};

type Decision = {
  readonly writes: readonly Write[];
  readonly result: Made | { readonly sign: string; readonly pending: unknown };
};

export const limits = { url: 8192, body: 16384, header: 8192 } as const;

export const readBody = async (request: Request): Promise<Uint8Array | undefined> => {
  const bytes = new Uint8Array(limits.body);
  let length = 0;
  if (request.body === null) return bytes.subarray(0, 0);
  const reader = request.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return bytes.subarray(0, length);
    if (length + value.length > limits.body) {
      await reader.cancel();
      return undefined;
    }
    bytes.set(value, length);
    length += value.length;
  }
};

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
  const asked = {
    method: request.method,
    path: url.pathname,
    query: url.search.slice(1),
    body: base64url(body),
    content_type: contentType,
    authorization,
    cookie,
    accept_language: acceptLanguage,
  };
  const plan = host.core("plan", asked) as Plan;
  const digests = await Promise.all(plan.digests.map(sha256));
  const fresh = await Promise.all(
    [randomValue(), randomValue()].map(async (value) => ({ value, digest: await sha256(value) })),
  );

  // Nothing may await in here: a code has to be read and marked as used in one step.
  const decision = host.sql.transaction(() => {
    const rows = plan.lookups.map(({ table, digest }) => readRow(host.sql, table, digests[digest] ?? ""));
    const now = Math.floor(host.now() / 1000);
    const made = host.core("decide", {
      request: asked,
      now,
      fresh,
      digests,
      rows,
      env: {
        issuer: host.issuer,
        client_secret_digest: host.setup.clientSecretDigest,
        kid: host.setup.kid,
        n: host.setup.n,
        e: host.setup.e,
      },
    }) as Decision;
    applyWrites(host.sql, made.writes, host.maximumRows, now);
    return made.result;
  });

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
