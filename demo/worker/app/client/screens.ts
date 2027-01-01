import { html, screen, type Html, type ScreenOptions } from "../html.ts";
import type { Language } from "../language.ts";
import { messages } from "../messages.ts";
import { Attempt, type CodeReceived, type Exchanged, type Operation } from "./domain/attempt.ts";
import type { AttemptId, Instant, Subject } from "./domain/brand.ts";
import { client, redirectUri, type Refusal, type Tokens, type UserInfo } from "./relying-party.ts";

const button = (label: string, main: boolean): Html =>
  main
    ? html`<button class="ly-button" type="submit">${label}</button>`
    : html`<button class="ly-button ly-button-quiet" type="submit">${label}</button>`;

const hidden = (name: string, value: string): Html => html`<input type="hidden" name="${name}" value="${value}">`;

const form = (action: string, fields: readonly Html[], submit: Html): Html =>
  html`<form method="post" action="${action}">${fields}${submit}</form>`;

const link = (href: string, label: string): Html => html`<p><a href="${href}">${label}</a></p>`;

const actions = (language: Language, id: AttemptId, operations: readonly Operation[]): Html => {
  const words = messages[language];
  const labels: Readonly<Record<Operation, string>> = {
    exchange: words.exchange,
    wrong_verifier: words.exchangeWrongVerifier,
    replay: words.replay,
  };
  const forms = operations.map((operation, index) =>
    form("/client/exchange", [hidden("attempt", id), hidden("operation", operation)], button(labels[operation], index === 0)),
  );
  const explanation = operations.includes("replay") ? html`<p>${words.replayExplanation}</p>` : "";
  return html`<div class="actions">${forms}</div>${explanation}`;
};

const abbreviated = (value: string): string => `${value.slice(0, 8)}...`;

const startAgain = (language: Language): Html => link(`/?lang=${language}`, messages[language].backToStart);

const signedInAs = (language: Language, subject: Subject): Html => {
  const words = messages[language];
  const signOut = form("/client/logout", [hidden("lang", language)], button(words.signOut, false));
  return html`<p>${words.signedInAs(subject)}</p><div class="actions">${signOut}</div>`;
};

export const home = (language: Language, subject?: Subject, options: ScreenOptions = {}): Response => {
  const words = messages[language];
  const unregistered = new URLSearchParams({
    response_type: "code",
    client_id: client.client_id,
    redirect_uri: redirectUri("https://unregistered.example"),
    scope: "openid",
    code_challenge: "A".repeat(43),
    code_challenge_method: "S256",
    ui_locales: language,
  }).toString();
  const steps = words.homeSteps.map((step) => html`<li>${step}</li>`);
  return screen(
    200,
    language,
    words.homeTitle,
    html`${subject === undefined ? "" : signedInAs(language, subject)}<p>${words.homeIntroduction}</p><ol>${steps}</ol>
<div class="actions">${form("/client/start", [hidden("lang", language)], button(words.startDemo, true))}${form("/client/start", [hidden("lang", language), hidden("prompt", "login")], button(words.startAsAnother, false))}</div>
<p>${words.signedInSkips}</p>
<h2>${words.unregisteredTitle}</h2>
<p>${words.unregisteredText}</p>
${link(`/authorize?${unregistered}`, words.unregisteredLink)}
<h2>${words.relatedTitle}</h2>
<ul><li><a href="${words.documentationUrl}" hreflang="${language}">${words.documentation}</a></li><li><a href="https://github.com/saniwa-auth/saniwa-lyren">${words.sourceCode}</a></li></ul>`,
    { ...options, languageSwitch: true },
  );
};

export const signedOut = (language: Language, options: ScreenOptions): Response => {
  const words = messages[language];
  return screen(200, language, words.signedOutTitle, html`<p>${words.signedOutText}</p>
${startAgain(language)}`, options);
};

const expiry = (attempt: CodeReceived, now: Instant): Html => {
  const words = messages[attempt.language];
  const left = Attempt.secondsLeft(attempt, now);
  return html`<p>${left > 0 ? words.secondsLeft(left) : words.codeExpired}</p>`;
};

const code = (language: Language, value: string): Html =>
  html`<dl><dt>${messages[language].codeLabel}</dt><dd>${abbreviated(value)}</dd></dl>`;

export const received = (id: AttemptId, attempt: CodeReceived, now: Instant, options: ScreenOptions = {}): Response => {
  const { language } = attempt;
  const words = messages[language];
  return screen(
    200,
    language,
    words.resultTitle,
    html`<p>${words.codeReceived}</p>
${code(language, attempt.code)}
${expiry(attempt, now)}
${actions(language, id, Attempt.operations(attempt))}
${startAgain(language)}`,
    options,
  );
};

export const alreadyExchanged = (id: AttemptId, attempt: Exchanged): Response => {
  const { language } = attempt;
  const words = messages[language];
  return screen(
    200,
    language,
    words.resultTitle,
    html`<p>${words.alreadyExchanged}</p>
${code(language, attempt.code)}
${actions(language, id, Attempt.operations(attempt))}
${startAgain(language)}`,
  );
};

export const authorizationError = (language: Language, error: string): Response => {
  const words = messages[language];
  return screen(200, language, words.resultTitle, html`<p>${words.providerError(html`<code>${error}</code>`)}</p>
${startAgain(language)}`);
};

export type Problem = "unknownAttempt" | "invalidResponse" | "notPossible";

