import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { handleClient, type Context } from "../worker/src/client/app.ts";
import { Attempt } from "../worker/src/client/domain/attempt.ts";
import {
  AccessToken,
  AuthorizationCode,
  AuthorizationState,
  CodeVerifier,
  Instant,
  Nonce,
} from "../worker/src/client/domain/brand.ts";
import { clientCookiePrefix, loginCookiePrefix, longestCookie } from "../worker/src/cookies.ts";
import { loadSetup, readClientSecret, type Setup } from "../worker/src/crypto.ts";
import { enter } from "../worker/src/entry.ts";
import { notice } from "../worker/src/html.ts";
import { handle, type Host } from "../worker/src/provider.ts";
import { createSchema, maximumRows, type Sql } from "../worker/src/store.ts";
import { Browser, fillCookies, type Page } from "./browser.ts";
import * as relying from "./client.ts";
import { core, database } from "./harness.ts";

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
  host = { core, sql, setup, issuer, now: () => now, maximumRows };
  const provider = (request: Request): Promise<Response> => handle(request, host);
  context = { issuer, secret: async () => readClientSecret(sql), idp: provider, now: () => now };
  send = (request) =>
    enter(request, {
      limiter: { limit: async () => ({ success: true }) },
      client: (forwarded) => handleClient(forwarded, context),
      provider,
    });
  browser = new Browser(send, issuer);
});

const toCallback = async (decision = "Allow", user = "Hanako"): Promise<Page> => {
  const signIn = await browser.press(await browser.open("/"), "Start the demo");
  assert.equal(signIn.status, 200);
  const consent = await browser.press(signIn, user);
  return browser.press(consent, decision);
};

const buttons = (page: Page): string[] =>
  [...page.body.matchAll(/<button type="submit"[^>]*>([^<]*)<\/button>/g)].map(([, label = ""]) => label);

