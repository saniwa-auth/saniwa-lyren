import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { handleClient, type Context } from "../worker/app/client/app.ts";
import { Attempt } from "../worker/app/client/domain/attempt.ts";
import {
  AccessToken,
  AuthorizationCode,
  AuthorizationState,
  CodeVerifier,
  Instant,
  Nonce,
} from "../worker/app/client/domain/brand.ts";
import { clientCookiePrefix, loginCookiePrefix, longestCookie, sessionCookiePrefix } from "../worker/app/cookies.ts";
import { loadSetup, readClientSecret, type Setup } from "../worker/plugins/keys.ts";
import { enter } from "../worker/app/entry.ts";
import { messages } from "../worker/app/messages.ts";
import { handle, type Host } from "../worker/app/provider/provider.ts";
import { createSchema, maximumRows, type Sql } from "../worker/plugins/store.ts";
import { Browser, fillCookies, forgetSession, signInWith, type Page } from "./browser.ts";
import * as relying from "./client.ts";
import { clientStore, core, database, hashing } from "./harness.ts";

const issuer = "https://op.example";

let sql: Sql;
let setup: Setup;
let host: Host;
let context: Context;
let now: number;
let send: (request: Request) => Promise<Response>;
let browser: Browser;

beforeEach(async () => {
  sql = database();
  createSchema(sql);
  setup = await loadSetup(sql);
  now = Date.now();
  host = { core, sql, setup, issuer, now: () => now, maximumRows, ...hashing };
  const provider = (request: Request): Promise<Response> => handle(request, host);
  const { sessions } = await clientStore();
  context = { issuer, secret: async () => readClientSecret(sql), idp: provider, now: () => now, sessions };
  send = (request) =>
    enter(request, {
      limiter: { limit: async () => ({ success: true }) },
      client: (forwarded) => handleClient(forwarded, context),
      provider,
    });
  browser = new Browser(send, issuer);
});

const toCallback = async (decision = "Allow", user = "hanako"): Promise<Page> => {
  forgetSession(browser);
  const signIn = await browser.press(await browser.open("/"), "Start the demo");
  assert.equal(signIn.status, 200);
  const consent = await signInWith(browser, signIn, user);
  return browser.press(consent, decision);
};

const buttons = (page: Page): string[] =>
  [...page.body.matchAll(/<button class="ly-button(?: ly-button-quiet)?" type="submit"[^>]*>([^<]*)<\/button>/g)].map(([, label = ""]) => label);

const attemptCookies = (): string[] =>
  [...browser.jar.keys()].filter((name) => name.startsWith(clientCookiePrefix) && name.length === clientCookiePrefix.length + 16);

// The access token is the last field of the cookie of an exchanged attempt.
const keptAccessToken = (): string =>
  attemptCookies()
    .map((name) => browser.jar.get(name))
    .join(" ")
    .split(".")
    .at(-1) ?? "";

const override = (path: string, answer: (response: Response) => Promise<Response> | Response): void => {
  const inner = context.idp;
  context = {
    ...context,
    idp: async (request) => {
      const response = await inner(request);
      return new URL(request.url).pathname === path ? answer(response) : response;
    },
  };
};

const assertCodeLost = (page: Page): void => {
  assert.equal(page.status, 200);
  assert.match(page.body, /The IdP refused the exchange: <code>invalid_grant<\/code> \(status 400\)/);
  assert.match(page.body, /The code has expired, has already been used, or was revoked by a sign-out\./);
  assert.match(page.body, /If the button was pressed twice/);
  assert.match(page.body, /the IdP revokes the access token/);
  assert.ok(!page.body.includes("seconds"), page.body);
  assert.deepEqual(buttons(page), []);
  assert.match(page.body, /<a href="\/\?lang=en">Back to the start<\/a>/);
  assert.match(page.headers.get("set-cookie") ?? "", /^__Host-lyren_client_[\w-]{16}=; .*Max-Age=0$/);
  assert.deepEqual(attemptCookies(), []);
};

const count = (table: string): number =>
  Number(sql.all("SELECT COUNT(*) AS total FROM rows WHERE tbl = ?", table)[0]?.["total"]);

