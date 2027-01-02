import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, test } from "node:test";
import { handleClient, type Context } from "../worker/app/client/app.ts";
import { loadSetup, readClientSecret, type Setup } from "../worker/plugins/keys.ts";
import { enter, type Limiter } from "../worker/app/entry.ts";
import { preferredLanguage, type Language } from "../worker/app/language.ts";
import { messages } from "../worker/app/messages.ts";
import { handle, type Host } from "../worker/app/provider/provider.ts";
import { createSchema, maximumRows, type Sql } from "../worker/plugins/store.ts";
import { Browser, forgetSession, signInWith, type Page } from "./browser.ts";
import * as relying from "./client.ts";
import { clientStore, core, database, hashing } from "./harness.ts";

const issuer = "https://op.example";

let sql: Sql;
let setup: Setup;
let host: Host;
let context: Context;
let limiter: Limiter;
let now: number;
let send: (request: Request) => Promise<Response>;

beforeEach(async () => {
  relying.useIssuer(issuer);
  sql = database();
  createSchema(sql);
  setup = await loadSetup(sql);
  now = Date.now();
  host = { core, sql, setup, issuer, now: () => now, maximumRows, ...hashing };
  const provider = (request: Request): Promise<Response> => handle(request, host);
  const { sessions } = await clientStore();
  context = { issuer, secret: async () => readClientSecret(sql), idp: provider, now: () => now, sessions };
  limiter = { limit: async () => ({ success: true }) };
  send = (request) =>
    enter(request, { limiter, client: (forwarded) => handleClient(forwarded, context), provider });
});

const languageOf = (page: Page): string => /<html lang="([^"]*)">/.exec(page.body)?.[1] ?? "";

const browserFor = (language: Language | undefined): Browser =>
  new Browser(send, issuer, language === undefined ? {} : { "accept-language": language });

const signInPage = async (locales: string | undefined, accept: string | null, method = "GET"): Promise<Page> => {
  const parameters = relying.authorizationRequest(relying.pkce().challenge);
  const asked = locales === undefined ? parameters : { ...parameters, ui_locales: locales };
  const browser = new Browser(send, issuer, accept === null ? {} : { "accept-language": accept });
  const page =
    method === "GET"
      ? await browser.open(relying.authorizePath(asked))
      : await browser.open("/authorize", {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams(asked).toString(),
        });
  assert.equal(page.status, 200, page.body);
  return page;
};

