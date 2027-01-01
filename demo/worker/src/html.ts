class Markup {
  readonly #text: string;
  constructor(text: string) {
    this.#text = text;
  }
  toString(): string {
    return this.#text;
  }
}

export type Html = Markup;

const entities: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

const escaped = (value: Html | readonly Html[] | string | number): string => {
  if (value instanceof Markup) return value.toString();
  if (Array.isArray(value)) return value.join("");
  return String(value).replace(/[&<>"']/g, (character) => entities[character] ?? "");
};

export const html = (
  strings: TemplateStringsArray,
  ...values: readonly (Html | readonly Html[] | string | number)[]
): Html => new Markup(strings.reduce((written, text, index) => written + escaped(values[index - 1] ?? "") + text));

export const notice =
  "This is a demo for evaluation. It cannot be used for real authentication. Do not enter real information.";

const policy = "default-src 'none'; style-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'";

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

export const screen = (
  status: number,
  title: string,
  body: Html,
  options: { readonly headers?: Readonly<Record<string, string>>; readonly cookies?: readonly string[] } = {},
): Response => {
  const headers = new Headers({
    ...guarded,
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": policy,
    ...options.headers,
  });
  for (const cookie of options.cookies ?? []) headers.append("Set-Cookie", cookie);
  const page = html`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title><link rel="stylesheet" href="/style.css"></head><body><p class="notice">${notice}</p><main><h1>${title}</h1>${body}</main></body></html>`;
  return new Response(page.toString(), { status, headers });
};

const failures = {
  403: "Forbidden",
  404: "Not found",
  405: "Method not allowed",
  413: "Request too large",
  414: "Address too long",
  429: "Too many requests",
  431: "Headers too large",
  500: "Server error",
  502: "Provider error",
  503: "Service unavailable",
} as const;

export const failure = (status: keyof typeof failures, headers: Readonly<Record<string, string>> = {}): Response =>
  screen(status, failures[status], html`<p>The request was not completed.</p>`, { headers });
