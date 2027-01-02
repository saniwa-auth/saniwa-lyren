import assert from "node:assert/strict";
import { beforeEach, describe, test, type TestContext } from "node:test";
import { codeOf, timeOf } from "../worker/app/provider/domain/brand.ts";
import { Code } from "../worker/app/provider/domain/code.ts";
import { issueCode, IssueRequest } from "../worker/app/provider/domain/issuance.ts";
import type { Core } from "../worker/app/provider/core.ts";
import { handle, type Host } from "../worker/app/provider/provider.ts";
import { sha256 } from "../worker/plugins/crypto.ts";
import { loadSetup, readClientSecret, type Setup } from "../worker/plugins/keys.ts";
import { createSchema, maximumRows, type Sql } from "../worker/plugins/store.ts";
import * as client from "./client.ts";
import { core, database, hashing } from "./harness.ts";

const issuer = "https://op.example";

describe("the issue of a code in the domain", () => {
  const asked = {
    client: client.clientId,
    redirect_uri: `${issuer}/client/callback`,
    challenge: "c".repeat(43),
    subject: "hanako",
    nonce: "nonce-1",
    scope: "openid",
    auth_time: 1000,
    session: "s".repeat(43),
  };
  const issue = (challenge: string | null, row: unknown) => {
    const key = codeOf("key");
    const now = timeOf(2000);
    assert.ok(key !== undefined && now !== undefined);
    const held = Code.restore(key, { ...asked, challenge, expires_at: 2060 });
    assert.ok(held.kind === "ok" && held.value !== null);
    const binding = Code.binding(held.value);
    assert.ok(binding.kind === "bound_to");
    const request = IssueRequest.of(binding.value, held.value);
    assert.ok(request.kind === "ok");
    return issueCode(request.value, key, now, row);
  };

  test("a new code is unused and lives 60 seconds", () => {
    const issued = issue(asked.challenge, null);
    assert.ok(issued.kind === "ok");
    assert.equal(issued.value.held.kind, "unused");
    assert.deepEqual(Code.row(issued.value), { ...asked, expires_at: 2060, version: "oauth_2_1", kind: "confidential" });
  });

  test("a key that has a row is refused", () => {
    const first = issue(asked.challenge, null);
    assert.ok(first.kind === "ok");
    assert.deepEqual(issue(asked.challenge, Code.row(first.value)), { kind: "err", error: "host_reused_number" });
  });

  test("a request without a challenge is refused", () => {
    assert.deepEqual(issue(null, null), { kind: "err", error: "invalid_request" });
  });
});