describe("the choice of a language", () => {
  // The client chooses in TypeScript and the provider in Lyren, so both answer each case.
  const headers: [string | null, Language][] = [
    [null, "en"],
    ["", "en"],
    ["ja", "ja"],
    ["ja-JP,ja;q=0.9,en-US;q=0.8", "ja"],
    ["en-US,en;q=0.9,ja;q=0.8", "en"],
    ["fr-FR, de;q=0.9", "en"],
    ["fr, ja;q=0.5, en;q=0.4", "ja"],
    ["en;q=0.4, ja;q=0.5", "ja"],
    ["en;q=0.001, ja;q=0.002", "ja"],
    ["ja;q=0, en;q=0.1", "en"],
    ["ja;q=0", "en"],
    ["ja;q=0.5,en;q=0.5", "ja"],
    ["en;q=0.5,ja;q=0.5", "en"],
    ["JA-jp", "ja"],
    ["jav", "en"],
    ["j", "en"],
    ["*", "en"],
    [",,,ja", "ja"],
    [" ja ; q=0.8 ", "ja"],
    ["ja;q=1.000, en", "ja"],
    ["ja;q=1.5, en;q=0.5", "en"],
    ["ja;q=abc, en;q=0.1", "en"],
    ["ja;q=0.0001, en;q=0.001", "en"],
    ["ja;level=1, en;q=0.1", "en"],
    ["ja;q=0.9;q=1, en;q=0.1", "en"],
    ["en;Q=0.1, ja;q=0.2", "ja"],
  ];

  test("Accept-Language, in the client and in the provider", async () => {
    for (const [header, language] of headers) {
      assert.equal(preferredLanguage(header), language, `client ${header}`);
      assert.equal(languageOf(await signInPage(undefined, header)), language, `provider ${header}`);
    }
  });

  test("ui_locales comes before Accept-Language", async () => {
    const cases: [string, string | null, Language][] = [
      ["en", "ja", "en"],
      ["ja", "en", "ja"],
      ["fr en ja", "ja", "en"],
      ["fr ja-JP en", "en", "ja"],
      ["ja-Hira-JP", null, "ja"],
      ["JA", null, "ja"],
      ["  en", "ja", "en"],
      ["fr de", "ja", "ja"],
      ["fr de", null, "en"],
      ["", "ja", "ja"],
      ["jax japanese en", "ja", "en"],
    ];
    for (const [locales, accept, language] of cases) {
      for (const method of ["GET", "POST"]) {
        assert.equal(languageOf(await signInPage(locales, accept, method)), language, `${method} "${locales}" ${accept}`);
      }
    }
  });

  test("the consent screen keeps the language of the sign-in screen", async () => {
    for (const [chosen, later] of [
      ["ja", "en"],
      ["en", "ja"],
    ] as const) {
      const parameters = { ...relying.authorizationRequest(relying.pkce().challenge), ui_locales: chosen };
      const browser = browserFor(later);
      const signIn = await browser.open(relying.authorizePath(parameters));
      assert.equal(languageOf(signIn), chosen);
      const consent = await signInWith(browser, signIn, "hanako", chosen);
      assert.equal(languageOf(consent), chosen, consent.body);
    }
  });

  test("the start screen takes lang, and else Accept-Language", async () => {
    const cases: [string, Language, Language][] = [
      ["/?lang=ja", "en", "ja"],
      ["/?lang=en", "ja", "en"],
      ["/", "ja", "ja"],
      ["/?lang=fr", "ja", "ja"],
      ["/?lang=JA", "en", "en"],
      ["/?lang=", "ja", "ja"],
    ];
    for (const [path, accept, language] of cases) {
      const page = await browserFor(accept).open(path);
      assert.equal(languageOf(page), language, path);
      const other = language === "ja" ? "en" : "ja";
      assert.ok(page.body.includes(`<a class="language" href="/?lang=${other}" lang="${other}">`), path);
      assert.ok(page.body.includes(`<input type="hidden" name="lang" value="${language}">`), path);
    }
    const posted = await send(
      new Request(`${issuer}/client/start`, {
        method: "POST",
        headers: { origin: issuer, "accept-language": "ja", "content-type": "application/x-www-form-urlencoded" },
        body: "lang=fr",
      }),
    );
    assert.equal(new URL(posted.headers.get("location") ?? "").searchParams.get("ui_locales"), "ja");
  });

  test("a run keeps the language it started in, whatever the browser asks for", async () => {
    for (const [chosen, asked] of [
      ["ja", "en"],
      ["en", "ja"],
    ] as const) {
      const words = messages[chosen];
      const browser = browserFor(asked);
      const signIn = await browser.press(await browser.open(`/?lang=${chosen}`), words.startDemo);
      const consent = await signInWith(browser, signIn, "hanako", chosen);
      const result = await browser.press(consent, chosen === "ja" ? "許可" : "Allow");
      const tokens = await browser.press(result, words.exchange);
      const replayed = await browser.press(tokens, words.replay);
      const reloaded = await browser.open(result.url.href);
      for (const page of [signIn, consent, result, tokens, replayed, reloaded]) {
        assert.equal(languageOf(page), chosen, page.url.pathname);
      }
      assert.ok(!browser.seen.slice(1).some((page) => page.body.includes('class="language"')));
    }
  });

  test("the provider says which languages it has", async () => {
    const metadata = (await (await send(new Request(`${issuer}/.well-known/openid-configuration`))).json()) as object;
    assert.deepEqual((metadata as { ui_locales_supported: unknown }).ui_locales_supported, ["ja", "en"]);
  });
});

const japanese = /[\u3040-\u30ff\u4e00-\u9faf]/;

const secrets = (): string[] => {
  const key = JSON.parse(
    String(sql.all("SELECT value FROM rows WHERE tbl = 'setup' AND key = 'signing_key'")[0]?.["value"]),
  ) as Record<string, string>;
  return [readClientSecret(sql), ...["d", "p", "q", "dp", "dq", "qi"].map((member) => key[member] ?? "")];
};