const secrets = (): string[] => {
  const key = JSON.parse(
    String(sql.all("SELECT value FROM rows WHERE tbl = 'setup' AND key = 'signing_key'")[0]?.["value"]),
  ) as Record<string, string>;
  return [readClientSecret(sql), ...["d", "p", "q", "dp", "dq", "qi"].map((member) => key[member] ?? "")];
};

const assertScreens = (): void => {
  const hidden = secrets();
  assert.ok(hidden.every((value) => value.length > 20));
  for (const page of browser.seen) {
    const everything = `${page.body}\n${[...page.headers].join("\n")}`;
    for (const value of hidden) assert.ok(!everything.includes(value), page.url.pathname);
    if (!(page.headers.get("content-type") ?? "").startsWith("text/html")) continue;
    const language = /<html lang="(ja|en)">/.exec(page.body)?.[1] as "ja" | "en";
    assert.ok(page.body.includes(`<p class="notice">${messages[language].notice}</p>`), page.body);
    assert.equal(page.headers.get("vary"), "Accept-Language");
    assert.ok(page.body.includes('<link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/ui.css">'), page.body);
    assert.equal(page.headers.get("cache-control"), "no-store");
    assert.equal(page.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.equal(page.headers.get("referrer-policy"), "no-referrer");
    assert.equal(
      page.headers.get("content-security-policy"),
      "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    );
  }
};

describe("the demo client", () => {
  test("sign in, consent, exchange, and a second use of the code", async () => {
    const result = await toCallback();
    assert.equal(result.url.pathname, "/client/callback");
    const code = result.url.searchParams.get("code") ?? "";
    assert.ok(result.body.includes(`<dd>${code.slice(0, 8)}...</dd>`));
    assert.ok(!result.body.includes(code));
    assert.match(result.body, /About 60 seconds were left/);
    assert.equal(count("token"), 0);

    const tokens = await browser.press(result, "Exchange the code");
    assert.equal(tokens.status, 200, tokens.body);
    assert.match(tokens.body, /<dt>Signature verification<\/dt><dd>Succeeded<\/dd>/);
    assert.match(tokens.body, /&quot;alg&quot;: &quot;RS256&quot;/);
    assert.match(tokens.body, /<div class="claim"><dt>sub<\/dt><dd>hanako<\/dd><\/div>/);
    assert.match(tokens.body, /<dt>UserInfo sub<\/dt><dd><code>hanako<\/code><\/dd>/);
    const access = keptAccessToken();
    assert.equal(access.length, 43);
    assert.ok(tokens.body.includes(`<dd><code>${access.slice(0, 8)}...</code></dd>`));
    assert.ok(!tokens.body.includes(access));

    const again = await browser.press(tokens, "Send the used code again");
    assert.match(again.body, /The IdP refused the used code: <code>invalid_grant<\/code> \(status 400\)/);
    assert.match(again.body, /The IdP refused the access token: <code>invalid_token<\/code> \(status 401\)/);
    assert.match(again.body, /has been revoked or has expired/);
    assert.ok(!again.body.includes(access));
    assertScreens();
  });

  test("a wrong code_verifier is refused and leaves the code", async () => {
    const result = await toCallback();
    const refused = await browser.press(result, "Exchange with a wrong code_verifier");
    assert.match(refused.body, /The IdP refused the exchange: <code>invalid_grant<\/code>/);
    assert.match(refused.body, /does not use up the code/);
    assert.deepEqual(buttons(refused), ["Exchange the code", "Exchange with a wrong code_verifier"]);
    assert.equal(attemptCookies().length, 1);
    const tokens = await browser.press(refused, "Exchange the code");
    assert.match(tokens.body, /The IdP accepted the code and issued tokens/);
    assertScreens();
  });

  test("a code is refused after 60 seconds", async () => {
    const result = await toCallback();
    now += 25_000;
    const reloaded = await browser.open(result.url.href);
    assert.match(reloaded.body, /About 35 seconds were left/);
    now += 35_000;
    assertCodeLost(await browser.press(reloaded, "Exchange the code"));
    assertScreens();
  });

  test("a second press of the exchange button explains the used code", async () => {
    const result = await toCallback();
    const before = new Map(browser.jar);
    const first = await browser.press(result, "Exchange the code");
    assert.match(first.body, /The IdP accepted the code and issued tokens/);
    const access = keptAccessToken();
    // The second press is sent before the response to the first one has changed the cookie.
    browser.jar.clear();
    for (const [name, value] of before) browser.jar.set(name, value);
    assertCodeLost(await browser.press(result, "Exchange the code"));
    const info = await context.idp(new Request(`${issuer}/userinfo`, { headers: { authorization: `Bearer ${access}` } }));
    assert.equal(info.status, 401);
    assertScreens();
  });

  test("a failure of UserInfo after an exchange keeps the exchanged state", async () => {
    const failures = [
      () => new Response("leaked-detail", { status: 500 }),
      () => Promise.reject(new Error("leaked-detail")),
    ];
    const working = context.idp;
    for (const failing of failures) {
      context = { ...context, idp: working };
      const result = await toCallback();
      override("/userinfo", failing);
      const tokens = await browser.press(result, "Exchange the code");
      assert.equal(tokens.status, 200);
      assert.match(tokens.body, /The IdP accepted the code and issued tokens/);
      assert.match(tokens.body, /<dt>UserInfo<\/dt><dd>Unavailable<\/dd>/);
      assert.ok(!tokens.body.includes("leaked-detail"));
      assert.match(tokens.headers.get("set-cookie") ?? "", /^__Host-lyren_client_[\w-]{16}=exchanged\./);
      assert.deepEqual(buttons(tokens), ["Send the used code again"]);
      assert.deepEqual(buttons(await browser.open(result.url.href)), ["Send the used code again"]);

      const again = await browser.press(tokens, "Send the used code again");
      assert.match(again.body, /The IdP refused the used code: <code>invalid_grant<\/code>/);
      assert.match(again.body, /The UserInfo result could not be obtained/);
      assert.ok(!again.body.includes("has been revoked or has expired"));
      assert.ok(!again.body.includes("leaked-detail"));
      assert.deepEqual(buttons(again), ["Send the used code again"]);
      browser.jar.clear();
    }
    assertScreens();
  });

  test("an answer of the token endpoint that cannot be accepted ends the attempt", async () => {
    const changed = async (response: Response, change: object): Promise<Response> =>
      Response.json({ ...((await response.json()) as object), ...change });
    const answers = [
      () => new Response("leaked-detail", { status: 200 }),
      () => Response.json({}),
      (response: Response) => changed(response, { id_token: "leaked.detail.here" }),
      (response: Response) => changed(response, { id_token: undefined }),
    ];
    const working = context.idp;
    for (const answer of answers) {
      context = { ...context, idp: working };
      const result = await toCallback();
      override("/token", answer);
      const page = await browser.press(result, "Exchange the code");
      assert.equal(page.status, 502);
      assert.match(page.body, /The code may already have been used\. Start again from the beginning\./);
      assert.ok(!page.body.includes("leaked"), page.body);
      assert.deepEqual(buttons(page), []);
      assert.match(page.headers.get("set-cookie") ?? "", /^__Host-lyren_client_[\w-]{16}=; .*Max-Age=0$/);
      assert.deepEqual(attemptCookies(), []);
    }
    assertScreens();
  });

  test("a denied consent is shown", async () => {
    const result = await toCallback("Deny", "taro");
    assert.match(result.body, /The IdP returned an error: <code>access_denied<\/code>/);
    assertScreens();
  });

  test("an unregistered redirect URI is not redirected to", async () => {
    const refused = await browser.follow(await browser.open("/"), "Send with an unregistered redirect_uri");
    assert.equal(refused.status, 400);
    assert.equal(refused.headers.get("location"), null);
    assert.match(refused.body, /This redirect_uri is not registered for the client/);
    assertScreens();
  });

  test("two attempts of one browser are independent", async () => {
    const start = await browser.open("/");
    const first = await browser.press(start, "Start the demo");
    const second = await browser.press(start, "Start the demo");
    const firstResult = await browser.press(await signInWith(browser, first, "hanako"), "Allow");
    const secondResult = await browser.press(await signInWith(browser, second, "hanako"), "Allow");
    assert.match((await browser.press(firstResult, "Exchange the code")).body, /<dt>UserInfo sub<\/dt><dd><code>hanako<\/code>/);
    assert.match((await browser.press(secondResult, "Exchange the code")).body, /<dt>UserInfo sub<\/dt><dd><code>hanako<\/code>/);
  });

  test("the sign-in of another user ends the session behind a code that was not exchanged", async () => {
    const start = await browser.open("/");
    const first = await browser.press(start, "Start the demo");
    const second = await browser.press(start, "Start the demo");
    const firstResult = await browser.press(await signInWith(browser, first, "hanako"), "Allow");
    const secondResult = await browser.press(await signInWith(browser, second, "taro"), "Allow");
    assert.match((await browser.press(firstResult, "Exchange the code")).body, /The code has expired, has already been used, or was revoked by a sign-out/);
    assert.match((await browser.press(secondResult, "Exchange the code")).body, /<dt>UserInfo sub<\/dt><dd><code>taro<\/code>/);
  });

  test("a callback loaded again does not go back to an earlier state", async () => {
    const result = await toCallback();
    await browser.press(result, "Exchange the code");
    const reloaded = await browser.open(result.url.href);
    assert.match(reloaded.body, /This code has already been exchanged/);
    assert.match(reloaded.body, /Send the used code again/);
    assert.ok(!reloaded.body.includes("Exchange the code"));
    await assert.rejects(async () => browser.press(reloaded, "Exchange the code"));
  });

  test("a callback that does not fit the attempt is refused", async () => {
    const result = await toCallback();
    const changed = (name: string, value: string): string => {
      const url = new URL(result.url);
      url.searchParams.set(name, value);
      return url.href;
    };
    assert.equal((await browser.open(changed("code", "A".repeat(43)))).status, 400);
    assert.equal((await browser.open(changed("iss", "https://other.example"))).status, 400);
    assert.equal((await browser.open(changed("state", "A".repeat(43)))).status, 400);
    assert.equal((await browser.open("/client/callback")).status, 400);
    const stranger = new Browser(send, issuer);
    assert.equal((await stranger.open(result.url.href)).status, 400);
    const error = new URL(changed("error", `"><script>alert(1)</script>`));
    error.searchParams.delete("code");
    const shown = await browser.open(error.href);
    assert.ok(!shown.body.includes("<script>"), shown.body);
    assert.match(shown.body, /&quot;&gt;&lt;script&gt;/);
  });

  test("a POST is taken from the same origin only", async () => {
    const post = (headers: Record<string, string>): Promise<Response> =>
      send(new Request(`${issuer}/client/start`, { method: "POST", headers }));
    const refused: Record<string, string>[] = [
      {},
      { origin: "https://other.example" },
      { origin: "https://other.example", "sec-fetch-site": "same-origin" },
      { origin: "null" },
      { origin: "null", "sec-fetch-site": "cross-site" },
      { origin: "null", "sec-fetch-site": "same-site" },
      { "sec-fetch-site": "same-origin" },
    ];
    for (const headers of refused) {
      for (const path of ["/client/start", "/client/exchange"]) {
        const response = await send(new Request(`${issuer}${path}`, { method: "POST", headers }));
        assert.equal(response.status, 403, `${path} ${JSON.stringify(headers)}`);
        assert.equal(response.headers.get("set-cookie"), null);
      }
    }
    assert.equal((await post({ origin: issuer })).status, 303);
    assert.equal((await post({ origin: "null", "sec-fetch-site": "same-origin" })).status, 303);
  });

  test("the cookie of an attempt", async () => {
    const started = await send(new Request(`${issuer}/client/start`, { method: "POST", headers: { origin: issuer } }));
    assert.match(
      started.headers.get("set-cookie") ?? "",
      /^__Host-lyren_client_[\w-]{16}=started\.en(\.[\w-]{43}){3}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=600$/,
    );
    const location = new URL(started.headers.get("location") ?? "");
    assert.equal(`${location.origin}${location.pathname}`, `${issuer}/authorize`);
    assert.equal(location.searchParams.get("redirect_uri"), `${issuer}/client/callback`);
    assert.equal(location.searchParams.get("code_challenge_method"), "S256");
  });

  test("old attempts are removed before the Cookie header grows past its limit", async () => {
    const start = await browser.open("/");
    for (let i = 0; i < 40; i++) assert.equal((await browser.press(start, "Start the demo")).status, 200);
    const attempts = [...browser.jar.keys()].filter((name) => name.startsWith("__Host-lyren_client_"));
    assert.equal(attempts.length, 8);
    const last = await browser.press(start, "Start the demo");
    const result = await browser.press(await signInWith(browser, last), "Allow");
    assert.match((await browser.press(result, "Exchange the code")).body, /The IdP accepted the code and issued tokens/);
  });

  test("abandoned and unrelated cookies do not stop the newest attempt", async () => {
    fillCookies(browser);
    assert.equal((await browser.open("/")).status, 200);
    const path = relying.authorizePath(relying.authorizationRequest(relying.pkce().challenge));
    assert.equal((await browser.open(path)).status, 200);
    const result = await toCallback();
    assert.match((await browser.press(result, "Exchange the code")).body, /The IdP accepted the code and issued tokens/);
  });

  test("the longest cookie of the client fits the limit", async () => {
    const result = await toCallback();
    await browser.press(result, "Exchange the code");
    const lengths = [...browser.jar]
      .filter(([name]) => name.startsWith(clientCookiePrefix))
      .map(([name, value]) => `${name}=${value}`.length);
    assert.equal(Math.max(...lengths), 269);
    assert.ok(269 < longestCookie);
  });

  test("16 cookies of each prefix at their longest end in no 500", async () => {
    relying.useIssuer(issuer);
    // Characters that grow when the host writes them as JSON.
    const longest = (prefix: string, index: number): string =>
      `${prefix}${String(index).padStart(16, "0")}=`.padEnd(longestCookie, '"\\\u00e9');
    const junk = (prefix: string, count: number): string[] =>
      Array.from({ length: count }, (_, index) => longest(prefix, index));
    const type = "application/x-www-form-urlencoded; x=".padEnd(8192, '"');
    const statuses: number[] = [];
    const ask = async (path: string, init: RequestInit = {}): Promise<Response> => {
      const headers = new Headers(init.headers);
      headers.set("accept-language", languages);
      const response = await send(new Request(`${issuer}${path}`, { ...init, headers }));
      statuses.push(response.status);
      return response;
    };
    const sessions = junk(sessionCookiePrefix, 16);
    const full = [...junk(loginCookiePrefix, 16), ...junk(clientCookiePrefix, 16), ...sessions].join("; ");
    const languages = "ja;q=0.1,".repeat(910).slice(0, 8192);
    await ask("/", { headers: { cookie: full } });
    await ask("/client/callback?state=a&code=b", { headers: { cookie: full } });
    await ask("/userinfo", { headers: { cookie: full, authorization: `Bearer ${'"'.repeat(8185)}` } });
    await ask("/token", {
      method: "POST",
      headers: { cookie: full, "content-type": type, authorization: relying.basic("x".repeat(6000)) },
      body: "+".repeat(16384),
    });

    const nonce = "\u0001".repeat(512);
    for (const unit of ["\u0001", '"', " "]) {
      const { verifier, challenge } = relying.pkce();
      const base = { ...relying.authorizationRequest(challenge), nonce, state: "" };
      const cost = new URLSearchParams({ x: unit }).toString().length - 2;
      const state = unit.repeat(Math.floor((16384 - new URLSearchParams(base).toString().length) / cost));
      const started = await relying.startedBy(
        await ask("/authorize", {
          method: "POST",
          headers: { cookie: full, "content-type": type },
          body: new URLSearchParams({ ...base, state }).toString(),
        }),
        verifier,
      );
      // One session cookie is looked up, and several of one name are not.
      const carried = unit === " " ? sessions.slice(0, 1) : sessions;
      const cookie = [...junk(clientCookiePrefix, 16), ...junk(loginCookiePrefix, 15), ...carried, started.cookie].join("; ");
      const headers = { cookie, "content-type": type };
      const fields = { request: started.request, binding: started.binding };
      const signedIn = await ask("/login", {
        method: "POST",
        headers,
        body: new URLSearchParams({ ...fields, username: "hanako", password: "lyren-hanako" }).toString(),
      });
      assert.equal(signedIn.status, 200);
      const session = relying.sessionCookie(signedIn);
      const others = [...junk(clientCookiePrefix, 16), ...junk(loginCookiePrefix, 15), started.cookie, session];
      const consented = await ask("/consent", {
        method: "POST",
        headers: { ...headers, cookie: others.join("; ") },
        body: new URLSearchParams({ ...fields, decision: "allow" }).toString(),
      });
      assert.equal(consented.status, 303);
      const code = new URL(consented.headers.get("location") ?? "").searchParams.get("code") ?? "";
      const issued = await ask("/token", {
        method: "POST",
        headers: { ...headers, authorization: relying.basic(readClientSecret(sql)) },
        body: new URLSearchParams(relying.tokenRequest(code, verifier)).toString(),
      });
      assert.equal(issued.status, 200);
    }
    assert.ok(statuses.every((status) => status < 500), statuses.join(" "));
  });

  test("a failure of the provider is reported without its content", async () => {
    const result = await toCallback();
    context = { ...context, idp: async () => new Response("secret detail", { status: 500 }) };
    const failed = await browser.press(result, "Exchange the code");
    assert.equal(failed.status, 502);
    assert.ok(!failed.body.includes("secret detail"));
    assertScreens();
  });

  test("errors of the entry are screens too", async () => {
    await browser.open("/client/unknown");
    await browser.open("/client/start");
    await browser.open("/nothing");
    await browser.open("/authorize", { method: "PUT" });
    await browser.open("/token", { method: "POST", body: "a".repeat(16385) });
    await browser.open(`/?${"a".repeat(8192)}`);
    assert.deepEqual(
      browser.seen.map((page) => page.status),
      [404, 405, 404, 405, 413, 414],
    );
    for (const page of browser.seen) assert.match(page.headers.get("content-type") ?? "", /^text\/html/);
    assertScreens();
  });
});

describe("the screen of an exchange", () => {
  const screenWords = {
    en: {
      allow: "Allow",
      signature: "Signature verification",
      succeeded: "Succeeded",
      failed: "Failed",
      subject: "UserInfo sub",
      refused: "<code>invalid_token</code> (status 401)",
      unavailable: "Unavailable",
      token: "Access token",
      expires: "Expires in",
      seconds: "600 seconds",
      scope: "Scope",
      claims: "ID Token claims",
      header: "ID Token header",
      full: "Full ID Token",
    },
    ja: {
      allow: "許可",
      signature: "署名の検証",
      succeeded: "成功",
      failed: "失敗",
      subject: "UserInfo の sub",
      refused: "<code>invalid_token</code> (ステータス 401)",
      unavailable: "取得失敗",
      token: "アクセストークン",
      expires: "有効期間",
      seconds: "600秒",
      scope: "スコープ",
      claims: "ID Token のクレーム",
      header: "ID Token のヘッダー",
      full: "ID Token の全文",
    },
  } as const;

  const fact = (label: string, value: string): string => `<div><dt>${label}</dt><dd>${value}</dd></div>`;

  const exchange = async (language: "en" | "ja", change: () => void = () => {}): Promise<Page> => {
    forgetSession(browser);
    const home = await browser.open(`/?lang=${language}`);
    const signIn = await browser.press(home, messages[language].startDemo);
    const result = await browser.press(
      await signInWith(browser, signIn, "hanako", language),
      screenWords[language].allow,
    );
    change();
    return browser.press(result, messages[language].exchange);
  };

  const facts = (page: Page): string[] =>
    [...(/<dl class="facts">(.*?)<\/dl>/s.exec(page.body)?.[1] ?? "").matchAll(/<div><dt>([^<]*)<\/dt>/g)].map(
      ([, label = ""]) => label,
    );

  for (const language of ["en", "ja"] as const) {
    const words = screenWords[language];

    test(`a success, ${language}`, async () => {
      const page = await exchange(language);
      const access = keptAccessToken();
      const expected = [
        fact(words.signature, words.succeeded),
        fact(words.subject, "<code>hanako</code>"),
        fact(words.token, `<code>${access.slice(0, 8)}...</code>`),
        fact(words.expires, words.seconds),
        fact(words.scope, "<code>openid</code>"),
      ].join("");
      assert.ok(page.body.includes(`<dl class="facts">${expected}</dl>\n<h2>${words.claims}</h2>`), page.body);

      const seconds = Math.floor(now / 1000);
      const at = (value: number): string => {
        const iso = new Date(value * 1000).toISOString();
        return `${value} <time datetime="${iso}">${iso.slice(0, 19).replace("T", " ")} UTC</time>`;
      };
      const claims = [...page.body.matchAll(/<div class="claim"><dt>([^<]*)<\/dt><dd>(.*?)<\/dd><\/div>/g)].map(
        ([, name = "", value = ""]) => [name, value],
      );
      assert.deepEqual(claims.slice(0, 6), [
        ["iss", issuer],
        ["sub", "hanako"],
        ["aud", "demo-client"],
        ["exp", at(seconds + 600)],
        ["iat", at(seconds)],
        ["auth_time", at(seconds)],
      ]);
      assert.equal(claims.length, 8);
      assert.equal(claims[6]?.[0], "nonce");
      assert.equal(claims[7]?.[0], "sid");

      assert.match(
        page.body,
        new RegExp(
          `<div class="folds"><details class="ly-fold"><summary>${words.header}</summary><pre>\\{[^<]*</pre></details><details class="ly-fold"><summary>${words.full}</summary><pre>ey[\\w.-]+</pre></details></div>`,
        ),
      );
    });

    test(`a signature that does not verify, ${language}`, async () => {
      const other = await crypto.subtle.generateKey(
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
        true,
        ["sign", "verify"],
      );
      const { n } = await crypto.subtle.exportKey("jwk", other.publicKey);
      const page = await exchange(language, () =>
        override("/jwks", async (response) => {
          const { keys } = (await response.json()) as { keys: object[] };
          return Response.json({ keys: [{ ...keys[0], n }] });
        }),
      );
      assert.ok(page.body.includes(fact(words.signature, words.failed)), page.body);
      assert.ok(!page.body.includes(words.succeeded), page.body);
    });

    test(`UserInfo refused or not obtained, ${language}`, async () => {
      const working = context.idp;
      const refused = await exchange(language, () =>
        override(
          "/userinfo",
          () => new Response(null, { status: 401, headers: { "WWW-Authenticate": 'Bearer error="invalid_token"' } }),
        ),
      );
      assert.ok(refused.body.includes(fact("UserInfo", words.refused)), refused.body);
      assert.ok(!refused.body.includes(words.subject), refused.body);

      context = { ...context, idp: working };
      const missing = await exchange(language, () =>
        override("/userinfo", () => new Response("leaked-detail", { status: 500 })),
      );
      assert.ok(missing.body.includes(fact("UserInfo", words.unavailable)), missing.body);
      assert.ok(!missing.body.includes("leaked"), missing.body);
    });
  }

  const changedToken = (change: (claims: Record<string, unknown>) => object, answer: object = {}) => (): void =>
    override("/token", async (response) => {
      const body = (await response.json()) as Record<string, unknown>;
      const [header = "", payload = "", signature = ""] = String(body["id_token"]).split(".");
      const claims = JSON.parse(Buffer.from(payload, "base64url").toString()) as Record<string, unknown>;
      const written = Buffer.from(JSON.stringify(change(claims))).toString("base64url");
      return Response.json({ ...body, id_token: `${header}.${written}.${signature}`, ...answer });
    });

  test("a value that the answer does not have is left out", async () => {
    const page = await exchange(
      "en",
      changedToken((claims) => claims, { expires_in: undefined, scope: undefined }),
    );
    assert.deepEqual(facts(page), ["Signature verification", "UserInfo sub", "Access token"]);
  });

  test("names and values of claims are escaped, and other values are JSON", async () => {
    const page = await exchange(
      "en",
      changedToken((claims) => ({
        ...claims,
        note: `"><script>'&`,
        "<b>": { "<i>": [1, null, true] },
        updated_at: 100,
      })),
    );
    assert.ok(!/<script>|<b>|<i>/.test(page.body), page.body);
    assert.ok(page.body.includes("<dt>note</dt><dd>&quot;&gt;&lt;script&gt;&#39;&amp;</dd>"), page.body);
    assert.ok(page.body.includes("<dt>&lt;b&gt;</dt><dd>{&quot;&lt;i&gt;&quot;:[1,null,true]}</dd>"), page.body);
    assert.ok(page.body.includes("<dt>updated_at</dt><dd>100</dd>"), page.body);
  });

  test("a time that no date holds has no date beside it", async () => {
    const page = await exchange(
      "en",
      changedToken((claims) => ({ ...claims, exp: 8.64e12 + 1, auth_time: 8.64e12 })),
    );
    assert.ok(page.body.includes("<dt>exp</dt><dd>8640000000001</dd>"), page.body);
    assert.ok(
      page.body.includes('<dt>auth_time</dt><dd>8640000000000 <time datetime="+275760-09-13T00:00:00.000Z">'),
      page.body,
    );
    assert.equal(page.body.match(/<time /g)?.length, 2);
  });
});

describe("the states of an attempt", () => {
  const started = Attempt.start(
    "en",
    AuthorizationState("state") as AuthorizationState,
    Nonce("nonce") as Nonce,
    CodeVerifier("v".repeat(43)) as CodeVerifier,
  );
  const code = AuthorizationCode("code") as AuthorizationCode;
  const received = Attempt.receive(started, code, Instant(100) as Instant);
  const exchangedAttempt = Attempt.redeem(received, AccessToken("token") as AccessToken);

  test("each state accepts its own operations", () => {
    assert.deepEqual(Attempt.operations(started), []);
    assert.deepEqual(Attempt.operations(received), ["exchange", "wrong_verifier"]);
    assert.deepEqual(Attempt.operations(exchangedAttempt), ["replay"]);
    for (const attempt of [started, received, exchangedAttempt]) {
      for (const operation of ["exchange", "wrong_verifier", "replay", "other", null]) {
        const accepted = Attempt.operations(attempt).some((allowed) => allowed === operation);
        assert.equal(Attempt.command(attempt, operation) !== undefined, accepted, `${attempt.kind} ${operation}`);
      }
    }
  });

  test("only a refusal of the right code_verifier as invalid_grant ends an attempt", () => {
    const after = (operation: "exchange" | "wrong_verifier", error: string): unknown =>
      Attempt.afterRefusal({ operation, attempt: received }, error);
    assert.equal(after("exchange", "invalid_grant"), undefined);
    assert.equal(after("exchange", "invalid_client"), received);
    assert.equal(after("wrong_verifier", "invalid_grant"), received);
  });

  test("a response moves only a started attempt", () => {
    const other = AuthorizationCode("other") as AuthorizationCode;
    assert.equal(Attempt.arrive(started, code, Instant(100) as Instant)?.kind, "code_received");
    assert.equal(Attempt.arrive(received, code, Instant(200) as Instant), received);
    assert.equal(Attempt.arrive(received, other, Instant(200) as Instant), undefined);
    assert.equal(Attempt.arrive(exchangedAttempt, code, Instant(200) as Instant), exchangedAttempt);
    assert.equal(Attempt.arrive(exchangedAttempt, other, Instant(200) as Instant), undefined);
  });

  test("an attempt is restored from its fields, and a changed cookie is refused", () => {
    const text = (attempt: Attempt): string[] => Attempt.fields(attempt).join(".").split(".");
    for (const attempt of [started, received]) assert.deepEqual(Attempt.restore(text(attempt)), attempt);
    assert.deepEqual(Attempt.restore(text(exchangedAttempt)), exchangedAttempt);
    const broken = [
      [],
      ["started"],
      [...text(started), "x"],
      ["other", ...text(received).slice(1)],
      text(received).slice(0, 6),
      [...text(received).slice(0, 6), "soon"],
      ["exchanged", "en", "state", "nonce", "short", "code", "token"],
      ["exchanged", "en", "state", "nonce", "v".repeat(43), "code", ""],
      ["exchanged", "fr", "state", "nonce", "v".repeat(43), "code", "token"],
      // Cookies written before screens had a language.
      ["started", "state", "nonce", "v".repeat(43)],
      ["code_received", "state", "nonce", "v".repeat(43), "code", "100"],
      ["exchanged", "state", "nonce", "v".repeat(43), "code", "token"],
    ];
    for (const fields of broken) assert.equal(Attempt.restore(fields), undefined, fields.join("."));
  });
});
