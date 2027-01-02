import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { createLocalJWKSet, jwtVerify, type JSONWebKeySet } from "jose";
import { messages } from "../worker/app/messages.ts";
import { Browser, fillCookies, forgetSession, signInWith } from "./browser.ts";
import * as client from "./client.ts";

const port = Number(process.env["DEMO_PORT"] ?? 18917);
const origin = `http://127.0.0.1:${port}`;
const issuer = origin;
client.useIssuer(issuer);
const root = fileURLToPath(new URL("..", import.meta.url));
const state = mkdtempSync(join(tmpdir(), "idp-workerd-"));

let server: ChildProcess;
let output = "";
let secret = "";

const sendFrom = (address: string, path: string, init?: RequestInit): Promise<Response> => {
  const headers = new Headers(init?.headers);
  headers.set("cf-connecting-ip", address);
  return fetch(`${origin}${path}`, { redirect: "manual", ...init, headers });
};

// wrangler dev keeps an address that a test sends, so each request comes from its own.
let addresses = 0;
const send: client.Send = (path, init) => {
  addresses += 1;
  return sendFrom(`10.0.${addresses >> 8}.${addresses & 255}`, path, init);
};

// The secret leaves the provider by no response, so the test reads the local storage.
const storedSetup = (name: string): string => {
  const files = readdirSync(state, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(".sqlite"));
  for (const file of files) {
    const db = new DatabaseSync(join(state, file), { readOnly: true });
    try {
      const row = db.prepare("SELECT value FROM rows WHERE tbl = 'setup' AND key = ?").get(name);
      if (row !== undefined) return String(row["value"]);
    } catch {
      continue;
    } finally {
      db.close();
    }
  }
  throw new Error(`${name} is not in the local storage`);
};

const startServer = async (): Promise<void> => {
  output = "";
  server = spawn(
    join(root, "node_modules/.bin/wrangler"),
    [
      "dev",
      "--local",
      "--config",
      "worker/wrangler.jsonc",
      "--ip",
      "127.0.0.1",
      "--port",
      String(port),
      "--inspector-port",
      String(port + 1),
      "--persist-to",
      state,
      // Without this, the route of the configuration replaces the local origin in requests.
      "--infer-origin-from-routes=false",
      "--var",
      `ISSUER:${issuer}`,
    ],
    {
      cwd: root,
      detached: true,
      env: { ...process.env, WRANGLER_SEND_METRICS: "false", CLOUDFLARE_CF_FETCH_ENABLED: "false" },
    },
  );
  server.stdout?.on("data", (chunk) => (output += chunk));
  server.stderr?.on("data", (chunk) => (output += chunk));
  for (let attempt = 0; ; attempt++) {
    // Only a server that this test started may answer.
    if (server.exitCode !== null || attempt > 150) throw new Error(`wrangler dev did not start\n${output}`);
    if (output.includes(`Ready on ${origin}`)) break;
    await sleep(200);
  }
  assert.equal((await send("/jwks")).status, 200);
};

const stopServer = async (): Promise<void> => {
  if (server?.pid === undefined || server.exitCode !== null) return;
  const closed = new Promise((resolve) => server.once("close", resolve));
  process.kill(-server.pid, "SIGTERM");
  await closed;
};

before(async () => {
  await startServer();
  secret = storedSetup("client_secret");
});

after(async () => {
  await stopServer();
  rmSync(state, { recursive: true, force: true });
});