describe("the issue of a code by the provider", () => {
  let sql: Sql;
  let setup: Setup;
  let host: Host;
  let secret: string;
  let now: number;
  let send: client.Send;

  beforeEach(async () => {
    client.useIssuer(issuer);
    sql = database();
    createSchema(sql);
    setup = await loadSetup(sql);
    secret = readClientSecret(sql);
    now = Date.now();
    host = { core, sql, setup, issuer, now: () => now, maximumRows, ...hashing };
    send = (path, init) => handle(new Request(`${issuer}${path}`, init), host);
  });

  const second = (): number => Math.floor(now / 1000);

  const everyRow = (): unknown[] => sql.all("SELECT tbl, key, value, expires_at FROM rows ORDER BY tbl, key");

  const sessionRows = (): unknown[] => sql.all("SELECT key, value FROM rows WHERE tbl = 'session' ORDER BY rowid");

  const signedIn = async (): Promise<client.Started> => {
    const started = await client.start(send);
    assert.equal((await client.login(send, started)).status, 200);
    return started;
  };

  const authorize = async (cookie: string, extra: Record<string, string> = {}) => {
    const { verifier, challenge } = client.pkce();
    const parameters = { ...client.authorizationRequest(challenge), ...extra };
    const response = await send(client.authorizePath(parameters), { redirect: "manual", headers: { cookie } });
    return { response, verifier };
  };

  const assertIssued = async (response: Response, verifier: string, nonce: string | null): Promise<void> => {
    const code = client.location(response).searchParams.get("code") ?? "";
    const [row] = sql.all("SELECT value, expires_at FROM rows WHERE tbl = 'code' AND key = ?", await sha256(code));
    const [session] = sessionRows() as { key: string }[];
    assert.deepEqual(JSON.parse(String(row?.["value"])), {
      client: client.clientId,
      redirect_uri: client.redirectUri,
      challenge: await sha256(verifier),
      subject: "hanako",
      nonce,
      scope: "openid",
      auth_time: second(),
      expires_at: second() + 60,
      session: session?.key,
      version: "oauth_2_1",
      kind: "confidential",
    });
    assert.equal(row?.["expires_at"], second() + 60);
    assert.equal((await client.exchange(send, secret, client.tokenRequest(code, verifier))).status, 200);
  };

  test("after consent", async () => {
    const started = await signedIn();
    const response = await client.consent(send, started);
    assert.equal(response.status, 303);
    await assertIssued(response, started.verifier, "nonce-1");
  });

  test("straight from the authorization request", async () => {
    const consented = await client.consent(send, await signedIn());
    const { response, verifier } = await authorize(client.sessionCookie(consented), { nonce: "" });
    assert.equal(response.status, 303);
    await assertIssued(response, verifier, null);
  });

  test("a full code table keeps the nonce, the login and the session unrecorded", async () => {
    const started = await signedIn();
    const before = everyRow();
    host = { ...host, maximumRows: { ...maximumRows, code: 0 } };
    assert.equal((await client.consent(send, started)).status, 503);
    assert.deepEqual(everyRow(), before);
    host = { ...host, maximumRows };
    await assertIssued(await client.consent(send, started), started.verifier, "nonce-1");
  });

  const sameRandomness = (t: TestContext) =>
    t.mock.method(crypto, "getRandomValues", ((bytes: Uint8Array) => bytes.fill(7)) as typeof crypto.getRandomValues);

  test("a taken key after consent gets 500 and changes no row", async (t) => {
    const first = await signedIn();
    const randomness = sameRandomness(t);
    assert.equal((await client.consent(send, first)).status, 303);
    randomness.mock.restore();
    const other = await signedIn();
    const before = everyRow();

    const colliding = sameRandomness(t);
    assert.equal((await client.consent(send, other)).status, 500);
    colliding.mock.restore();
    assert.deepEqual(everyRow(), before);

    assert.equal((await client.consent(send, other)).status, 303);
    assert.notDeepEqual(everyRow(), before);
  });

  test("a taken login key at the authorization request gets 500 and changes no row", async (t) => {
    const cookie = client.sessionCookie(await client.consent(send, await signedIn()));
    const requests: readonly (readonly [string, Record<string, string>])[] = [["", {}], [cookie, { prompt: "consent" }]];
    for (const [jar, extra] of requests) {
      const colliding = sameRandomness(t);
      assert.equal((await authorize(jar, extra)).response.status, 200);
      const before = everyRow();
      now += 10_000;
      assert.equal((await authorize(jar, extra)).response.status, 500);
      assert.deepEqual(everyRow(), before);
      colliding.mock.restore();
      sql.all("DELETE FROM rows WHERE tbl = 'login'");
    }
  });

  test("an unreadable row at a new key gets 500 and changes no row", async (t) => {
    sameRandomness(t);
    const key = await sha256(Buffer.alloc(32, 7).toString("base64url"));
    for (const table of ["login", "code"]) {
      sql.all("INSERT INTO rows (tbl, key, value, expires_at) VALUES (?, ?, '{}', ?)", table, key, second() + 600);
      const before = everyRow();
      assert.equal((await authorize("")).response.status, 500);
      assert.deepEqual(everyRow(), before);
      sql.all("DELETE FROM rows WHERE tbl = ?", table);
    }
    assert.equal((await authorize("")).response.status, 200);
  });

  const uncomposed: Core = (name, input) =>
    name === "decide" && "ruled" in (input as object)
      ? { writes: [], result: { status: 500, headers: [], body: "" } }
      : core(name, input);

  const loginsAndSessions = (): unknown[] =>
    sql.all("SELECT tbl, key, value, expires_at FROM rows WHERE tbl IN ('login', 'session') ORDER BY tbl, key");

  const attempts = (): unknown[] =>
    sql
      .all("SELECT value FROM rows WHERE tbl = 'throttle' ORDER BY rowid")
      .map((row) => (JSON.parse(String(row["value"])) as { attempts: unknown }).attempts);

  test("a sign-in whose answer cannot be composed gets 500 and keeps only the counted attempt", async () => {
    const started = await client.start(send);
    for (const counted of [[1, 1], [3, 1]]) {
      const before = loginsAndSessions();
      host = { ...host, core: uncomposed };
      assert.equal((await client.login(send, started)).status, 500);
      assert.deepEqual(loginsAndSessions(), before);
      assert.deepEqual(attempts(), counted);
      host = { ...host, core };
      assert.equal((await client.login(send, started)).status, 200);
      assert.notDeepEqual(loginsAndSessions(), before);
    }
  });

  test("a sign-in that finds its session keys taken gets 500 and writes no login or session", async (t) => {
    sameRandomness(t);
    assert.equal((await client.login(send, await client.start(send))).status, 200);
    sql.all("DELETE FROM rows WHERE tbl = 'login'");
    const started = await client.start(send);
    const before = loginsAndSessions();
    assert.equal((await client.login(send, started)).status, 500);
    assert.deepEqual(loginsAndSessions(), before);
  });

  test("a ruled request whose answer cannot be composed gets 500 and writes no row", async () => {
    const cookie = client.sessionCookie(await client.consent(send, await signedIn()));
    const pending: client.Started[] = [];
    for (const _ of ["allow", "deny"]) {
      const started = await client.start(send, { prompt: "login" });
      assert.equal((await client.login(send, started, "hanako", `${started.cookie}; ${cookie}`)).status, 200);
      pending.push(started);
    }
    const [allowed, denied] = pending;
    assert.ok(allowed !== undefined && denied !== undefined);
    const requests: readonly (readonly [number, () => Promise<Response>])[] = [
      [200, async () => (await authorize("")).response],
      [200, async () => (await authorize(allowed.session, { prompt: "consent" })).response],
      [303, () => client.consent(send, allowed)],
      [303, async () => (await authorize(allowed.session)).response],
      [303, () => client.consent(send, denied, "deny", `${denied.cookie}; ${allowed.session}`)],
    ];
    for (const [status, request] of requests) {
      now += 10_000;
      const before = everyRow();
      host = { ...host, core: uncomposed };
      assert.equal((await request()).status, 500);
      assert.deepEqual(everyRow(), before);
      host = { ...host, core };
      assert.equal((await request()).status, status);
      assert.notDeepEqual(everyRow(), before);
    }
  });

  test("a taken key at the authorization request gets 500 and changes no row", async (t) => {
    const first = await signedIn();
    const randomness = sameRandomness(t);
    const cookie = client.sessionCookie(await client.consent(send, first));
    randomness.mock.restore();
    now += 10_000;
    const before = everyRow();
    const sessions = sessionRows();

    const colliding = sameRandomness(t);
    assert.equal((await authorize(cookie)).response.status, 500);
    colliding.mock.restore();
    assert.deepEqual(everyRow(), before);

    assert.equal((await authorize(cookie)).response.status, 303);
    assert.notDeepEqual(sessionRows(), sessions);
  });
});
