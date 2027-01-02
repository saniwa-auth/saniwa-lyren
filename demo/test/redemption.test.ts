import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, test } from "node:test";
import { CoreFailure, type Core } from "../worker/app/provider/core.ts";
import { codeOf, timeOf, tokenOf } from "../worker/app/provider/domain/brand.ts";
import { Code } from "../worker/app/provider/domain/code.ts";
import { issueCode, IssueRequest } from "../worker/app/provider/domain/issuance.ts";
import { Presented, redeemCode } from "../worker/app/provider/domain/redemption.ts";
import { demoClient } from "../worker/app/provider/domain/registration.ts";
import { keptAfterEnd } from "../worker/app/provider/domain/session.ts";
import { Token } from "../worker/app/provider/domain/token.ts";
import { handle, type Host } from "../worker/app/provider/provider.ts";
import { sha256 } from "../worker/plugins/crypto.ts";
import { loadSetup, readClientSecret, type Setup } from "../worker/plugins/keys.ts";
import { createSchema, deleteExpired, maximumRows, type Sql } from "../worker/plugins/store.ts";
import * as client from "./client.ts";
import { core, database, hashing } from "./harness.ts";

const issuer = "https://op.example";

const stored = {
  client: client.clientId,
  redirect_uri: `${issuer}/client/callback`,
  challenge: "c".repeat(43),
  subject: "hanako",
  nonce: "nonce-1",
  scope: "openid",
  auth_time: 1000,
  expires_at: 2060,
  session: "s".repeat(43),
  version: "oauth_2_1",
  kind: "confidential",
};

