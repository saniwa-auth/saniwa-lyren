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
import * as client from "./client.ts";

const port = Number(process.env["DEMO_PORT"] ?? 18917);
const origin = `http://127.0.0.1:${port}`;
const issuer = "https://op.example";
const root = fileURLToPath(new URL("..", import.meta.url));
const state = mkdtempSync(join(tmpdir(), "idp-workerd-"));

let server: ChildProcess;
let output = "";
let secret = "";

const send: client.Send = (path, init) => fetch(`${origin}${path}`, { redirect: "manual", ...init });

// The secret leaves the provider by no response, so the test reads the local storage.
const storedSecret = (): string => {
  const files = readdirSync(state, { recursive: true, encoding: "utf8" }).filter((name) => name.endsWith(".sqlite"));
  for (const name of files) {
    const db = new DatabaseSync(join(state, name), { readOnly: true });
    try {
      const row = db.prepare("SELECT value FROM rows WHERE tbl = 'setup' AND key = 'client_secret'").get();
      if (row !== undefined) return String(row["value"]);
    } catch {
      continue;
    } finally {
      db.close();
    }
  }
  throw new Error("the client secret is not in the local storage");
};

before(async () => {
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
  secret = storedSecret();
});

after(async () => {
  if (server?.pid !== undefined && server.exitCode === null) {
    const closed = new Promise((resolve) => server.once("close", resolve));
    process.kill(-server.pid, "SIGTERM");
    await closed;
  }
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

  test("the configured issuer is answered, not the origin of the request", async () => {
    const metadata = await (await send("/.well-known/openid-configuration")).text();
    assert.equal((JSON.parse(metadata) as { issuer: string }).issuer, issuer);
    assert.ok(!metadata.includes("127.0.0.1"), metadata);
  });

  test("two tabs of one browser, each with the longest nonce", async () => {
    const nonce = "\u0001".repeat(512);
    const first = await client.start(send, { nonce });
    const second = await client.start(send, { nonce }, first.cookie);
    assert.equal(second.cookie, first.cookie);
    for (const tab of [first, second]) {
      assert.equal((await client.login(send, tab)).status, 200);
      const target = client.location(await client.consent(send, tab));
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