export const problem = (status: number, language: Language, what: Problem): Response => {
  const words = messages[language];
  return screen(status, language, words.refusedTitle, html`<p>${words[what]}</p>
${startAgain(language)}`);
};

const refusal = (language: Language, refused: Refusal): Html =>
  html`<code>${refused.error}</code> (${messages[language].status(refused.status)})`;

const userInfoResult = (language: Language, answer: UserInfo): Html => {
  const words = messages[language];
  if ("subject" in answer) return html`<p>${words.userInfoAccepted(html`<code>${answer.subject}</code>`)}</p>`;
  if ("refused" in answer) return html`<p>${words.userInfoRefused(refusal(language, answer.refused))}</p>`;
  return html`<p>${words.userInfoUnavailable}</p>`;
};

const part = (token: string, index: number): string => {
  const encoded = (token.split(".")[index] ?? "").replaceAll("-", "+").replaceAll("_", "/");
  const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
  return JSON.stringify(JSON.parse(new TextDecoder().decode(bytes)), null, 2);
};

const utc = (seconds: number): string =>
  new Date(seconds * 1000).toISOString().replace("T", " ").replace(/\.\d+Z$/, " UTC");

const fact = (label: string, value: Html | string): Html => html`<div><dt>${label}</dt><dd>${value}</dd></div>`;

const userInfoFact = (language: Language, answer: UserInfo): Html => {
  const words = messages[language];
  if ("subject" in answer) return fact(words.userInfoSubject, html`<code>${answer.subject}</code>`);
  if ("refused" in answer) return fact(words.userInfo, refusal(language, answer.refused));
  return fact(words.userInfo, words.userInfoMissing);
};

const timeClaims: readonly string[] = ["exp", "iat", "auth_time"];

const time = (name: string, value: unknown): Html | string =>
  // A Date holds no time further from 1970 than this many seconds.
  timeClaims.includes(name) && typeof value === "number" && Math.abs(value) <= 8.64e12
    ? html` <time datetime="${new Date(value * 1000).toISOString()}">${utc(value)}</time>`
    : "";

const claim = ([name, value]: readonly [string, unknown]): Html =>
  html`<div class="claim"><dt>${name}</dt><dd>${typeof value === "string" ? value : JSON.stringify(value)}${time(name, value)}</dd></div>`;

const fold = (summary: string, content: string): Html =>
  html`<details class="ly-fold"><summary>${summary}</summary><pre>${content}</pre></details>`;

export const exchanged = (
  id: AttemptId,
  attempt: Exchanged,
  tokens: Tokens,
  answer: UserInfo,
  options: ScreenOptions,
): Response => {
  const { language } = attempt;
  const words = messages[language];
  return screen(
    200,
    language,
    words.exchangeTitle,
    html`<p>${words.issued}</p>
<dl class="facts">${[
      fact(words.signature, tokens.signatureVerified ? words.signatureVerified : words.signatureNotVerified),
      userInfoFact(language, answer),
      fact(words.accessToken, html`<code>${abbreviated(tokens.accessToken)}</code>`),
      ...(tokens.expiresIn === undefined ? [] : [fact(words.expiresIn, words.seconds(tokens.expiresIn))]),
      ...(tokens.scope === undefined ? [] : [fact(words.scope, html`<code>${tokens.scope}</code>`)]),
    ]}</dl>
<h2>${words.claims}</h2>
<dl class="facts">${Object.entries(tokens.claims).map(claim)}</dl>
<div class="folds">${fold(words.header, part(tokens.idToken, 0))}${fold(words.fullToken, tokens.idToken)}</div>
${actions(language, id, Attempt.operations(attempt))}
${startAgain(language)}`,
    options,
  );
};

export const refusedExchange = (
  id: AttemptId,
  attempt: CodeReceived,
  now: Instant,
  operation: "exchange" | "wrong_verifier",
  refused: Refusal,
): Response => {
  const { language } = attempt;
  const words = messages[language];
  return screen(
    200,
    language,
    words.exchangeTitle,
    html`<p>${words.exchangeRefused(refusal(language, refused))}</p>
${operation === "wrong_verifier" ? html`<p>${words.wrongVerifier}</p>` : ""}
${expiry(attempt, now)}
${actions(language, id, Attempt.operations(attempt))}
${startAgain(language)}`,
  );
};

export const codeLost = (language: Language, refused: Refusal, options: ScreenOptions): Response => {
  const words = messages[language];
  return screen(
    200,
    language,
    words.exchangeTitle,
    html`<p>${words.exchangeRefused(refusal(language, refused))}</p>
<p>${words.codeLost}</p>
${startAgain(language)}`,
    options,
  );
};

export const unreadable = (language: Language, options: ScreenOptions): Response => {
  const words = messages[language];
  return screen(502, language, words.exchangeTitle, html`<p>${words.unreadable}</p>
${startAgain(language)}`, options);
};

export const replayed = (id: AttemptId, attempt: Exchanged, refused: Refusal | undefined, answer: UserInfo): Response => {
  const { language } = attempt;
  const words = messages[language];
  return screen(
    200,
    language,
    words.replayTitle,
    html`<p>${refused === undefined ? words.replayAccepted : words.replayRefused(refusal(language, refused))}</p>
<h2>${words.userInfoAfterReplay}</h2>
${userInfoResult(language, answer)}
${"refused" in answer ? html`<p>${words.revoked}</p>` : ""}
${actions(language, id, Attempt.operations(attempt))}
${startAgain(language)}`,
  );
};