describe("the exchange of a code in the domain", () => {
  const facts = {
    client: client.clientId,
    authentication: "authenticated",
    redirect_uri: stored.redirect_uri,
    verifier_digest: stored.challenge,
  };

  const running = {
    status: "ongoing",
    subject: stored.subject,
    auth_time: 1000,
    used_at: 1000,
    expires_at: 605_800,
    clients: [client.clientId],
  };
  const ended = { status: "ended", expires_at: 3000 };

  const redeem = (
    row: unknown,
    { change = {}, fresh = null, spent = null, session = running, token = "token-1", at = 2000 }: {
      change?: Partial<typeof facts> | { redirect_uri: null; verifier_digest?: null };
      fresh?: unknown;
      spent?: unknown;
      session?: unknown;
      token?: string;
      at?: number;
    } = {},
  ) => {
    const presented = Presented.parse({ ...facts, ...change });
    const key = codeOf("key");
    const number = tokenOf(token);
    const now = timeOf(at);
    assert.ok(presented.kind === "ok" && key !== undefined && number !== undefined && now !== undefined);
    const code = Code.restore(key, row);
    assert.ok(code.kind === "ok");
    return redeemCode(presented.value, key, code.value, number, { fresh, spent, session }, now);
  };

  const exchanged = (row: unknown = stored) => {
    const redeemed = redeem(row);
    assert.ok(redeemed.kind === "ok" && redeemed.value.reply === "accepted");
    return { code: Code.row(redeemed.value.code), token: Token.row(redeemed.value.token), result: redeemed.value };
  };

  const refused = (reply: string, revoked: unknown = null, tokenExpiresAt = 2600) => ({
    kind: "ok",
    value: { reply, tokenExpiresAt, revoked },
  });

  test("a success makes a used code and an active token that end together", () => {
    const { code, token, result } = exchanged();
    assert.deepEqual(code, { ...stored, token_key: "token-1", token_expires_at: 2600 });
    assert.deepEqual(token, {
      status: "active",
      client: client.clientId,
      subject: "hanako",
      scope: "openid",
      expires_at: 2600,
      session: stored.session,
      code: "key",
    });
    assert.equal(result.code.held.kind, "used");
    assert.equal(result.tokenExpiresAt, 2600);
  });

  test("the claims come from the code, its session and the time of the exchange", () => {
    const claims = {
      subject: "hanako",
      audience: client.clientId,
      nonce: { kind: "nonce_of", value: "nonce-1" },
      issuedAt: 2000,
      expiresAt: 2600,
      authenticatedAt: 1000,
      session: stored.session,
    };
    assert.deepEqual(exchanged().result.claims, claims);
    assert.deepEqual(exchanged({ ...stored, nonce: null }).result.claims, { ...claims, nonce: { kind: "no_nonce" } });
  });

  const revoked = { status: "revoked", key: "token-1", expiresAt: 2600 };

  test("a replay revokes the token, also one that is revoked already", () => {
    const { code, token } = exchanged();
    const again = { spent: token, token: "token-2", at: 2100 };
    assert.deepEqual(redeem(code, again), refused("invalid_grant", revoked, 2700));
    assert.deepEqual(redeem(code, { ...again, spent: { status: "revoked" } }), refused("invalid_grant", revoked, 2700));
  });

  test("a replay writes nothing once the token has ended or is gone", () => {
    const { code, token } = exchanged();
    assert.deepEqual(redeem(code, { spent: token, token: "token-2", at: 2600 }), refused("invalid_grant", null, 3200));
    assert.deepEqual(redeem(code, { token: "token-2", at: 2100 }), refused("invalid_grant", null, 2700));
  });

  test("an unbacked exchange is refused and writes nothing", () => {
    const sessions = [null, ended, { ...running, subject: "taro" }, "text"];
    for (const session of sessions) assert.deepEqual(redeem(stored, { session }), refused("invalid_grant"));
    assert.deepEqual(redeem({ ...stored, session: null }), refused("invalid_grant"));
  });

  test("an unbacked replay still revokes", () => {
    const { code, token } = exchanged();
    for (const [row, session] of [[code, ended], [code, null], [{ ...code, session: null }, running]]) {
      assert.deepEqual(redeem(row, { session, spent: token, token: "token-2" }), refused("invalid_grant", revoked));
    }
  });

  test("a replay with another redirect URI, another verifier or none revokes nothing", () => {
    const { code, token } = exchanged();
    const changes = [
      { redirect_uri: "https://client.example/other" },
      { verifier_digest: "d".repeat(43) },
      { verifier_digest: null as unknown as string },
    ];
    for (const change of changes) {
      assert.deepEqual(redeem(code, { change, spent: token, token: "token-2" }), refused("invalid_grant"));
    }
  });

  test("the reply for another client or an unknown code follows the authentication", () => {
    for (const row of [stored, null]) {
      for (const named of ["other", ""]) {
        const change = { client: named, authentication: "unauthenticated" };
        assert.deepEqual(redeem(row, { change }), refused("invalid_client"));
      }
    }
    assert.deepEqual(redeem(null), refused("invalid_grant"));
  });

  test("a row that cannot be restored is refused", () => {
    const key = codeOf("key");
    assert.ok(key !== undefined);
    const used = { ...stored, token_key: "token-1", token_expires_at: 2600 };
    const broken = [
      "text",
      { ...stored, version: "oauth_3" },
      { ...stored, version: null },
      { ...stored, kind: "native" },
      { ...stored, subject: "" },
      { ...stored, expires_at: "2060" },
      { ...used, token_key: 1 },
      { ...used, token_expires_at: undefined },
    ];
    for (const row of broken) assert.deepEqual(Code.restore(key, row), { kind: "err", error: "unreadable_row" });
    const unreadable = { kind: "err", error: "unreadable_row" };
    for (const row of ["text", { status: "ended" }, { status: "active" }]) {
      assert.deepEqual(redeem(stored, { fresh: row }), unreadable);
    }

    const held = Code.restore(key, stored);
    assert.ok(held.kind === "ok" && held.value !== null);
    const binding = Code.binding(held.value);
    assert.ok(binding.kind === "bound_to");
    const request = IssueRequest.of(binding.value, held.value);
    const now = timeOf(2000);
    assert.ok(request.kind === "ok" && now !== undefined);
    assert.deepEqual(issueCode(request.value, key, now, { ...stored, version: "oauth_3" }), unreadable);
  });

  test("a token number that is in use fails", () => {
    const { token } = exchanged();
    for (const fresh of [token, { status: "revoked" }]) {
      assert.deepEqual(redeem(stored, { fresh }), { kind: "err", error: "host_reused_number" });
    }
  });

  test("a code and its token live no longer than an ended session is kept", () => {
    const clock = readFileSync(new URL("../lyren/clock.lyr", import.meta.url), "utf8");
    const kept = /^let \{pub\} grant_lifetime : \(\) -> duration :=\n  \| \(\) -> duration_of (\d+)$/m.exec(clock)?.[1];
    assert.equal(Number(kept), demoClient.codeLifetime + demoClient.tokenLifetime);
    assert.equal(Number(kept), keptAfterEnd);
  });
});

