import { createHash, randomBytes } from "node:crypto";

export const clientId = "demo-client";
export let redirectUri = "https://op.example/client/callback";

export const useIssuer = (issuer: string): void => {
  redirectUri = `${issuer}/client/callback`;
};

export type Send = (path: string, init?: RequestInit) => Promise<Response>;

export type Form = Record<string, string> | [string, string][] | string;

const encoded = (form: Form): string => (typeof form === "string" ? form : new URLSearchParams(form).toString());

export const post = (send: Send, path: string, form: Form, headers: Record<string, string> = {}): Promise<Response> =>
  send(path, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", ...headers },
    body: encoded(form),
  });

export const pkce = (): { verifier: string; challenge: string } => {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
};

export const authorizationRequest = (challenge: string): Record<string, string> => ({
  response_type: "code",
  client_id: clientId,
  redirect_uri: redirectUri,
  scope: "openid",
  state: "state-1",
  nonce: "nonce-1",
  code_challenge: challenge,
  code_challenge_method: "S256",
});

export const authorizePath = (parameters: Form): string => `/authorize?${encoded(parameters)}`;

const hidden = (html: string, name: string): string => {
  const found = new RegExp(`name="${name}" value="([A-Za-z0-9_-]+)"`).exec(html);
  if (found?.[1] === undefined) throw new Error(`the page has no hidden field ${name}`);
  return found[1];
};

export type Started = {
  request: string;
  binding: string;
  cookie: string;
  verifier: string;
  page: Response;
  html: string;
  // Set by login, as a browser keeps the cookie.
  session: string;
};

export const startedBy = async (page: Response, verifier: string): Promise<Started> => {
  const html = await page.text();
  const cookie = (page.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  return { request: hidden(html, "request"), binding: hidden(html, "binding"), cookie, verifier, page, html, session: "" };
};

export const start = async (send: Send, extra: Record<string, string> = {}): Promise<Started> => {
  const { verifier, challenge } = pkce();
  const page = await send(authorizePath({ ...authorizationRequest(challenge), ...extra }), { redirect: "manual" });
  return startedBy(page, verifier);
};

export const passwords: Readonly<Record<string, string>> = { hanako: "lyren-hanako", taro: "lyren-taro" };

const found = (response: Response): string | undefined =>
  response.headers
    .getSetCookie()
    .find((cookie) => cookie.startsWith("__Host-lyren_session="))
    ?.split(";")[0];

export const login = async (
  send: Send,
  started: Started,
  user = "hanako",
  cookie = started.cookie,
  password = passwords[user] ?? "",
): Promise<Response> => {
  const form = { request: started.request, binding: started.binding, username: user, password };
  const response = await post(send, "/login", form, { cookie });
  started.session = found(response) ?? started.session;
  return response;
};

export const sessionCookie = (response: Response): string => {
  const cookie = found(response);
  if (cookie === undefined) throw new Error(`no session cookie, status ${response.status}`);
  return cookie;
};

export const consent = (
  send: Send,
  started: Started,
  decision = "allow",
  cookie = [started.cookie, started.session].filter((part) => part !== "").join("; "),
): Promise<Response> =>
  post(send, "/consent", { request: started.request, binding: started.binding, decision }, { cookie });

export const location = (response: Response): URL => {
  const value = response.headers.get("location");
  if (value === null) throw new Error(`no redirect, status ${response.status}`);
  return new URL(value);
};

export const obtainCode = async (
  send: Send,
  user = "hanako",
): Promise<{ code: string; verifier: string; redirected: URL }> => {
  const started = await start(send);
  await (await login(send, started, user)).text();
  const redirected = location(await consent(send, started));
  return { code: redirected.searchParams.get("code") ?? "", verifier: started.verifier, redirected };
};

export const basic = (secret: string, id = clientId): string =>
  `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`;

export const tokenRequest = (code: string, verifier: string): Record<string, string> => ({
  grant_type: "authorization_code",
  code,
  redirect_uri: redirectUri,
  code_verifier: verifier,
});

export const exchange = (send: Send, secret: string, form: Form): Promise<Response> =>
  post(send, "/token", form, { authorization: basic(secret) });

export const userinfo = (send: Send, token: string): Promise<Response> =>
  send("/userinfo", { headers: { authorization: `Bearer ${token}` } });