describe("workerd", () => {
  test("the flow, a replay and its revocation", async () => {
    const started = await client.start(send);
    assert.equal(started.page.status, 200);
    assert.equal((await client.login(send, started)).status, 200);
    const target = client.location(await client.consent(send, started));
    assert.equal(target.searchParams.get("iss"), issuer);
    const form = client.tokenRequest(target.searchParams.get("code") ?? "", started.verifier);
    const issued = await client.exchange(send, secret, form);
    assert.equal(issued.status, 200);
    const token = (await issued.json()) as Record<string, string>;

    const keys = createLocalJWKSet((await (await send("/jwks")).json()) as JSONWebKeySet);
    const { payload } = await jwtVerify(token["id_token"] ?? "", keys, { issuer, audience: client.clientId });
    assert.equal(payload.sub, "hanako");
    assert.equal(payload["nonce"], "nonce-1");

    assert.equal((await client.userinfo(send, token["access_token"] ?? "")).status, 200);
    assert.equal((await client.exchange(send, secret, form)).status, 400);
    assert.equal((await client.userinfo(send, token["access_token"] ?? "")).status, 401);
  });

  test("the issuer of the command line is used, not that of the configuration file", async () => {
    const metadata = await (await send("/.well-known/openid-configuration")).text();
    assert.equal((JSON.parse(metadata) as { issuer: string }).issuer, issuer);
    assert.ok(!metadata.includes("kosui.me"), metadata);
  });

  const newBrowser = (): Browser =>
    new Browser((request) => {
      addresses += 1;
      const headers = new Headers(request.headers);
      headers.set("cf-connecting-ip", `10.1.${addresses >> 8}.${addresses & 255}`);
      return fetch(new Request(request, { headers }));
    }, origin);

  test("abandoned and unrelated cookies do not stop the newest attempt", async () => {
    const browser = newBrowser();
    fillCookies(browser);
    const home = await browser.open("/");
    assert.equal(home.status, 200);
    const signIn = await browser.press(home, "Start the demo");
    assert.equal(signIn.status, 200, signIn.body);
    const result = await browser.press(await signInWith(browser, signIn), "Allow");
    const tokens = await browser.press(result, "Exchange the code");
    assert.match(tokens.body, /The IdP accepted the code and issued tokens/, tokens.body);
  });

  test("the demo from the start page, through its forms", async () => {
    const browser = newBrowser();
    const signedIn = async (decision: string) => {
      forgetSession(browser);
      const signIn = await browser.press(await browser.open("/"), "Start the demo");
      return browser.press(await signInWith(browser, signIn), decision);
    };

    const result = await signedIn("Allow");
    assert.equal(result.url.pathname, "/client/callback", result.body);
    const tokens = await browser.press(result, "Exchange the code");
    assert.match(tokens.body, /<dt>Signature verification<\/dt><dd>Succeeded<\/dd>/, tokens.body);
    assert.match(tokens.body, /<dt>UserInfo sub<\/dt><dd><code>hanako<\/code>/);
    const again = await browser.press(tokens, "Send the used code again");
    assert.match(again.body, /The IdP refused the used code: <code>invalid_grant<\/code>/);
    assert.match(again.body, /The IdP refused the access token: <code>invalid_token<\/code> \(status 401\)/);

    const wrong = await browser.press(await signedIn("Allow"), "Exchange with a wrong code_verifier");
    assert.match(wrong.body, /The IdP refused the exchange: <code>invalid_grant<\/code>/);
    assert.match((await browser.press(wrong, "Exchange the code")).body, /The IdP accepted the code and issued tokens/);

    assert.match((await signedIn("Deny")).body, /<code>access_denied<\/code>/);

    const unregistered = await browser.follow(await browser.open("/"), "Send with an unregistered redirect_uri");
    assert.equal(unregistered.status, 400);
    assert.match(unregistered.body, /This redirect_uri is not registered for the client/);
    await browser.open("/nothing");

    const key = JSON.parse(storedSetup("signing_key")) as Record<string, string>;
    const hidden = [secret, ...["d", "p", "q", "dp", "dq", "qi"].map((member) => key[member] ?? "")];
    assert.ok(hidden.every((value) => value.length > 20));
    for (const page of browser.seen) {
      const everything = `${page.body}\n${[...page.headers].join("\n")}`;
      for (const value of hidden) assert.ok(!everything.includes(value), page.url.pathname);
      if (!(page.headers.get("content-type") ?? "").startsWith("text/html")) continue;
      assert.ok(page.body.includes(`<p class="notice">${messages.en.notice}</p>`), page.body);
    }
    assert.ok(browser.seen.length > 20);
  });

  test("the demo in Japanese, with its images served as files", async () => {
    const browser = newBrowser();
    const signIn = await browser.press(await browser.open("/?lang=ja"), messages.ja.startDemo);
    const result = await browser.press(await signInWith(browser, signIn, "taro", "ja"), "許可");
    const tokens = await browser.press(result, messages.ja.exchange);
    assert.match(tokens.body, /<html lang="ja">/, tokens.body);
    assert.match(tokens.body, /<dt>UserInfo の sub<\/dt><dd><code>taro<\/code>/);
    for (const name of ["/wordmark.svg", "/logo.svg"]) {
      const image = await send(name);
      assert.equal(image.status, 200, name);
      assert.match(image.headers.get("content-type") ?? "", /^image\/svg\+xml/);
      assert.equal(image.headers.get("x-robots-tag"), "noindex, nofollow");
    }
  });

  test("the style sheets and the license are static files that no limit counts", async () => {
    const passed = Date.now() % 60_000;
    if (passed > 40_000) await sleep(60_000 - passed);
    const address = "192.0.2.77";
    for (let i = 0; i < 61; i++) await sendFrom(address, "/jwks");
    assert.equal((await sendFrom(address, "/")).status, 429);
    for (const [name, type] of [
      ["/style.css", /^text\/css/],
      ["/ui.css", /^text\/css/],
      ["/licenses/lyren.txt", /^text\/plain/],
    ] as const) {
      const file = await sendFrom(address, name);
      assert.equal(file.status, 200, name);
      assert.match(file.headers.get("content-type") ?? "", type, name);
      assert.equal(file.headers.get("x-robots-tag"), "noindex, nofollow", name);
      assert.equal(file.headers.get("x-content-type-options"), "nosniff", name);
    }
  });

  test("two tabs of one browser, each with the longest nonce", async () => {
    const nonce = "\u0001".repeat(512);
    const first = await client.start(send, { nonce });
    const second = await client.start(send, { nonce });
    const cookies = `${first.cookie}; ${second.cookie}`;
    for (const tab of [first, second]) {
      assert.equal((await client.login(send, tab, "hanako", cookies)).status, 200);
      const target = client.location(await client.consent(send, tab, "allow", `${cookies}; ${tab.session}`));
      const form = client.tokenRequest(target.searchParams.get("code") ?? "", tab.verifier);
      assert.equal((await client.exchange(send, secret, form)).status, 200);
    }
  });

  test("authorize and user info by POST", async () => {
    const parameters = client.authorizationRequest(client.pkce().challenge);
    assert.equal((await client.post(send, "/authorize", parameters)).status, 200);
    const { code, verifier } = await client.obtainCode(send);
    const issued = await client.exchange(send, secret, client.tokenRequest(code, verifier));
    const token = (await issued.json()) as Record<string, string>;
    const authorization = `Bearer ${token["access_token"] ?? ""}`;
    assert.equal((await send("/userinfo", { method: "POST", headers: { authorization } })).status, 200);
    const other = await send("/userinfo", { method: "PUT" });
    assert.equal(other.status, 405);
    assert.equal(other.headers.get("allow"), "GET, POST");
  });

  test("of two exchanges at the same time only one succeeds", async () => {
    for (let round = 0; round < 10; round++) {
      const { code, verifier } = await client.obtainCode(send);
      const form = client.tokenRequest(code, verifier);
      const both = await Promise.all([client.exchange(send, secret, form), client.exchange(send, secret, form)]);
      assert.deepEqual(both.map((response) => response.status).sort(), [200, 400]);
    }
  });

  test("a session, prompt=none and a hint that workerd verifies", async () => {
    const started = await client.start(send);
    const signedIn = await client.login(send, started);
    const session = client.sessionCookie(signedIn);
    const cookies = `${started.cookie}; ${session}`;
    const target = client.location(await client.consent(send, started, "allow", cookies));
    const form = client.tokenRequest(target.searchParams.get("code") ?? "", started.verifier);
    const token = (await (await client.exchange(send, secret, form)).json()) as Record<string, string>;
    const hint = token["id_token"] ?? "";

    const silent = async (id_token_hint: string, cookie = session): Promise<string | null> => {
      const parameters = { ...client.authorizationRequest(client.pkce().challenge), prompt: "none", id_token_hint };
      const response = await send(client.authorizePath(parameters), { redirect: "manual", headers: { cookie } });
      const redirected = client.location(response).searchParams;
      return redirected.get("error") ?? (redirected.has("code") ? "code" : null);
    };
    assert.equal(await silent(hint), "code");
    assert.equal(await silent(`${hint.slice(0, -40)}${"A".repeat(40)}`), "invalid_request");
    assert.equal(await silent(hint, "__Host-lyren_session=forged"), "login_required");
  });

  test("a wrong password, and then the right one", async () => {
    const started = await client.start(send);
    const wrong = await client.login(send, started, "hanako", started.cookie, "lyren-taro");
    assert.equal(wrong.status, 200);
    assert.match(await wrong.text(), /The user name or the password is not correct\./);
    assert.equal((await client.login(send, started)).status, 200);
  });

  test("a session is still there after the Durable Object has started again", async () => {
    const started = await client.start(send);
    const session = client.sessionCookie(await client.login(send, started));
    await client.consent(send, started);
    await stopServer();
    await startServer();
    const path = client.authorizePath(client.authorizationRequest(client.pkce().challenge));
    const response = await send(path, { redirect: "manual", headers: { cookie: session } });
    assert.ok(client.location(response).searchParams.has("code"));
    assert.match(response.headers.get("set-cookie") ?? "", /^__Host-lyren_session=[\w-]{43}\.[\w-]{43}; .*Max-Age=86400$/);
  });

  test("a sign-out ends the tokens of the session in the Durable Object", async () => {
    const started = await client.start(send);
    const session = client.sessionCookie(await client.login(send, started));
    const target = client.location(await client.consent(send, started, "allow", `${started.cookie}; ${session}`));
    const form = client.tokenRequest(target.searchParams.get("code") ?? "", started.verifier);
    const token = (await (await client.exchange(send, secret, form)).json()) as Record<string, string>;
    const access = token["access_token"] ?? "";
    assert.equal((await client.userinfo(send, access)).status, 200);

    const parameters = new URLSearchParams({
      id_token_hint: token["id_token"] ?? "",
      post_logout_redirect_uri: `${issuer}/client/signed-out`,
      state: "out-1",
    });
    const asked = await send(`/logout?${parameters}`, { redirect: "manual", headers: { cookie: session } });
    const html = await asked.text();
    const field = (name: string): string => new RegExp(`name="${name}" value="([\\w-]+)"`).exec(html)?.[1] ?? "";
    const cookie = `${(asked.headers.get("set-cookie") ?? "").split(";")[0]}; ${session}`;
    const answer = { request: field("request"), binding: field("binding"), shown: field("shown"), decision: "signout" };
    const done = await client.post(send, "/logout/confirm", answer, { cookie });
    assert.equal(done.status, 303);
    assert.equal(done.headers.get("location"), `${issuer}/client/signed-out?state=out-1`);
    assert.equal((await client.userinfo(send, access)).status, 401);
  });

  test("the session of the client, and a sign-out from it through its Durable Object", async () => {
    const browser = newBrowser();
    const signIn = await browser.press(await browser.open("/"), "Start the demo");
    await browser.press(await browser.press(await signInWith(browser, signIn), "Allow"), "Exchange the code");
    await stopServer();
    await startServer();
    const home = await browser.open("/?lang=en");
    assert.match(home.body, /<p>You are signed in as hanako\.<\/p>/, home.body);

    const asked = await browser.press(home, "Sign out");
    assert.equal(asked.url.pathname, "/logout", asked.body);
    const done = await browser.press(asked, "Sign out");
    assert.equal(done.url.pathname, "/client/signed-out", done.body);
    assert.match(done.body, /<h1>Signed out<\/h1><p>You are signed out of the client and the IdP\.<\/p>/);
    const after = await browser.follow(done, "Back to the start");
    assert.ok(!after.body.includes("You are signed in as"), after.body);
    assert.equal((await browser.press(after, "Start the demo")).url.pathname, "/authorize");
  });

  test("refusals", async () => {
    const mine = await client.start(send);
    const other = await client.start(send);
    assert.equal((await client.login(send, mine, "hanako", other.cookie)).status, 400);
    const elsewhere = await send(
      client.authorizePath({
        ...client.authorizationRequest(client.pkce().challenge),
        redirect_uri: "https://evil.example/callback",
      }),
    );
    assert.equal(elsewhere.status, 400);
    assert.equal(elsewhere.headers.get("location"), null);
    const { code, verifier } = await client.obtainCode(send);
    assert.equal((await client.exchange(send, "wrong", client.tokenRequest(code, verifier))).status, 401);
    assert.equal((await client.post(send, "/token", "a".repeat(16385))).status, 413);
    assert.equal((await send(`/authorize?${"a".repeat(8192)}`)).status, 414);
    assert.equal((await send("/authorize?state=%ff")).status, 400);
    const start = (from: string): Promise<Response> =>
      send("/client/start", { method: "POST", headers: { origin: from } });
    assert.equal((await start(origin)).status, 303);
    assert.equal((await start("https://other.example")).status, 403);
  });

  test("the 61st request of a minute from one address is refused", async () => {
    // The local limiter counts in minutes of the clock, so the requests must fall in one.
    const passed = Date.now() % 60_000;
    if (passed > 40_000) await sleep(60_000 - passed);
    const statuses: number[] = [];
    for (let i = 0; i < 60; i++) statuses.push((await sendFrom("2001:db8:1:2::1", "/jwks")).status);
    assert.deepEqual(new Set(statuses), new Set([200]));
    const refused = await sendFrom("2001:db8:1:2:ffff::2", "/jwks");
    assert.equal(refused.status, 429);
    assert.equal(refused.headers.get("retry-after"), "60");
    assert.equal((await sendFrom("2001:db8:1:3::1", "/jwks")).status, 200);
  });

  test("long values and the time of a token request", async () => {
    const many = " ".repeat(4000);
    const started = await client.start(send, { state: many });
    await client.login(send, started);
    assert.equal(client.location(await client.consent(send, started)).searchParams.get("state"), many);

    const times: number[] = [];
    for (let round = 0; round < 50; round++) {
      const { code, verifier } = await client.obtainCode(send);
      const from = performance.now();
      const response = await client.exchange(send, secret, client.tokenRequest(code, verifier));
      await response.arrayBuffer();
      times.push(performance.now() - from);
      assert.equal(response.status, 200);
    }
    times.sort((a, b) => a - b);
    console.log(`token request: median ${times[25]?.toFixed(1)} ms, highest ${times.at(-1)?.toFixed(1)} ms`);
  });
});