describe("the exchange of a code by the provider", () => {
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

  const valueOf = async (table: string, secretValue: string): Promise<unknown> => {
    const [row] = sql.all("SELECT value FROM rows WHERE tbl = ? AND key = ?", table, await sha256(secretValue));
    return row === undefined ? undefined : JSON.parse(String(row["value"]));
  };

  const keep = async (table: string, secretValue: string, value: unknown): Promise<void> => {
    sql.all(
      "INSERT OR REPLACE INTO rows (tbl, key, value, expires_at) VALUES (?, ?, ?, ?)",
      table,
      await sha256(secretValue),
      JSON.stringify(value),
      second() + 600,
    );
  };

  const earlier = async (verifier: string) => ({
    client: client.clientId,
    redirect_uri: client.redirectUri,
    challenge: await sha256(verifier),
    subject: "hanako",
    nonce: null,
    scope: "openid",
    auth_time: second(),
    expires_at: second() + 60,
  });

  const exchange = (code: string, verifier: string, extra: Record<string, string> = {}): Promise<Response> =>
    client.exchange(send, secret, { ...client.tokenRequest(code, verifier), ...extra });

  const refused = async (response: Response, status: number, error: string): Promise<void> => {
    assert.equal(response.status, status);
    assert.deepEqual(await response.json(), { error });
  };

  const userOf = async (token: string): Promise<number> => (await client.userinfo(send, token)).status;

  const sessionRow = () => ({
    status: "ongoing",
    subject: "hanako",
    auth_time: second(),
    used_at: second(),
    expires_at: second() + 600,
    clients: [client.clientId],
  });

  test("a code without a session is refused and stays unused", async () => {
    const { verifier } = client.pkce();
    await keep("code", "code-1", await earlier(verifier));
    const before = everyRow();
    await refused(await exchange("code-1", verifier), 400, "invalid_grant");
    assert.deepEqual(everyRow(), before);
  });

  test("a code whose session is not that of its user is refused and stays unused", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const { session: named } = (await valueOf("code", code)) as { session: string };
    const rewritten = (value: unknown) =>
      sql.all("UPDATE rows SET value = ? WHERE tbl = 'session' AND key = ?", JSON.stringify(value), named);
    const [row] = sql.all("SELECT value FROM rows WHERE tbl = 'session' AND key = ?", named);
    const kept = JSON.parse(String(row?.["value"])) as object;
    for (const value of [{ ...kept, subject: "taro" }, { status: "ended", expires_at: second() + 600 }, {}]) {
      rewritten(value);
      const before = everyRow();
      await refused(await exchange(code, verifier), 400, "invalid_grant");
      assert.deepEqual(everyRow(), before);
    }
    rewritten(kept);
    assert.equal((await exchange(code, verifier)).status, 200);
  });

  const payloadOf = async (response: Response): Promise<string> => {
    assert.equal(response.status, 200);
    const { id_token }: { id_token: string } = await response.json();
    return Buffer.from(id_token.split(".")[1] ?? "", "base64url").toString();
  };

  test("the ID Token has the same claims in the same order with and without a nonce", async () => {
    const signedIn = second();
    const first = await client.start(send);
    assert.equal((await client.login(send, first, "taro")).status, 200);
    const cookie = client.sessionCookie(await client.consent(send, first));
    for (const nonce of ["nonce \"é花😀", ""]) {
      now += 20_000;
      const { verifier, challenge } = client.pkce();
      const path = client.authorizePath({ ...client.authorizationRequest(challenge), nonce });
      const issued = await send(path, { redirect: "manual", headers: { cookie } });
      assert.equal(issued.status, 303);
      const code = client.location(issued).searchParams.get("code") ?? "";
      const { session } = (await valueOf("code", code)) as { session: string };
      now += 30_000;
      const claims = {
        iss: issuer,
        sub: "taro",
        aud: client.clientId,
        exp: second() + 600,
        iat: second(),
        auth_time: signedIn,
        ...(nonce === "" ? {} : { nonce }),
        sid: session,
      };
      assert.equal(await payloadOf(await exchange(code, verifier)), JSON.stringify(claims));
    }
  });

  test("a code of the earlier form keeps its nonce, and one without the field has none", async () => {
    await keep("session", "session-1", sessionRow());
    const sid = await sha256("session-1");
    for (const [name, nonce] of [["code-1", "nonce-1"], ["code-2", null], ["code-3", undefined]] as const) {
      const { verifier } = client.pkce();
      await keep("code", name, { ...(await earlier(verifier)), session: sid, nonce });
      const { nonce: answered, sid: session } = JSON.parse(await payloadOf(await exchange(name, verifier)));
      assert.deepEqual({ answered, session }, { answered: nonce ?? undefined, session: sid });
    }
  });

  test("an unused code of the earlier form is exchanged and then replayed", async () => {
    const { verifier } = client.pkce();
    const before = { ...(await earlier(verifier)), session: await sha256("session-1") };
    await keep("session", "session-1", sessionRow());
    await keep("code", "code-1", before);
    const response = await exchange("code-1", verifier);
    assert.equal(response.status, 200);
    const body = (await response.json()) as Record<string, string>;
    assert.equal(body["expires_in"] as unknown, 600);
    const claims = JSON.parse(Buffer.from(body["id_token"]?.split(".")[1] ?? "", "base64url").toString());
    assert.deepEqual(claims, {
      iss: issuer,
      sub: "hanako",
      aud: client.clientId,
      exp: second() + 600,
      iat: second(),
      auth_time: second(),
      sid: before.session,
    });
    const access = body["access_token"] ?? "";
    assert.deepEqual(await valueOf("code", "code-1"), {
      ...before,
      version: "oauth_2_1",
      kind: "confidential",
      token_key: await sha256(access),
      token_expires_at: second() + 600,
    });
    assert.equal(await userOf(access), 200);
    await refused(await exchange("code-1", verifier), 400, "invalid_grant");
    assert.deepEqual(await valueOf("token", access), { status: "revoked" });
    assert.equal(await userOf(access), 401);
  });

  test("a used code and an active token of the earlier form", async () => {
    const { verifier } = client.pkce();
    await keep("code", "code-1", {
      ...(await earlier(verifier)),
      token_key: await sha256("access-1"),
      token_expires_at: second() + 600,
    });
    const active = {
      status: "active",
      client: client.clientId,
      subject: "hanako",
      scope: "openid",
      expires_at: second() + 600,
    };
    await keep("token", "access-1", active);
    assert.equal(await userOf("access-1"), 401, "a token without a session is refused");
    await refused(await exchange("code-1", client.pkce().verifier), 400, "invalid_grant");
    assert.deepEqual(await valueOf("token", "access-1"), active);
    await refused(await exchange("code-1", verifier), 400, "invalid_grant");
    assert.equal(await userOf("access-1"), 401);
    const [row] = sql.all("SELECT expires_at FROM rows WHERE tbl = 'token'");
    assert.equal(row?.["expires_at"], second() + 600);
  });

  test("a token is accepted only with an ongoing session of its own user", async () => {
    const token = {
      status: "active",
      client: client.clientId,
      subject: "hanako",
      scope: "openid",
      expires_at: second() + 600,
      session: await sha256("session-1"),
      code: await sha256("code-1"),
    };
    const code = {
      ...(await earlier(client.pkce().verifier)),
      session: token.session,
      token_key: await sha256("access-1"),
      token_expires_at: token.expires_at,
    };
    const session = {
      status: "ongoing",
      subject: "hanako",
      auth_time: second(),
      used_at: second(),
      expires_at: second() + 600,
      clients: [client.clientId],
    };
    const statusWith = async (held: object, from: object | null, issuedBy: object | null = code): Promise<number> => {
      await keep("token", "access-1", held);
      if (issuedBy === null) sql.all("DELETE FROM rows WHERE tbl = 'code'");
      else await keep("code", "code-1", issuedBy);
      if (from === null) sql.all("DELETE FROM rows WHERE tbl = 'session'");
      else await keep("session", "session-1", from);
      return userOf("access-1");
    };
    assert.equal(await statusWith(token, session), 200);
    assert.equal(await statusWith(token, { ...session, subject: "taro" }), 401, "another user");
    assert.equal(await statusWith(token, { status: "ended", expires_at: second() + 600 }), 401, "ended");
    assert.equal(await statusWith(token, null), 401, "no record of the session");
    assert.equal(await statusWith({ ...token, expires_at: second() }, session), 401, "expired");
    assert.equal(await statusWith({ ...token, expires_at: "later" }, session), 401, "an unreadable expiry");
    assert.equal(await statusWith({ ...token, status: "other" }, session), 401, "an unreadable status");
    assert.equal(await statusWith({ status: "revoked" }, session), 401, "revoked");
    assert.equal(await statusWith({ ...token, code: undefined }, session), 401, "no record of the code in the token");
    assert.equal(await statusWith(token, session, null), 401, "no record of the code");
    assert.equal(await statusWith(token, session, { ...code, version: "oauth_3" }), 401, "an unreadable code");
    assert.equal(await statusWith(token, session, { ...code, session: null }), 401, "a code without a session");
    assert.equal(await statusWith(token, session, { ...code, subject: "taro" }), 401, "a code of another user");
    assert.equal(await statusWith(token, session, { ...code, client: "other" }), 401, "a code of another client");
    const other = await sha256("session-2");
    assert.equal(await statusWith(token, session, { ...code, session: other }), 401, "a code of another session");
    assert.equal(await statusWith(token, session), 200);
    assert.deepEqual(await (await client.userinfo(send, "access-1")).json(), { sub: "hanako" });
  });

  test("a row that cannot be restored gets 500 and changes no row", async () => {
    const { verifier } = client.pkce();
    const row = await earlier(verifier);
    await keep("code", "code-1", { ...row, version: "oauth_3" });
    await keep("code", "code-2", { ...row, token_key: "token" });
    const before = everyRow();
    for (const code of ["code-1", "code-2"]) assert.equal((await exchange(code, verifier)).status, 500);
    assert.deepEqual(everyRow(), before);
  });

  test("a second decision that fails leaves the code unused", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const before = everyRow();
    const second: Core[] = [
      () => {
        throw new CoreFailure();
      },
      () => ({ writes: [], result: { status: 500, headers: [], body: "" } }),
    ];
    for (const failing of second) {
      host = {
        ...host,
        core: (name, input) =>
          name === "decide" && "ruled" in (input as object) ? failing(name, input) : core(name, input),
      };
      assert.equal((await exchange(code, verifier)).status, 500);
      assert.deepEqual(everyRow(), before);
    }
    host = { ...host, core };
    assert.equal((await exchange(code, verifier)).status, 200);
  });

  test("the core writes the ruled claims and decides none of them", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const before = everyRow();
    const ruledBy = (change: (ruled: Record<string, unknown>) => unknown): Core => (name, input) => {
      const asked = input as Record<string, unknown>;
      return name === "decide" && "ruled" in asked
        ? core(name, { ...asked, ruled: change(asked["ruled"] as Record<string, unknown>) })
        : core(name, input);
    };
    const claims = { sub: "s", aud: "a", exp: 3, iat: 1, auth_time: 2, nonce: "n", sid: "i" };
    for (const name of ["sub", "aud", "exp", "iat", "auth_time", "sid"]) {
      host = { ...host, core: ruledBy((ruled) => ({ ...ruled, claims: { ...claims, [name]: null } })) };
      assert.equal((await exchange(code, verifier)).status, 500, name);
      assert.deepEqual(everyRow(), before);
    }
    host = { ...host, core: ruledBy((ruled) => ({ ...ruled, claims })) };
    assert.equal(await payloadOf(await exchange(code, verifier)), JSON.stringify({ iss: issuer, ...claims }));
  });

  test("a replay keeps the revocation when the second decision fails", async () => {
    const second: Core[] = [
      () => {
        throw new CoreFailure();
      },
      () => ({ writes: [], result: { status: 500, headers: [], body: "" } }),
    ];
    for (const failing of second) {
      const { code, verifier } = await client.obtainCode(send);
      const response = await exchange(code, verifier);
      assert.equal(response.status, 200);
      const access = ((await response.json()) as Record<string, string>)["access_token"] ?? "";
      assert.equal(await userOf(access), 200);
      host = {
        ...host,
        core: (name, input) =>
          name === "decide" && "ruled" in (input as object) ? failing(name, input) : core(name, input),
      };
      assert.equal((await exchange(code, verifier)).status, 500);
      host = { ...host, core };
      assert.deepEqual(await valueOf("token", access), { status: "revoked" });
      assert.equal(await userOf(access), 401);
    }
  });

  test("a full token table leaves the code unused", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const before = everyRow();
    host = { ...host, maximumRows: { ...maximumRows, token: 0 } };
    assert.equal((await exchange(code, verifier)).status, 503);
    assert.deepEqual(everyRow(), before);
    host = { ...host, maximumRows };
    assert.equal((await exchange(code, verifier)).status, 200);
  });

  test("a parameter of the request is not taken for the ruling", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const before = everyRow();
    const ruled = JSON.stringify({ reply: "accepted", token_expires_at: second() + 600 });
    await refused(await exchange(code, client.pkce().verifier, { ruled }), 400, "invalid_grant");
    await refused(await client.exchange(send, "wrong", { ...client.tokenRequest(code, verifier), ruled }), 401, "invalid_client");
    assert.deepEqual(everyRow(), before);
  });

  test("a redirect URI as long as a request can carry is only a wrong one", async () => {
    const { code, verifier } = await client.obtainCode(send);
    for (const unit of ["a", "\u0001", '"', "😀"]) {
      const cost = new URLSearchParams({ x: unit }).toString().length - 2;
      const redirect_uri = unit.repeat(Math.floor(16000 / cost));
      await refused(await exchange(code, verifier, { redirect_uri }), 400, "invalid_grant");
    }
    assert.equal((await exchange(code, verifier, { pad: "\u0001".repeat(5000) })).status, 200);
  });

  const accessFor = async (code: string, verifier: string): Promise<string> => {
    const response = await exchange(code, verifier);
    assert.equal(response.status, 200);
    const body: { access_token: string } = await response.json();
    return body.access_token;
  };

  test("a replay after the code has expired still revokes the token", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const access = await accessFor(code, verifier);
    const unused = await client.obtainCode(send);
    now += 61_000;
    // Every write sweeps the expired rows.
    await client.obtainCode(send);
    assert.equal(await valueOf("code", unused.code), undefined);
    assert.equal(await userOf(access), 200);
    await refused(await exchange(code, verifier), 400, "invalid_grant");
    assert.deepEqual(await valueOf("token", access), { status: "revoked" });
    assert.equal(await userOf(access), 401);
  });

  test("a used code is swept together with its token when the token expires", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const access = await accessFor(code, verifier);
    const expiry = second() + 600;
    now = (expiry - 1) * 1000;
    deleteExpired(sql, second());
    assert.notEqual(await valueOf("code", code), undefined);
    assert.notEqual(await valueOf("token", access), undefined);
    now = expiry * 1000;
    assert.equal(await userOf(access), 401);
    deleteExpired(sql, second());
    assert.equal(await valueOf("code", code), undefined);
    assert.equal(await valueOf("token", access), undefined);
    await refused(await exchange(code, verifier), 400, "invalid_grant");
    assert.equal(await userOf(access), 401);
  });
});
