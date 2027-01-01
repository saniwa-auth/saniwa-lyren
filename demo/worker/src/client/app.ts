import * as oauth from "oauth4webapi";
import { clientCookiePrefix as prefix } from "../cookies.ts";
import { sha256 } from "../crypto.ts";
import { failure, redirect } from "../html.ts";
import { limits, readBody } from "../provider.ts";
import { Attempt } from "./domain/attempt.ts";
import { AccessToken, AttemptId, AuthorizationCode, AuthorizationState, CodeVerifier, Instant, Nonce } from "./domain/brand.ts";
import { authorizationUrl, client, discover, exchange, userInfo, type Provider } from "./relying-party.ts";
import * as screens from "./screens.ts";

export type Context = Provider & { readonly now: () => number };

// Fewer than the entry passes on, so none of the kept attempts is dropped there.
const keptAttempts = 8;

const attributes = "Path=/; Secure; HttpOnly; SameSite=Lax";

const pairs = (request: Request): [string, string][] =>
  (request.headers.get("cookie") ?? "").split(";").map((part) => {
    const [name = "", ...value] = part.trim().split("=");
    return [name, value.join("=")];
  });

const identify = async (state: AuthorizationState): Promise<AttemptId> => {
  const id = AttemptId((await sha256(state)).slice(0, 16));
  if (id === undefined) throw new Error("a digest is too short");
  return id;
};

const kept = (id: AttemptId, attempt: Attempt): string =>
  `${prefix}${id}=${Attempt.fields(attempt).join(".")}; ${attributes}; Max-Age=600`;

// A browser lists cookies of one path from the oldest on.
const overflow = (request: Request): string[] => {
  const names = pairs(request)
    .map(([name]) => name)
    .filter((name) => name.startsWith(prefix));
  return names.slice(0, Math.max(0, names.length - keptAttempts + 1)).map((name) => `${name}=; ${attributes}; Max-Age=0`);
};

const removed = (id: AttemptId): string => `${prefix}${id}=; ${attributes}; Max-Age=0`;

const find = (request: Request, id: AttemptId): Attempt | undefined => {
  const [value, second] = pairs(request)
    .filter(([name]) => name === `${prefix}${id}`)
    .map(([, value]) => value);
  return value === undefined || second !== undefined ? undefined : Attempt.restore(value.split("."));
};

const instant = (context: Context): Instant => Instant(Math.floor(context.now() / 1000)) as Instant;

const sameOrigin = (request: Request, issuer: string): boolean => {
  const origin = request.headers.get("origin");
  if (origin === new URL(issuer).origin) return true;
  // Referrer-Policy no-referrer makes a browser send "null" as the origin of a form post.
  return origin === "null" && request.headers.get("sec-fetch-site") === "same-origin";
};

const unknown = "This attempt is not known to this browser, or it has expired.";

const start = async (request: Request, context: Context): Promise<Response> => {
  const state = AuthorizationState(oauth.generateRandomState()) as AuthorizationState;
  const nonce = Nonce(oauth.generateRandomNonce()) as Nonce;
  const verifier = CodeVerifier(oauth.generateRandomCodeVerifier()) as CodeVerifier;
  const location = await authorizationUrl(context, state, nonce, verifier);
  const cookie = kept(await identify(state), Attempt.start(state, nonce, verifier));
  return redirect(location, [...overflow(request), cookie]);
};

const callback = async (request: Request, context: Context): Promise<Response> => {
  const parameters = new URL(request.url).searchParams;
  const state = AuthorizationState(parameters.get("state"));
  if (state === undefined) return screens.problem(400, unknown);
  const id = await identify(state);
  const attempt = find(request, id);
  if (attempt === undefined) return screens.problem(400, unknown);

  const server = await discover(context);
  let returned: URLSearchParams;
  try {
    returned = oauth.validateAuthResponse(server, client, parameters, attempt.state);
  } catch (error) {
    if (error instanceof oauth.AuthorizationResponseError) return screens.authorizationError(error.error);
    return screens.problem(400, "This authorization response is not valid.");
  }
  const code = AuthorizationCode(returned.get("code"));
  const arrived = code === undefined ? undefined : Attempt.arrive(attempt, code, instant(context));
  if (arrived === undefined) return screens.problem(400, "This authorization response is not valid.");
  return arrived.kind === "exchanged"
    ? screens.alreadyExchanged(id, arrived)
    : screens.received(id, arrived, instant(context), { cookies: [kept(id, arrived)] });
};

const operate = async (request: Request, context: Context): Promise<Response> => {
  const body = await readBody(request);
  if (body === undefined) return failure(413);
  const form = new URLSearchParams(new TextDecoder().decode(body));
  const id = AttemptId(form.get("attempt"));
  const attempt = id === undefined ? undefined : find(request, id);
  if (id === undefined || attempt === undefined) return screens.problem(400, unknown);
  const command = Attempt.command(attempt, form.get("operation"));
  if (command === undefined) return screens.problem(400, "This operation is not possible now.");

  const server = await discover(context);
  const verifier = command.operation === "wrong_verifier" ? oauth.generateRandomCodeVerifier() : command.attempt.verifier;
  const answer = await exchange(context, server, command.attempt, verifier);
  if (command.operation === "replay") {
    const after = await userInfo(context, server, command.attempt.accessToken, oauth.skipSubjectCheck);
    return screens.replayed(id, command.attempt, "refused" in answer ? answer.refused : undefined, after);
  }
  if ("refused" in answer) {
    const open = Attempt.afterRefusal(command, answer.refused.error);
    if (open === undefined) return screens.codeLost(answer.refused, { cookies: [removed(id)] });
    return screens.refusedExchange(id, open, instant(context), command.operation, answer.refused);
  }
  const accessToken = "tokens" in answer ? AccessToken(answer.tokens.accessToken) : undefined;
  if (!("tokens" in answer) || accessToken === undefined) return screens.unreadable({ cookies: [removed(id)] });
  const done = Attempt.redeem(command.attempt, accessToken);
  const info = await userInfo(context, server, accessToken, answer.tokens.claims.sub);
  return screens.exchanged(id, done, answer.tokens, info, { cookies: [kept(id, done)] });
};

const routes = {
  "/": { method: "GET", run: async () => screens.home() },
  "/client/start": { method: "POST", run: start },
  "/client/callback": { method: "GET", run: callback },
  "/client/exchange": { method: "POST", run: operate },
} as const;

export const isClientPath = (path: string): boolean =>
  path === "/" || path === "/client" || path.startsWith("/client/");

export const handleClient = async (request: Request, context: Context): Promise<Response> => {
  const url = new URL(request.url);
  if (request.url.length > limits.url) return failure(414);
  if (!Object.hasOwn(routes, url.pathname)) return failure(404);
  const route = routes[url.pathname as keyof typeof routes];
  if (request.method !== route.method) return failure(405, { Allow: route.method });
  if (route.method === "POST" && !sameOrigin(request, context.issuer)) return failure(403);
  try {
    return await route.run(request, context);
  } catch {
    // The error may carry the request to the token endpoint, so nothing of it is shown.
    return failure(502);
  }
};