const assertScreen = (page: Page, language: Language): void => {
  const where = `${page.status} ${page.url.pathname}\n${page.body}`;
  assert.match(page.headers.get("content-type") ?? "", /^text\/html/, where);
  assert.equal(languageOf(page), language, where);
  assert.equal(page.headers.get("vary"), "Accept-Language", where);
  assert.equal(page.headers.get("content-language"), null);
  assert.equal(
    page.headers.get("content-security-policy"),
    "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  );
  assert.ok(page.body.includes(`<p class="notice">${messages[language].notice}</p>`), where);
  assert.ok(page.body.includes('<link rel="icon" href="/logo.svg" type="image/svg+xml">'), where);
  assert.ok(page.body.includes('<link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/ui.css">'), where);
  assert.ok(page.body.includes('<span class="visually-hidden">saniwa-lyren</span>'), where);
  const heading = /<h1>([^<]*)<\/h1>/.exec(page.body)?.[1] ?? "";
  if (language === "ja") {
    assert.match(heading, japanese, where);
  } else {
    // The switch to the other language is named in that language.
    assert.doesNotMatch(page.body.replace(/<a class="language"[^>]*>[^<]*<\/a>/, ""), japanese, where);
  }
};

const idpWords = {
  ja: { allow: "許可", deny: "拒否", wrong: "ユーザー名またはパスワードが正しくありません。" },
  en: { allow: "Allow", deny: "Deny", wrong: "The user name or the password is not correct." },
} as const;

describe("every screen in both languages", () => {
  for (const language of ["ja", "en"] as const) {
    test(language, async () => {
      const words = messages[language];
      const buttons = idpWords[language];
      const browser = browserFor(language);
      const screens: Page[] = [];
      const see = async (page: Page | Promise<Page>): Promise<Page> => {
        const seen = await page;
        screens.push(seen);
        return seen;
      };
      const run = async (decision: string = buttons.allow): Promise<Page> => {
        forgetSession(browser);
        const home = await see(browser.open("/"));
        const signIn = await see(browser.press(home, words.startDemo));
        const consent = await see(signInWith(browser, signIn, "hanako", language));
        return see(browser.press(consent, decision));
      };
      const override = (path: string, response: () => Response): (() => void) => {
        const working = context.idp;
        context = {
          ...context,
          idp: async (request) => (new URL(request.url).pathname === path ? response() : working(request)),
        };
        return () => {
          context = { ...context, idp: working };
        };
      };
      const post = (path: string, body: string, headers: Record<string, string> = {}): Promise<Page> =>
        see(
          browser.open(path, {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded", origin: issuer, ...headers },
            body,
          }),
        );

      const result = await run();
      const refused = await see(browser.press(result, words.exchangeWrongVerifier));
      const tokens = await see(browser.press(refused, words.exchange));
      await see(browser.press(tokens, words.replay));
      await see(browser.open(result.url.href));
      await run(buttons.deny);

      const late = await run();
      now += 60_000;
      await see(browser.open(late.url.href));
      await see(browser.press(late, words.exchange));

      let restore = override("/userinfo", () => new Response(null, { status: 500 }));
      await see(browser.press(await run(), words.exchange));
      restore();
      const broken = await run();
      restore = override("/token", () => Response.json({}));
      await see(browser.press(broken, words.exchange));
      restore();
      const down = await run();
      restore = override("/token", () => new Response(null, { status: 500 }));
      await see(browser.press(down, words.exchange));
      restore();

      const open = await run();
      const attempt = /name="attempt" value="([^"]*)"/.exec(open.body)?.[1] ?? "";
      await post("/client/exchange", `attempt=${attempt}&operation=replay`);
      await post("/client/exchange", "attempt=unknown&operation=exchange");
      const changed = new URL(open.url);
      changed.searchParams.set("iss", "https://other.example");
      await see(browser.open(changed.href));
      await see(browserFor(language).open(open.url.href));

      const home = await see(browser.open("/"));
      await see(browser.follow(home, words.unregisteredLink));
      const parameters = relying.authorizationRequest(relying.pkce().challenge);
      await see(browser.open(relying.authorizePath({ ...parameters, client_id: "other" })));
      await see(browser.open("/authorize?state=%ff"));
      await post("/login", "request=a&binding=b&user=hanako");
      await post("/consent", "request=a&binding=b&decision=allow");
      await see(browser.open("/nothing"));
      await see(browser.open("/authorize", { method: "PUT" }));
      await see(browser.open("/client/unknown"));
      await see(browser.open("/client/start"));
      await post("/client/start", "", { origin: "https://other.example" });
      await post("/client/start", "a".repeat(16385));
      await post("/token", "a".repeat(16385));
      await see(browser.open(`/?${"a".repeat(8192)}`));
      await see(browser.open(`/jwks?${"a".repeat(8192)}`));
      await see(browser.open("/jwks", { headers: { authorization: "a".repeat(8193) } }));
      forgetSession(browser);
      const again = await see(browser.open(relying.authorizePath(parameters)));
      const label = language === "en" ? "Sign in" : "ログイン";
      const wrong = await see(browser.press(again, label, { username: "hanako", password: "wrong" }));
      assert.ok(wrong.body.includes(buttons.wrong), wrong.body);
      host = { ...host, maximumRows: { ...maximumRows, login: 0 } };
      await see(browser.open(relying.authorizePath(parameters)));
      host = { ...host, maximumRows };
      limiter = { limit: async () => ({ success: false }) };
      const limited = await see(browser.open("/"));
      assert.ok(limited.body.includes(words.retryLater));
      limiter = { limit: async () => Promise.reject(new Error("down")) };
      await see(browser.open("/"));

      for (const page of screens) assertScreen(page, language);
      const statuses = new Set(screens.map((page) => page.status));
      assert.deepEqual([...statuses].sort(), [200, 400, 403, 404, 405, 413, 414, 429, 431, 500, 502, 503]);
      for (const page of browser.seen) {
        const everything = `${page.body}\n${[...page.headers].join("\n")}`;
        for (const value of secrets()) assert.ok(!everything.includes(value), page.url.pathname);
      }
    });
  }
});

