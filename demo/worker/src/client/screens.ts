import { html, screen, type Html } from "../html.ts";
import { Attempt, type CodeReceived, type Exchanged, type Operation } from "./domain/attempt.ts";
import type { AttemptId, Instant } from "./domain/brand.ts";
import { client, redirectUri, type Refusal, type Tokens, type UserInfo } from "./relying-party.ts";

type Cookies = { readonly cookies?: readonly string[] };

const abbreviated = (value: string): string => `${value.slice(0, 8)}...`;

const startAgain = html`<p><a href="/">Back to the start</a></p>`;

export const home = (): Response => {
  const unregistered = new URLSearchParams({
    response_type: "code",
    client_id: client.client_id,
    redirect_uri: redirectUri("https://unregistered.example"),
    scope: "openid",
    code_challenge: "A".repeat(43),
    code_challenge_method: "S256",
  }).toString();
  return screen(
    200,
    "Demo client",
    html`<p>This site is an OpenID Provider written in Lyren and a client that signs in to it. The client uses the authorization code flow with PKCE.</p>
<form method="post" action="/client/start"><button type="submit">Start the demo</button></form>
<h2>Refused request</h2>
<p><a href="/authorize?${unregistered}">Send a request with an unregistered redirect URI</a>. The provider shows an error and does not redirect.</p>`,
  );
};

const labels: Readonly<Record<Operation, string>> = {
  exchange: "Exchange the code",
  wrong_verifier: "Exchange with a wrong code_verifier",
  replay: "Send the used code again",
};

const forms = (id: AttemptId, operations: readonly Operation[]): readonly Html[] =>
  operations.map(
    (operation) =>
      html`<form method="post" action="/client/exchange"><input type="hidden" name="attempt" value="${id}"><input type="hidden" name="operation" value="${operation}"><button type="submit">${labels[operation]}</button></form>`,
  );

const expiry = (attempt: CodeReceived, now: Instant): Html =>
  html`<p>A code expires 60 seconds after the provider issues it. About ${Attempt.secondsLeft(attempt, now)} seconds were left when this page was made. To see the refusal of an expired code, wait until they have passed and then exchange it.</p>`;

export const received = (id: AttemptId, attempt: CodeReceived, now: Instant, options: Cookies = {}): Response =>
  screen(
    200,
    "Authorization result",
    html`<p>The provider returned an authorization code. The client has not exchanged it.</p>
<dl><dt>Code</dt><dd>${abbreviated(attempt.code)}</dd></dl>
${expiry(attempt, now)}
${forms(id, Attempt.operations(attempt))}
${startAgain}`,
    options,
  );

export const alreadyExchanged = (id: AttemptId, attempt: Exchanged): Response =>
  screen(
    200,
    "Authorization result",
    html`<p>The client has already exchanged this code.</p>
<dl><dt>Code</dt><dd>${abbreviated(attempt.code)}</dd></dl>
${forms(id, Attempt.operations(attempt))}
${startAgain}`,
  );

export const authorizationError = (error: string): Response =>
  screen(200, "Authorization result", html`<p>The provider returned an error: <code>${error}</code></p>
${startAgain}`);

export const problem = (status: number, message: string): Response =>
  screen(status, "Request refused", html`<p>${message}</p>
${startAgain}`);

const refusal = (refused: Refusal): Html => html`<code>${refused.error}</code> (status ${refused.status})`;

const userInfoResult = (answer: UserInfo): Html => {
  if ("subject" in answer) return html`<p>UserInfo accepted the access token. sub: <code>${answer.subject}</code></p>`;
  if ("refused" in answer) return html`<p>UserInfo refused the access token: ${refusal(answer.refused)}</p>`;
  return html`<p>The client could not get a result from UserInfo.</p>`;
};

const part = (token: string, index: number): string => {
  const encoded = (token.split(".")[index] ?? "").replaceAll("-", "+").replaceAll("_", "/");
  const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
  return JSON.stringify(JSON.parse(new TextDecoder().decode(bytes)), null, 2);
};

export const exchanged = (
  id: AttemptId,
  attempt: Exchanged,
  tokens: Tokens,
  answer: UserInfo,
  options: Cookies,
): Response =>
  screen(
    200,
    "Token exchange",
    html`<p>The provider exchanged the code.</p>
<dl><dt>Access token</dt><dd>${abbreviated(tokens.accessToken)}</dd><dt>Expires in</dt><dd>${tokens.expiresIn ?? ""}</dd><dt>Scope</dt><dd>${tokens.scope ?? ""}</dd></dl>
<h2>ID Token</h2>
<pre>${tokens.idToken}</pre>
<h2>Header</h2>
<pre>${part(tokens.idToken, 0)}</pre>
<h2>Claims</h2>
<pre>${JSON.stringify(tokens.claims, null, 2)}</pre>
<h2>Signature</h2>
<p>${tokens.signatureVerified ? "Verified with a key of the provider's JWKS." : "Not verified with the provider's JWKS."}</p>
<h2>UserInfo</h2>
${userInfoResult(answer)}
${forms(id, Attempt.operations(attempt))}
${startAgain}`,
    options,
  );

export const refusedExchange = (
  id: AttemptId,
  attempt: CodeReceived,
  now: Instant,
  operation: "exchange" | "wrong_verifier",
  refused: Refusal,
): Response =>
  screen(
    200,
    "Token exchange",
    html`<p>The provider refused the exchange: ${refusal(refused)}</p>
${operation === "wrong_verifier" ? html`<p>The request had a code_verifier that does not match. Such a request does not use up the code.</p>` : ""}
${expiry(attempt, now)}
${forms(id, Attempt.operations(attempt))}
${startAgain}`,
  );

export const codeLost = (refused: Refusal, options: Cookies): Response =>
  screen(
    200,
    "Token exchange",
    html`<p>The provider refused the exchange: ${refusal(refused)}</p>
<p>The code has expired, or it has already been used. Pressing the button twice also uses the code, because the second request sends a used code again. When a used code is sent again, the provider revokes the access token that it issued for the code.</p>
${startAgain}`,
    options,
  );

export const unreadable = (options: Cookies): Response =>
  screen(
    502,
    "Token exchange",
    html`<p>The provider answered the token request, but the client could not accept the answer. The code may already be used. Start again from the beginning.</p>
${startAgain}`,
    options,
  );

export const replayed = (id: AttemptId, attempt: Exchanged, refused: Refusal | undefined, answer: UserInfo): Response =>
  screen(
    200,
    "Token exchange",
    html`<p>${refused === undefined ? "The provider accepted the used code." : html`The provider refused the used code: ${refusal(refused)}`}</p>
<h2>UserInfo after the second use</h2>
${userInfoResult(answer)}
${"refused" in answer ? html`<p>The access token that the first exchange issued is revoked or has expired.</p>` : ""}
${forms(id, Attempt.operations(attempt))}
${startAgain}`,
  );