const attemptCookies = (): string[] => [...browser.jar.keys()].filter((name) => name.startsWith(clientCookiePrefix));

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
  assert.match(page.body, /The provider refused the exchange: <code>invalid_grant<\/code> \(status 400\)/);
  assert.match(page.body, /The code has expired, or it has already been used\./);
  assert.match(page.body, /Pressing the button twice also uses the code/);
  assert.match(page.body, /the provider revokes the access token/);
  assert.ok(!page.body.includes("seconds"), page.body);
  assert.deepEqual(buttons(page), []);
  assert.match(page.body, /<a href="\/">Back to the start<\/a>/);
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
    assert.ok(page.body.includes(`<body><p class="notice">${notice}</p>`), page.body);
    assert.ok(page.body.includes('<link rel="stylesheet" href="/style.css">'), page.body);
    assert.equal(page.headers.get("cache-control"), "no-store");
    assert.equal(page.headers.get("x-robots-tag"), "noindex, nofollow");
    assert.equal(page.headers.get("referrer-policy"), "no-referrer");
    assert.equal(
      page.headers.get("content-security-policy"),
      "default-src 'none'; style-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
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
    assert.match(tokens.body, /Verified with a key of the provider&#39;s JWKS|Verified with a key of the provider's JWKS/);
    assert.match(tokens.body, /&quot;alg&quot;: &quot;RS256&quot;/);
    assert.match(tokens.body, /&quot;sub&quot;: &quot;hanako&quot;/);
    assert.match(tokens.body, /UserInfo accepted the access token. sub: <code>hanako<\/code>/);
    const access = [...browser.jar.values()].join(" ").split(".").at(-1) ?? "";
    assert.equal(access.length, 43);
    assert.ok(tokens.body.includes(`<dd>${access.slice(0, 8)}...</dd>`));
    assert.ok(!tokens.body.includes(access));

    const again = await browser.press(tokens, "Send the used code again");
    assert.match(again.body, /The provider refused the used code: <code>invalid_grant<\/code> \(status 400\)/);
    assert.match(again.body, /UserInfo refused the access token: <code>invalid_token<\/code> \(status 401\)/);
    assert.match(again.body, /is revoked or has expired/);
    assert.ok(!again.body.includes(access));
    assertScreens();
  });

  test("a wrong code_verifier is refused and leaves the code", async () => {
    const result = await toCallback();
    const refused = await browser.press(result, "Exchange with a wrong code_verifier");
    assert.match(refused.body, /The provider refused the exchange: <code>invalid_grant<\/code>/);
    assert.match(refused.body, /does not use up the code/);
    assert.deepEqual(buttons(refused), ["Exchange the code", "Exchange with a wrong code_verifier"]);
    assert.equal(attemptCookies().length, 1);
    const tokens = await browser.press(refused, "Exchange the code");
    assert.match(tokens.body, /The provider exchanged the code/);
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
    assert.match(first.body, /The provider exchanged the code/);
    const access = [...browser.jar.values()].join(" ").split(".").at(-1) ?? "";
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
      assert.match(tokens.body, /The provider exchanged the code/);
      assert.match(tokens.body, /The client could not get a result from UserInfo/);
      assert.ok(!tokens.body.includes("leaked-detail"));
      assert.match(tokens.headers.get("set-cookie") ?? "", /^__Host-lyren_client_[\w-]{16}=exchanged\./);
      assert.deepEqual(buttons(tokens), ["Send the used code again"]);
      assert.deepEqual(buttons(await browser.open(result.url.href)), ["Send the used code again"]);

      const again = await browser.press(tokens, "Send the used code again");
      assert.match(again.body, /The provider refused the used code: <code>invalid_grant<\/code>/);
      assert.match(again.body, /The client could not get a result from UserInfo/);
      assert.ok(!again.body.includes("is revoked or has expired"));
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
      assert.match(page.body, /The code may already be used\. Start again from the beginning\./);
      assert.ok(!page.body.includes("leaked"), page.body);
      assert.deepEqual(buttons(page), []);
      assert.match(page.headers.get("set-cookie") ?? "", /^__Host-lyren_client_[\w-]{16}=; .*Max-Age=0$/);
      assert.deepEqual(attemptCookies(), []);
    }
    assertScreens();
  });

  test("a denied consent is shown", async () => {
    const result = await toCallback("Deny", "Taro");
    assert.match(result.body, /The provider returned an error: <code>access_denied<\/code>/);
    assertScreens();
  });

  test("an unregistered redirect URI is not redirected to", async () => {
    const refused = await browser.follow(await browser.open("/"), "Send a request with an unregistered redirect URI");
    assert.equal(refused.status, 400);
    assert.equal(refused.headers.get("location"), null);
    assert.match(refused.body, /The redirect URI is not registered/);
    assertScreens();
  });

  test("two attempts of one browser are independent", async () => {
    const start = await browser.open("/");
    const first = await browser.press(start, "Start the demo");
    const second = await browser.press(start, "Start the demo");
    const firstResult = await browser.press(await browser.press(first, "Hanako"), "Allow");
    const secondResult = await browser.press(await browser.press(second, "Taro"), "Allow");
    assert.match((await browser.press(firstResult, "Exchange the code")).body, /sub: <code>hanako<\/code>/);
    assert.match((await browser.press(secondResult, "Exchange the code")).body, /sub: <code>taro<\/code>/);
  });

  test("a callback loaded again does not go back to an earlier state", async () => {
    const result = await toCallback();
    await browser.press(result, "Exchange the code");
    const reloaded = await browser.open(result.url.href);
    assert.match(reloaded.body, /already exchanged this code/);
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
      /^__Host-lyren_client_[\w-]{16}=started(\.[\w-]{43}){3}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=600$/,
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
    const result = await browser.press(await browser.press(last, "Hanako"), "Allow");
    assert.match((await browser.press(result, "Exchange the code")).body, /The provider exchanged the code/);
  });

  test("abandoned and unrelated cookies do not stop the newest attempt", async () => {
    fillCookies(browser);
    assert.equal((await browser.open("/")).status, 200);
    const path = relying.authorizePath(relying.authorizationRequest(relying.pkce().challenge));
    assert.equal((await browser.open(path)).status, 200);
    const result = await toCallback();
    assert.match((await browser.press(result, "Exchange the code")).body, /The provider exchanged the code/);
  });

  test("the longest cookie of the client fits the limit", async () => {
    const result = await toCallback();
    await browser.press(result, "Exchange the code");
    const lengths = [...browser.jar]
      .filter(([name]) => name.startsWith(clientCookiePrefix))
      .map(([name, value]) => `${name}=${value}`.length);
    assert.equal(Math.max(...lengths), 266);
    assert.ok(266 < longestCookie);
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
      const response = await send(new Request(`${issuer}${path}`, init));
      statuses.push(response.status);
      return response;
    };
    const full = [...junk(loginCookiePrefix, 16), ...junk(clientCookiePrefix, 16)].join("; ");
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
      const cookie = [...junk(clientCookiePrefix, 16), ...junk(loginCookiePrefix, 15), started.cookie].join("; ");
      const headers = { cookie, "content-type": type };
      const fields = { request: started.request, binding: started.binding };
      const signedIn = await ask("/login", {
        method: "POST",
        headers,
        body: new URLSearchParams({ ...fields, user: "hanako" }).toString(),
      });
      assert.equal(signedIn.status, 200);
      const consented = await ask("/consent", {
        method: "POST",
        headers,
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

describe("the states of an attempt", () => {
  const started = Attempt.start(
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
      text(received).slice(0, 5),
      [...text(received).slice(0, 5), "soon"],
      ["exchanged", "state", "nonce", "short", "code", "token"],
      ["exchanged", "state", "nonce", "v".repeat(43), "code", ""],
    ];
    for (const fields of broken) assert.equal(Attempt.restore(fields), undefined, fields.join("."));
  });
});
