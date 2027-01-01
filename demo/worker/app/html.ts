// The same frame as document in demo/lyren/page.lyr.
import { otherLanguage, type Language } from "./language.ts";
import { messages, type Failure } from "./messages.ts";
import { html, type Html } from "./template.ts";

export { html, type Html } from "./template.ts";

const policy =
  "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";

const guarded = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
} as const;

export const redirect = (location: string, cookies: readonly string[] = []): Response => {
  const headers = new Headers({ ...guarded, Location: location });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 303, headers });
};

export type ScreenOptions = {
  readonly headers?: Readonly<Record<string, string>>;
  readonly cookies?: readonly string[];
  readonly languageSwitch?: boolean;
};

const switchTo = (language: Language): Html =>
  html`<a class="language" href="/?lang=${language}" lang="${language}">${messages[language].languageName}</a>`;

export const screen = (
  status: number,
  language: Language,
  title: string,
  body: Html,
  options: ScreenOptions = {},
): Response => {
  const words = messages[language];
  const headers = new Headers({
    ...guarded,
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": policy,
    Vary: "Accept-Language",
    ...options.headers,
  });
  for (const cookie of options.cookies ?? []) headers.append("Set-Cookie", cookie);
  const switcher = options.languageSwitch === true ? switchTo(otherLanguage(language)) : "";
  const page = html`<!doctype html><html lang="${language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><link rel="icon" href="/logo.svg" type="image/svg+xml"><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/ui.css"></head><body><header class="site-header"><a class="brand" href="/?lang=${language}"><span class="wordmark" aria-hidden="true"></span><span class="visually-hidden">saniwa-lyren</span></a><span class="ly-badge">${words.role}</span>${switcher}</header><p class="notice">${words.notice}</p><main><h1>${title}</h1>${body}</main></body></html>`;
  return new Response(page.toString(), { status, headers });
};

export const failure = (
  status: Failure,
  language: Language,
  headers: Readonly<Record<string, string>> = {},
): Response => {
  const words = messages[language];
  const retry = status === 429 ? html`<p>${words.retryLater}</p>` : "";
  return screen(status, language, words.failures[status], html`<p>${words.notCompleted}</p>${retry}`, { headers });
};
