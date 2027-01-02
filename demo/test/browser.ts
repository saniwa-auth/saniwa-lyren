import { passwords } from "./client.ts";

export type Page = { readonly url: URL; readonly status: number; readonly headers: Headers; readonly body: string };

const unescaped = (text: string): string =>
  text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&amp;", "&");

export class Browser {
  readonly seen: Page[] = [];
  readonly jar = new Map<string, string>();
  readonly #send: (request: Request) => Promise<Response>;
  readonly #origin: string;
  readonly #preferences: Readonly<Record<string, string>>;

  constructor(
    send: (request: Request) => Promise<Response>,
    origin: string,
    preferences: Readonly<Record<string, string>> = {},
  ) {
    this.#send = send;
    this.#origin = origin;
    this.#preferences = preferences;
  }

  async open(path: string, init: RequestInit = {}): Promise<Page> {
    let url = new URL(path, this.#origin);
    let next = init;
    for (;;) {
      const headers = new Headers(next.headers);
      for (const [name, value] of Object.entries(this.#preferences)) headers.set(name, value);
      const cookie = [...this.jar].map(([name, value]) => `${name}=${value}`).join("; ");
      if (cookie !== "") headers.set("cookie", cookie);
      const response = await this.#send(new Request(url, { ...next, headers, redirect: "manual" }));
      for (const set of response.headers.getSetCookie()) {
        const [pair = ""] = set.split(";");
        const [name = "", value = ""] = pair.split("=");
        if (set.includes("Max-Age=0")) this.jar.delete(name);
        else this.jar.set(name, value);
      }
      const page = { url, status: response.status, headers: response.headers, body: await response.text() };
      this.seen.push(page);
      const location = response.headers.get("location");
      if (location === null || new URL(location, url).origin !== this.#origin) return page;
      url = new URL(location, url);
      next = {};
    }
  }

  follow(page: Page, label: string): Promise<Page> {
    const href = new RegExp(`<a href="([^"]*)">${label}</a>`).exec(page.body)?.[1];
    if (href === undefined) throw new Error(`no link "${label}" in\n${page.body}`);
    return this.open(new URL(unescaped(href), page.url).href);
  }

  press(page: Page, label: string, typed: Readonly<Record<string, string>> = {}): Promise<Page> {
    for (const [, action = "", inside = ""] of page.body.matchAll(/<form method="post" action="([^"]*)">(.*?)<\/form>/g)) {
      for (const [, attributes = "", text = ""] of inside.matchAll(/<button class="ly-button(?: ly-button-quiet)?" type="submit"([^>]*)>([^<]*)<\/button>/g)) {
        if (text !== label) continue;
        const fields = new URLSearchParams();
        for (const [, name = "", value = ""] of inside.matchAll(/<input type="hidden" name="([^"]*)" value="([^"]*)">/g)) {
          fields.set(name, unescaped(value));
        }
        const entries = [...inside.matchAll(/<input type="(?:text|password)"([^>]*)>/g)].map(([, written = ""]) => ({
          name: /\sname="([^"]*)"/.exec(written)?.[1] ?? "",
          value: /\svalue="([^"]*)"/.exec(written)?.[1] ?? "",
        }));
        for (const { name, value } of entries) fields.set(name, typed[name] ?? unescaped(value));
        const unknown = Object.keys(typed).filter((name) => !entries.some((entry) => entry.name === name));
        if (unknown.length > 0) throw new Error(`no field ${unknown.join()} in\n${page.body}`);
        const named = /name="([^"]*)" value="([^"]*)"/.exec(attributes);
        if (named !== null) fields.set(named[1] ?? "", named[2] ?? "");
        return this.open(new URL(action, page.url).href, {
          method: "POST",
          headers: {
            "content-type": "application/x-www-form-urlencoded",
            // What a browser sends from a page whose Referrer-Policy is no-referrer.
            origin: page.headers.get("referrer-policy") === "no-referrer" ? "null" : page.url.origin,
            "sec-fetch-site": "same-origin",
          },
          body: fields.toString(),
        });
      }
    }
    throw new Error(`no button "${label}" in\n${page.body}`);
  }
}

export const signInWith = (
  browser: Browser,
  page: Page,
  user = "hanako",
  language: "en" | "ja" = "en",
): Promise<Page> =>
  browser.press(page, language === "en" ? "Sign in" : "ログイン", { username: user, password: passwords[user] ?? "" });

// The provider keeps the old session, as when a browser loses its cookie.
export const forgetSession = (browser: Browser): void => {
  browser.jar.delete("__Host-lyren_session");
};

export const fillCookies = (browser: Browser): void => {
  browser.jar.set("unrelated", "x".repeat(20_000));
  for (let index = 0; index < 200; index++) {
    browser.jar.set(`__Host-lyren_login_${String(index).padStart(16, "0")}`, "A".repeat(43));
  }
};