describe("what was stored before screens had a language", () => {
  test("a login row without a language counts as expired", async () => {
    const browser = browserFor("ja");
    const signIn = await browser.open(relying.authorizePath(relying.authorizationRequest(relying.pkce().challenge)));
    const [row] = sql.all("SELECT key, value FROM rows WHERE tbl = 'login'");
    const { language: _, ...without } = JSON.parse(String(row?.["value"])) as Record<string, unknown>;
    sql.all("UPDATE rows SET value = ? WHERE tbl = 'login'", JSON.stringify(without));
    const page = await signInWith(browser, signIn, "hanako", "ja");
    assert.equal(page.status, 400);
    assert.ok(page.body.includes("このログインの要求は無効か、期限が切れています。"), page.body);
  });

  test("a client cookie without a language counts as expired", async () => {
    const browser = browserFor("ja");
    const signIn = await browser.press(await browser.open("/"), messages.ja.startDemo);
    const result = await browser.press(await signInWith(browser, signIn, "hanako", "ja"), "許可");
    for (const [name, value] of browser.jar) {
      if (!name.startsWith("__Host-lyren_client_")) continue;
      const [kind, _, ...rest] = value.split(".");
      browser.jar.set(name, [kind, ...rest].join("."));
    }
    for (const page of [await browser.open(result.url.href), await browser.press(result, messages.ja.exchange)]) {
      assert.equal(page.status, 400);
      assert.ok(page.body.includes(messages.ja.unknownAttempt), page.body);
    }
  });
});

describe("the colors", () => {
  const style = readFileSync(new URL("../worker/public/style.css", import.meta.url), "utf8");
  const colors = new Map(
    [...style.matchAll(/--([a-z]+): light-dark\((#[0-9a-f]{6}), (#[0-9a-f]{6})\);/g)].map(
      ([, name = "", light = "", dark = ""]) => [name, [light, dark]],
    ),
  );
  const luminance = (color: string): number => {
    const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
      const part = Number.parseInt(color.slice(at, at + 2), 16) / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };

  test("text has a contrast of 4.5 to 1 or more, light and dark", () => {
    const pairs = ["text", "muted", "accent", "bad"].flatMap((text) => ["bg", "surface"].map((ground) => [text, ground]));
    for (const [text = "", ground = ""] of pairs) {
      for (const scheme of [0, 1]) {
        const [high = 0, low = 0] = [text, ground]
          .map((name) => luminance(colors.get(name)?.[scheme] ?? ""))
          .sort((one, other) => other - one);
        const ratio = (high + 0.05) / (low + 0.05);
        assert.ok(ratio >= 4.5, `${text} on ${ground} (${scheme === 0 ? "light" : "dark"}): ${ratio.toFixed(2)}`);
      }
    }
  });
});

describe("the style sheet of the parts from Lyren UI", () => {
  test("its colors are only variables", () => {
    const parts = readFileSync(new URL("../worker/public/ui.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    assert.doesNotMatch(parts, /#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|hwb|lab|lch|oklab|oklch|light-dark|color-mix)\(/i);
    assert.doesNotMatch(parts, /--[a-z-]+\s*:/);
    const painted = [
      ...parts.matchAll(/(?<![\w-])([\w-]*color|background|border(?:-top|-right|-bottom|-left)?|outline|box-shadow|fill|stroke):([^;}]*)/g),
    ];
    assert.ok(painted.length > 15);
    // What is left of a value after the variables, the keywords and the lengths would name a color.
    for (const [declaration, , value = ""] of painted) {
      const left = value.replace(/var\(--[a-z-]+(, monospace)?\)|linear-gradient|currentColor|transparent|solid|inset|center|[\d.]+(px|rem|em|%)?|[(),/]/g, "");
      assert.equal(left.trim(), "", declaration);
    }
  });
});
