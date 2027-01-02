import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { beforeEach, describe, test } from "node:test";
import { sessionCookiePrefix } from "../worker/app/cookies.ts";
import { base64url, sign } from "../worker/plugins/crypto.ts";
import { loadSetup, readClientSecret, type Setup } from "../worker/plugins/keys.ts";
import { handle, type Host } from "../worker/app/provider/provider.ts";
import { createSchema, deleteExpired, maximumRows, type Sql } from "../worker/plugins/store.ts";
import { Browser } from "./browser.ts";
import * as client from "./client.ts";
import { core, database, hashing } from "./harness.ts";

const issuer = "https://op.example";
const signedOutUri = `${issuer}/client/signed-out`;
let sql: Sql;
let setup: Setup;
let host: Host;
let now: number;
let send: client.Send;

beforeEach(async () => {
  client.useIssuer(issuer);
  sql = database();
  createSchema(sql);
  setup = await loadSetup(sql);
  now = Date.now();
  host = { core, sql, setup, issuer, now: () => now, maximumRows, ...hashing };
  send = (path, init) => handle(new Request(`${issuer}${path}`, init), host);
});

const second = (): number => Math.floor(now / 1000);

const digest = (value: string): string => createHash("sha256").update(value).digest("base64url");

type Row = { key: string; value: Record<string, unknown> };

const stored = (table: string): Row[] =>
  sql
    .all("SELECT key, value FROM rows WHERE tbl = ? ORDER BY rowid", table)
    .map((row) => ({ key: String(row["key"]), value: JSON.parse(String(row["value"])) as Record<string, unknown> }));

const without = (table: string, field: string): void => {
  sql.all(`UPDATE rows SET value = json_remove(value, '$.${field}') WHERE tbl = ?`, table);
};

const jar = (...cookies: (string | undefined)[]): string =>
  cookies.filter((cookie) => cookie !== undefined && cookie !== "").join("; ");

const parts = (session: string): { id: string; secret: string | undefined } => {
  const [id = "", secret] = session.slice(sessionCookiePrefix.length).split(".");
  return { id, secret };
};

const idOnly = (session: string): string => `${sessionCookiePrefix}${parts(session).id}`;

const rowOf = (session: string): Record<string, unknown> | undefined =>
  stored("session").find((row) => row.key === digest(parts(session).id))?.value;

const sessionSet = (response: Response): string | undefined =>
  response.headers.getSetCookie().find((cookie) => cookie.startsWith(sessionCookiePrefix));

const title = async (response: Response): Promise<string> =>
  /<h1>([^<]*)<\/h1>/.exec(await response.clone().text())?.[1] ?? "";

const answered = async (cookies: string, extra: Record<string, string> = {}): Promise<string> => {
  const { challenge } = client.pkce();
  const response = await send(client.authorizePath({ ...client.authorizationRequest(challenge), ...extra }), {
    headers: { cookie: cookies },
  });
  if (response.status !== 303) return title(response);
  const target = client.location(response);
  return target.searchParams.get("error") ?? "code";
};

const signIn = async (user = "hanako", previous?: string) => {
  const started = await client.start(send, { prompt: "login" });
  const response = await client.login(send, started, user, jar(started.cookie, previous));
  assert.equal(response.status, 200);
  return { started, session: client.sessionCookie(response) };
};

const establish = async (user = "hanako", previous?: string) => {
  const { started, session } = await signIn(user, previous);
  const consented = await client.consent(send, started, "allow", jar(started.cookie, session));
  const target = client.location(consented);
  return { session, code: target.searchParams.get("code") ?? "", verifier: started.verifier };
};

const reissued = async (session: string): Promise<{ code: string; verifier: string }> => {
  const { verifier, challenge } = client.pkce();
  const response = await send(client.authorizePath(client.authorizationRequest(challenge)), {
    headers: { cookie: session },
  });
  return { code: client.location(response).searchParams.get("code") ?? "", verifier };
};

const exchanged = (code: string, verifier: string): Promise<Response> =>
  client.exchange(send, readClientSecret(sql), client.tokenRequest(code, verifier));

type Tokens = { access_token: string; id_token: string };

const tokens = async (code: string, verifier: string): Promise<Tokens> => {
  const response = await exchanged(code, verifier);
  assert.equal(response.status, 200);
  return (await response.json()) as Tokens;
};

const signedIn = async (user = "hanako") => {
  const { session, code, verifier } = await establish(user);
  return { session, ...(await tokens(code, verifier)) };
};

const claims = (token: string): Record<string, unknown> =>
  JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()) as Record<string, unknown>;

const signedToken = async (changes: Record<string, unknown>, template: string): Promise<string> => {
  const head = template.split(".")[0] ?? "";
  const body = Buffer.from(JSON.stringify({ ...claims(template), ...changes })).toString("base64url");
  return `${head}.${body}.${await sign(setup.signingKey, `${head}.${body}`)}`;
};

const userinfoStatus = async (token: string): Promise<number> => (await client.userinfo(send, token)).status;

const leave = (parameters: client.Form = {}, cookies = "", method: "GET" | "POST" = "GET"): Promise<Response> => {
  if (method === "POST") return client.post(send, "/logout", parameters, cookies === "" ? {} : { cookie: cookies });
  const query = new URLSearchParams(parameters).toString();
  return send(query === "" ? "/logout" : `/logout?${query}`, {
    redirect: "manual",
    headers: cookies === "" ? {} : { cookie: cookies },
  });
};

type Confirmation = { response: Response; html: string; request: string; binding: string; shown: string; cookie: string };

const confirmation = async (response: Response): Promise<Confirmation> => {
  assert.equal(response.status, 200);
  const html = await response.text();
  const field = (name: string): string => new RegExp(`name="${name}" value="([\\w-]+)"`).exec(html)?.[1] ?? "";
  const cookie = (response.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  return { response, html, request: field("request"), binding: field("binding"), shown: field("shown"), cookie };
};

const askedAgain = async (previous: Confirmation, response: Response): Promise<Confirmation> => {
  assert.equal(response.headers.get("set-cookie"), null);
  assert.equal(response.headers.get("location"), null);
  return { ...(await confirmation(response)), cookie: previous.cookie };
};

const confirm = (asked: Confirmation, session: string, decision = "signout"): Promise<Response> =>
  client.post(
    send,
    "/logout/confirm",
    { request: asked.request, binding: asked.binding, shown: asked.shown, decision },
    { cookie: jar(asked.cookie, session) },
  );

const full = (hint: string): Record<string, string> => ({
  id_token_hint: hint,
  post_logout_redirect_uri: signedOutUri,
  state: "out-1",
});

const assertRefused = async (response: Response, label: string): Promise<void> => {
  assert.equal(response.status, 400, label);
  assert.equal(response.headers.get("location"), null, label);
  assert.equal(response.headers.get("set-cookie"), null, label);
  assert.match(await response.text(), /The sign-out request is not valid\./, label);
};

describe("the secret of a session", () => {
  test("a cookie of the version before gets a secret at its next use, and keeps its row", async () => {
    const { session } = await establish();
    without("session", "secret");
    const old = idOnly(session);
    const { challenge } = client.pkce();
    const response = await send(client.authorizePath(client.authorizationRequest(challenge)), {
      headers: { cookie: old },
    });
    assert.equal(response.status, 303);
    assert.ok(client.location(response).searchParams.has("code"));
    const renewed = client.sessionCookie(response);
    assert.equal(parts(renewed).id, parts(session).id);
    assert.equal(stored("session").length, 1);
    assert.equal(rowOf(renewed)?.["secret"], digest(parts(renewed).secret ?? ""));
    assert.deepEqual(rowOf(renewed)?.["clients"], ["demo-client"]);
    assert.equal(await answered(old), "Sign in");
    assert.equal(await answered(renewed), "code");
  });

  test("a cookie of the version before gets a secret when a consent is allowed", async () => {
    const { started, session } = await signIn();
    without("session", "secret");
    const response = await client.consent(send, started, "allow", jar(started.cookie, idOnly(session)));
    const renewed = client.sessionCookie(response);
    assert.equal(parts(renewed).id, parts(session).id);
    assert.equal(rowOf(renewed)?.["secret"], digest(parts(renewed).secret ?? ""));
    const code = client.location(response).searchParams.get("code") ?? "";
    assert.equal(await userinfoStatus((await tokens(code, started.verifier)).access_token), 200);
    assert.equal(await answered(renewed), "code");
  });

  test("a cookie of the version before gets a secret from a consent screen", async () => {
    const { session } = await establish();
    without("session", "secret");
    const response = await send(
      client.authorizePath({ ...client.authorizationRequest(client.pkce().challenge), prompt: "consent" }),
      { headers: { cookie: idOnly(session) } },
    );
    const renewed = client.sessionCookie(response);
    assert.equal(parts(renewed).id, parts(session).id);
    assert.equal(await title(response), "Allow access");
    assert.equal(await answered(renewed), "code");
  });

  test("a cookie of the version before can sign out", async () => {
    const { session } = await establish();
    without("session", "secret");
    const old = idOnly(session);
    assert.equal(await title(await confirm(await confirmation(await leave({}, old)), old)), "Signed out");
    assert.equal(rowOf(session)?.["status"], "ended");
  });

  test("a secret that does not fit is no session", async () => {
    const { session } = await establish();
    const other = `${idOnly(session)}.${"A".repeat(43)}`;
    for (const wrong of [other, idOnly(session), `${idOnly(session)}.`]) {
      assert.equal(await answered(wrong), "Sign in", wrong);
    }
    without("session", "secret");
    assert.equal(await answered(session), "Sign in");
    assert.equal(await answered(`${idOnly(session)}.`), "Sign in");
    assert.equal(await answered(idOnly(session)), "code");
  });

  test("the same user signs in again in the same row, with another secret and no consent", async () => {
    const { session } = await establish();
    const [before] = stored("session");
    now += 60_000;
    const again = await signIn("hanako", session);
    assert.equal(parts(again.session).id, parts(session).id);
    assert.notEqual(parts(again.session).secret, parts(session).secret);
    const [after, ...more] = stored("session");
    assert.equal(more.length, 0);
    assert.equal(after?.key, before?.key);
    assert.equal(after?.value["auth_time"], second());
    assert.deepEqual(after?.value["clients"], []);
    assert.equal(await answered(session), "Sign in");
    assert.equal(await answered(again.session), "Allow access");
  });

  test("another user ends the session and gets an ID of their own", async () => {
    const first = await signedIn("hanako");
    const taro = await signIn("taro", first.session);
    assert.notEqual(parts(taro.session).id, parts(first.session).id);
    assert.deepEqual(rowOf(first.session), { status: "ended", expires_at: second() + 660 });
    assert.equal(rowOf(taro.session)?.["subject"], "taro");
    assert.equal(await userinfoStatus(first.access_token), 401);
  });

  test("the ID Token names the session by the key of its row", async () => {
    const { session, id_token } = await signedIn();
    assert.equal(claims(id_token)["sid"], digest(parts(session).id));
    const { id = "", secret = "" } = parts(session);
    const written = JSON.stringify(claims(id_token));
    assert.ok(!written.includes(id) && !written.includes(secret));
  });
});

describe("the tokens of a session that was signed out", () => {
  const signOut = async (session: string): Promise<void> => {
    assert.equal((await confirm(await confirmation(await leave({}, session)), session)).status, 200);
  };

  test("a code is refused, is not used up, and gives no token", async () => {
    const { session, code, verifier } = await establish();
    const before = stored("code");
    await signOut(session);
    const response = await exchanged(code, verifier);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "invalid_grant" });
    assert.deepEqual(stored("code"), before);
    assert.equal(before[0]?.value["token_key"], undefined);
    assert.equal(stored("token").length, 0);
  });

  test("user info refuses the access token", async () => {
    const { session, access_token } = await signedIn();
    assert.equal(await userinfoStatus(access_token), 200);
    await signOut(session);
    const response = await client.userinfo(send, access_token);
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("www-authenticate"), 'Bearer error="invalid_token"');
  });

  test("a session row that is gone refuses the code and the token", async () => {
    const { session, access_token } = await signedIn();
    const pending = await reissued(session);
    sql.all("DELETE FROM rows WHERE tbl = 'session'");
    assert.equal(await userinfoStatus(access_token), 401);
    assert.equal((await exchanged(pending.code, pending.verifier)).status, 400);
  });

  test("a session that has expired keeps its tokens until their own end", async () => {
    const { session } = await establish();
    for (let use = 0; use < 7; use++) {
      now += 86_000_000;
      assert.equal(await answered(session), "code");
    }
    now += 604_800_000 - 7 * 86_000_000 - 10_000;
    const pending = await reissued(session);
    now += 20_000;
    assert.equal(await answered(session), "Sign in");
    const { access_token } = await tokens(pending.code, pending.verifier);
    assert.equal(await userinfoStatus(access_token), 200);
    now += 599_000;
    deleteExpired(sql, second());
    assert.equal(await userinfoStatus(access_token), 200);
    now += 1_000;
    assert.equal(await userinfoStatus(access_token), 401);
  });

  test("a token without the key of a session is refused, and so is a code without it", async () => {
    const { session, access_token } = await signedIn();
    const pending = await reissued(session);
    without("code", "session");
    without("token", "session");
    await signOut(session);
    assert.equal(await userinfoStatus(access_token), 401);
    const later = await exchanged(pending.code, pending.verifier);
    assert.equal(later.status, 400);
    assert.deepEqual(await later.json(), { error: "invalid_grant" });
  });

  test("the rows of the version before are read, and only their codes and tokens are refused", async () => {
    const { session, access_token } = await signedIn();
    const pending = await reissued(session);
    const waiting = await client.start(send, { prompt: "login" });
    for (const [table, field] of [["session", "secret"], ["code", "session"], ["token", "session"], ["login", "session"]] as const) {
      without(table, field);
    }
    sql.all("UPDATE rows SET expires_at = expires_at - 660 WHERE tbl = 'session'");
    assert.equal(await userinfoStatus(access_token), 401);
    assert.equal((await exchanged(pending.code, pending.verifier)).status, 400);
    assert.equal(await answered(idOnly(session)), "code");
    assert.equal((await client.login(send, waiting)).status, 200);
  });
});

describe("the end session endpoint", () => {
  const noSession = /<h1>Not signed in<\/h1><p>This browser has no signed-in session at the IdP\.<\/p>/;

  test("discovery names it", async () => {
    const metadata = (await (await send("/.well-known/openid-configuration")).json()) as Record<string, unknown>;
    assert.equal(metadata["end_session_endpoint"], `${issuer}/logout`);
    assert.ok((metadata["claims_supported"] as string[]).includes("sid"));
  });

  test("without a session it completes with no question, and redirects only with a hint", async () => {
    const done = await leave();
    assert.equal(done.status, 200);
    assert.match(await done.text(), noSession);
    assert.equal((await leave({ post_logout_redirect_uri: signedOutUri, state: "out-1" })).status, 200);
    assert.equal((await leave({ client_id: client.clientId, logout_hint: "hanako", other: "x" })).status, 200);

    const { session, id_token } = await signedIn();
    sql.all("DELETE FROM rows WHERE tbl = 'session'");
    const response = await leave(full(id_token), session);
    assert.equal(response.status, 303);
    assert.equal(response.headers.get("location"), `${signedOutUri}?state=out-1`);
    const { state: _, ...bare } = full(id_token);
    assert.equal((await leave(bare)).headers.get("location"), signedOutUri);
    assert.equal(stored("logout").length, 0);
  });

  test("a state is encoded into the redirect", async () => {
    const { id_token } = await signedIn();
    const state = 'a&b=c "é';
    const response = await leave({ ...full(id_token), state });
    assert.equal(client.location(response).searchParams.get("state"), state);
    assert.equal(client.location(response).searchParams.size, 1);
  });

  test("a request that fails a check is shown as an error, and signs no one out", async () => {
    const { session, id_token } = await signedIn();
    const [head = "", body = "", signature = ""] = id_token.split(".");
    const changed = `${head}.${body}.${signature.startsWith("A") ? "B" : "A"}${signature.slice(1)}`;
    const other = base64url(new TextEncoder().encode(JSON.stringify({ ...claims(id_token), sub: "taro" })));
    const refused: [string, Record<string, string>][] = [
      ["signature", full(changed)],
      ["payload", full(`${head}.${other}.${signature}`)],
      ["issuer", full(await signedToken({ iss: "https://other.example" }, id_token))],
      ["not a token", full("abc")],
      ["client_id of another", { ...full(id_token), client_id: "other" }],
      ["audience of another", full(await signedToken({ aud: "other" }, id_token))],
      ["other uri", { ...full(id_token), post_logout_redirect_uri: `${signedOutUri}/` }],
      ["uri with a query", { ...full(id_token), post_logout_redirect_uri: `${signedOutUri}?a=1` }],
      ["other uri, no hint", { post_logout_redirect_uri: "https://evil.example/" }],
      ["client_id of another, no hint", { client_id: "other" }],
    ];
    for (const [label, parameters] of refused) {
      await assertRefused(await leave(parameters, session), label);
      await assertRefused(await leave(parameters), `${label}, no session`);
    }
    for (const name of ["id_token_hint", "client_id", "state", "post_logout_redirect_uri", "ui_locales", "logout_hint", "other"]) {
      const twice: [string, string][] = [[name, "a"], [name, "a"]];
      await assertRefused(await leave(twice, session), name);
      await assertRefused(await leave(twice, session, "POST"), `POST ${name}`);
    }
    assert.equal(rowOf(session)?.["status"], "ongoing");
    assert.equal(stored("logout").length, 0);
  });

  test("an expired hint is accepted, with client_id", async () => {
    const { session, id_token } = await signedIn();
    const expired = await signedToken({ exp: second() - 3600 }, id_token);
    const asked = await confirmation(await leave({ ...full(expired), client_id: client.clientId }, session));
    assert.equal((await confirm(asked, session)).headers.get("location"), `${signedOutUri}?state=out-1`);
  });

  for (const method of ["GET", "POST"] as const) {
    test(`a session is asked about, with and without a hint, by ${method}`, async () => {
      const { session, id_token } = await signedIn();
      const hints: Record<string, string>[] = [{}, full(id_token), full(await signedToken({ sub: "taro", sid: "x" }, id_token))];
      for (const parameters of hints) {
        const asked = await confirmation(await leave(parameters, session, method));
        assert.ok(asked.html.includes("<h1>Sign out</h1>"), asked.html);
        assert.ok(asked.html.includes("You are signed in as Hanako. Do you want to sign out of the IdP?"), asked.html);
        assert.ok(asked.html.includes("Signing out also ends the access tokens that were issued."), asked.html);
        assert.match(asked.cookie, /^__Host-lyren_login_[\w-]{16}=[\w-]{43}$/);
        assert.equal(sessionSet(asked.response), undefined);
      }
      assert.equal(rowOf(session)?.["status"], "ongoing");
    });
  }

  test("signing out ends the session, removes the cookies and redirects with the state", async () => {
    const { session, id_token } = await signedIn();
    const asked = await confirmation(await leave(full(id_token), session));
    const response = await confirm(asked, session);
    assert.equal(response.status, 303);
    assert.equal(response.headers.get("location"), `${signedOutUri}?state=out-1`);
    const removed = response.headers.getSetCookie();
    assert.ok(removed.includes(`${sessionCookiePrefix}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`), removed.join());
    assert.ok(removed.some((cookie) => cookie.startsWith(asked.cookie.split("=")[0] ?? "-") && cookie.includes("Max-Age=0")));
    assert.deepEqual(rowOf(session), { status: "ended", expires_at: second() + 660 });
    assert.equal(await answered(session), "Sign in");

    const again = await confirm(asked, session);
    assert.equal(again.headers.get("location"), `${signedOutUri}?state=out-1`);
    await assertRefused(await confirm(asked, session, "cancel"), "cancel after the sign-out");
  });

  test("the buttons of the confirmation send its two answers", async () => {
    const { session } = await signedIn();
    const browser = new Browser((request) => handle(request, host), issuer);
    const [name = "", value = ""] = session.split("=");
    browser.jar.set(name, value);
    const canceled = await browser.press(await browser.open("/logout"), "Cancel");
    assert.match(canceled.body, /<h1>Sign-out canceled<\/h1>/);
    const done = await browser.press(await browser.open("/logout"), "Sign out");
    assert.match(done.body, /<h1>Signed out<\/h1>/);
    assert.ok(!browser.jar.has(name));
  });

  test("without a hint the provider shows the completion itself", async () => {
    const { session } = await signedIn();
    const asked = await confirmation(await leave({ post_logout_redirect_uri: signedOutUri, state: "out-1" }, session));
    const response = await confirm(asked, session);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("location"), null);
    assert.match(await response.text(), /<h1>Signed out<\/h1><p>You are signed out of the IdP\.<\/p>/);
    assert.equal(rowOf(session)?.["status"], "ended");
  });

  test("canceling changes nothing and does not redirect", async () => {
    const { session, id_token, access_token } = await signedIn();
    const before = stored("session");
    const asked = await confirmation(await leave(full(id_token), session));
    const response = await confirm(asked, session, "cancel");
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("location"), null);
    assert.equal(sessionSet(response), undefined);
    assert.match(await response.text(), /<h1>Sign-out canceled<\/h1><p>You are still signed in to the IdP\.<\/p>/);
    assert.deepEqual(stored("session"), before);
    assert.equal(await userinfoStatus(access_token), 200);
    await assertRefused(await confirm(asked, session), "a sign-out after the cancel");
  });

  test("canceling with an ongoing session never shows the page without a session", async () => {
    const { session, id_token } = await signedIn();
    for (const parameters of [{}, full(id_token)]) {
      const asked = await confirmation(await leave(parameters, session));
      for (let press = 0; press < 2; press++) {
        const html = await (await confirm(asked, session, "cancel")).text();
        assert.match(html, /<h1>Sign-out canceled<\/h1><p>You are still signed in to the IdP\.<\/p>/);
        assert.doesNotMatch(html, noSession);
      }
      assert.equal(rowOf(session)?.["status"], "ongoing");
    }
  });

  test("a user who changed meanwhile is asked about before anything ends", async () => {
    const hanako = await signedIn("hanako");
    const asked = await confirmation(await leave(full(hanako.id_token), hanako.session));
    const taro = await signIn("taro", hanako.session);
    const again = await askedAgain(asked, await confirm(asked, taro.session));
    assert.ok(again.html.includes("You are signed in as Taro."), again.html);
    assert.equal(rowOf(taro.session)?.["status"], "ongoing");
    const done = await confirm(again, taro.session);
    assert.equal(done.headers.get("location"), `${signedOutUri}?state=out-1`);
    assert.equal(rowOf(taro.session)?.["status"], "ended");
  });

  test("the first confirmation sent again does not end the session of the user who signed in meanwhile", async () => {
    const hanako = await signedIn("hanako");
    const asked = await confirmation(await leave(full(hanako.id_token), hanako.session));
    const taro = await signIn("taro", hanako.session);
    const again = await askedAgain(asked, await confirm(asked, taro.session));
    assert.ok(again.html.includes("You are signed in as Taro."), again.html);
    assert.notEqual(again.shown, asked.shown);
    for (const cookies of [taro.session, ""]) {
      const repeated = await askedAgain(asked, await confirm(asked, cookies));
      assert.ok(repeated.html.includes("You are signed in as Taro."), repeated.html);
      assert.equal(repeated.shown, again.shown);
      assert.equal(rowOf(taro.session)?.["status"], "ongoing");
    }
    const done = await confirm(again, taro.session);
    assert.equal(done.headers.get("location"), `${signedOutUri}?state=out-1`);
    assert.equal(rowOf(taro.session)?.["status"], "ended");
  });

  test("the first confirmation sent again after that user has signed out asks without a name", async () => {
    const hanako = await signedIn("hanako");
    const asked = await confirmation(await leave(full(hanako.id_token), hanako.session));
    const taro = await signIn("taro", hanako.session);
    const again = await askedAgain(asked, await confirm(asked, taro.session));
    assert.ok(again.html.includes("You are signed in as Taro."), again.html);
    const other = await confirmation(await leave({}, taro.session));
    assert.equal(await title(await confirm(other, taro.session)), "Signed out");
    assert.equal(rowOf(taro.session)?.["status"], "ended");
    const repeated = await askedAgain(asked, await confirm(asked, ""));
    assert.ok(repeated.html.includes("Do you want to sign out of the IdP?"), repeated.html);
    assert.ok(!repeated.html.includes("You are signed in as"), repeated.html);
  });

  test("an answer without a readable shown session is refused, and no session ends", async () => {
    const { session, access_token } = await signedIn();
    const asked = await confirmation(await leave({}, session));
    const fields = { request: asked.request, binding: asked.binding, decision: "signout" };
    const written = new URLSearchParams(fields).toString();
    const wrong: [string, client.Form][] = [
      ["missing", fields],
      ["empty", { ...fields, shown: "" }],
      ["sent twice", `${written}&shown=${asked.shown}&shown=${asked.shown}`],
      ["not decodable", `${written}&shown=%ff`],
    ];
    for (const [label, form] of wrong) {
      const headers = { cookie: jar(asked.cookie, session) };
      await assertRefused(await client.post(send, "/logout/confirm", form, headers), label);
    }
    assert.equal(rowOf(session)?.["status"], "ongoing");
    assert.equal(await userinfoStatus(access_token), 200);
    assert.equal(await title(await confirm(asked, session)), "Signed out");
  });

  test("a refused answer links to a new confirmation, and only its answer ends the session", async () => {
    const { session } = await signedIn();
    const asked = await confirmation(await leave({}, session));
    const { request, binding, shown } = asked;
    const headers = { cookie: jar(asked.cookie, session) };
    const refused = (form: client.Form, language: string): Promise<Response> =>
      client.post(send, "/logout/confirm", form, { ...headers, "accept-language": language });
    const withoutShown = await refused({ request, binding, decision: "signout" }, "ja");
    assert.equal(withoutShown.status, 400);
    assert.ok((await withoutShown.text()).includes('<a href="/logout?ui_locales=ja">ログアウトをやり直す</a>'));
    now += 600_000;
    const expired = await refused({ request, binding, shown, decision: "signout" }, "en");
    assert.equal(expired.status, 400);
    const html = await expired.text();
    assert.ok(html.includes(">Start the sign-out again</a>"), html);
    const link = /<a href="(\/logout[^"]*)">/.exec(html)?.[1] ?? "";
    const again = await confirmation(await send(link, { headers: { cookie: session } }));
    assert.equal(rowOf(session)?.["status"], "ongoing");
    assert.equal(await title(await confirm(again, session)), "Signed out");
    assert.equal(rowOf(session)?.["status"], "ended");
  });

  test("a refused answer has no link unless its cookie proves an ongoing session", async () => {
    const { session, access_token } = await signedIn();
    const ended = await signedIn("taro");
    assert.equal(await title(await confirm(await confirmation(await leave({}, ended.session)), ended.session)), "Signed out");
    const asked = await confirmation(await leave({}, session));
    const { request, binding, shown } = asked;
    const withoutShown = { request, binding, decision: "signout" };
    const complete = { ...withoutShown, shown };
    const otherBinding = { ...complete, request: "another" };
    const linked = async (form: client.Form, cookies: string): Promise<boolean> => {
      const response = await client.post(send, "/logout/confirm", form, { cookie: jar(asked.cookie, cookies) });
      assert.equal(response.status, 400);
      const html = await response.text();
      assert.ok(html.includes("The sign-out request is not valid."), html);
      return html.includes('href="/logout');
    };
    const unproven: [string, string][] = [
      ["no cookie", ""],
      ["another secret", `${sessionCookiePrefix}${parts(session).id}.${parts(ended.session).secret}`],
      ["an ended session", ended.session],
    ];
    const checked = async (label: string, form: client.Form): Promise<void> => {
      for (const [name, cookies] of unproven) assert.equal(await linked(form, cookies), false, `${label}, ${name}`);
      assert.equal(await linked(form, session), true, label);
    };
    await checked("without shown", withoutShown);
    await checked("another binding", otherBinding);
    assert.equal(await userinfoStatus(access_token), 200);
    now += 600_000;
    await checked("expired", complete);
    assert.equal(rowOf(session)?.["status"], "ongoing");
  });

  test("a refused answer has no link after the session of its cookie expired", async () => {
    const { session } = await signedIn();
    const { request, binding, shown, cookie } = await confirmation(await leave({}, session));
    now += 86_400_000;
    const form = { request, binding, shown, decision: "signout" };
    const response = await client.post(send, "/logout/confirm", form, { cookie: jar(cookie, session) });
    assert.equal(response.status, 400);
    assert.ok(!(await response.text()).includes('href="/logout'));
  });

  test("a refused request for a sign-out has no link to start again", async () => {
    const { session } = await signedIn();
    const response = await leave({ client_id: "other" }, session);
    assert.equal(response.status, 400);
    assert.ok(!(await response.text()).includes('href="/logout'));
  });

  test("a session that ended while the confirmation was open is not reported as signed out now", async () => {
    const { session } = await signedIn();
    const asked = await confirmation(await leave({}, session));
    const other = await confirmation(await leave({}, session));
    assert.equal(await title(await confirm(other, session)), "Signed out");
    const response = await confirm(asked, session);
    assert.equal(response.status, 200);
    assert.match(await response.text(), noSession);

    const removed = await signedIn();
    const open = await confirmation(await leave({}, removed.session));
    sql.all("DELETE FROM rows WHERE tbl = 'session'");
    assert.match(await (await confirm(open, removed.session)).text(), noSession);
  });

  test("a second press of the button finds no session to end", async () => {
    const { session } = await signedIn();
    const asked = await confirmation(await leave({}, session));
    assert.equal(await title(await confirm(asked, session)), "Signed out");
    assert.match(await (await confirm(asked, session)).text(), noSession);
  });

  test("the page without a session is the same whether a session remains elsewhere or not", async () => {
    const { session } = await signedIn();
    const cookies = ["", idOnly(session), `${idOnly(session)}.${"A".repeat(43)}`];
    const pages = async (): Promise<string[]> =>
      Promise.all(cookies.map(async (cookie) => (await leave({}, cookie)).text()));
    const remaining = await pages();
    assert.equal(rowOf(session)?.["status"], "ongoing");
    sql.all("DELETE FROM rows WHERE tbl = 'session'");
    const [first = "", ...others] = [...remaining, ...(await pages())];
    assert.match(first, noSession);
    for (const other of others) assert.equal(other, first);
  });

  test("a cancel after the session has ended elsewhere completes, and does not redirect", async () => {
    const { session, id_token } = await signedIn();
    const asked = await confirmation(await leave(full(id_token), session));
    const other = await confirmation(await leave(full(id_token), session));
    assert.equal((await confirm(other, session)).status, 303);
    for (let press = 0; press < 2; press++) {
      const response = await confirm(asked, session, "cancel");
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("location"), null);
      assert.match(await response.text(), noSession);
    }
    await assertRefused(await confirm(asked, session), "a sign-out after the cancel");
  });

  test("a second cancel completes when the session has expired since the first", async () => {
    const { session, id_token } = await signedIn();
    now += 86_000_000;
    const asked = await confirmation(await leave(full(id_token), session));
    assert.equal(await title(await confirm(asked, session, "cancel")), "Sign-out canceled");
    now += 500_000;
    const response = await confirm(asked, session, "cancel");
    assert.equal(response.headers.get("location"), null);
    assert.equal(await title(response), "Not signed in");
  });

  // Near the end of the 7 days, so that the session expires while its access token is still valid.
  const askedAtTheEnd = async () => {
    const { session } = await establish();
    for (let use = 0; use < 7; use++) {
      now += 86_000_000;
      assert.equal(await answered(session), "code");
    }
    now += 604_800_000 - 7 * 86_000_000 - 10_000;
    const pending = await reissued(session);
    const { access_token, id_token } = await tokens(pending.code, pending.verifier);
    const asked = await confirmation(await leave(full(id_token), session));
    now += 20_000;
    return { session, access_token, asked };
  };

  test("a sign-out confirmed after the session has expired still ends its tokens", async () => {
    const { session, access_token, asked } = await askedAtTheEnd();
    assert.equal(await userinfoStatus(access_token), 200);
    // The browser has dropped the session cookie, whose Max-Age ran out with the session.
    const response = await confirm(asked, "");
    assert.equal(response.status, 303);
    assert.equal(response.headers.get("location"), `${signedOutUri}?state=out-1`);
    assert.ok(
      response.headers.getSetCookie().includes(`${sessionCookiePrefix}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`),
    );
    assert.deepEqual(rowOf(session), { status: "ended", expires_at: second() + 660 });
    assert.equal(await userinfoStatus(access_token), 401);
    assert.equal((await confirm(asked, "")).headers.get("location"), `${signedOutUri}?state=out-1`);
  });

  test("a cancel after the session has expired ends no token", async () => {
    const { session, access_token, asked } = await askedAtTheEnd();
    assert.equal(await title(await confirm(asked, session, "cancel")), "Not signed in");
    assert.equal(rowOf(session)?.["status"], "ongoing");
    assert.equal(await userinfoStatus(access_token), 200);
  });

  test("a sign-out ends the session that was asked about, whatever the session cookie shows", async () => {
    const { session, access_token, asked } = await askedAtTheEnd();
    const other = `${idOnly(session)}.${"A".repeat(43)}`;
    assert.equal((await confirm(asked, other)).status, 303);
    assert.equal(rowOf(session)?.["status"], "ended");
    assert.equal(await userinfoStatus(access_token), 401);

    const hanako = await signedIn("hanako");
    const again = await confirmation(await leave(full(hanako.id_token), hanako.session));
    const taro = await signedIn("taro");
    sql.all(
      "UPDATE rows SET value = json_set(value, '$.expires_at', ?) WHERE tbl = 'session' AND key = ?",
      second(),
      digest(parts(taro.session).id),
    );
    assert.equal((await confirm(again, taro.session)).status, 303);
    assert.equal(rowOf(hanako.session)?.["status"], "ended");
    assert.equal(await userinfoStatus(hanako.access_token), 401);
    assert.equal(rowOf(taro.session)?.["status"], "ongoing");
    assert.equal(await userinfoStatus(taro.access_token), 200);
  });

  test("a sign-out ends a valid session whose cookie alone is gone", async () => {
    const { session, id_token, access_token } = await signedIn();
    const asked = await confirmation(await leave(full(id_token), session));
    const response = await confirm(asked, "");
    assert.equal(response.headers.get("location"), `${signedOutUri}?state=out-1`);
    assert.deepEqual(rowOf(session), { status: "ended", expires_at: second() + 660 });
    assert.equal(await userinfoStatus(access_token), 401);
  });

  test("another valid session is asked about again, and no session ends", async () => {
    const hanako = await signedIn("hanako");
    const asked = await confirmation(await leave(full(hanako.id_token), hanako.session));
    const taro = await signedIn("taro");
    const again = await askedAgain(asked, await confirm(asked, taro.session));
    assert.ok(again.html.includes("You are signed in as Taro."), again.html);
    for (const user of [hanako, taro]) {
      assert.equal(rowOf(user.session)?.["status"], "ongoing");
      assert.equal(await userinfoStatus(user.access_token), 200);
    }
    assert.equal((await confirm(again, taro.session)).status, 303);
    assert.equal(rowOf(taro.session)?.["status"], "ended");
    assert.equal(rowOf(hanako.session)?.["status"], "ongoing");
  });

  test("without the cookie or the binding of its request no session ends", async () => {
    const { session, access_token } = await signedIn();
    const asked = await confirmation(await leave({}, session));
    const other = await confirmation(await leave({}, session));
    for (const cookies of [session, ""]) {
      await assertRefused(await confirm({ ...asked, cookie: other.cookie }, cookies), "another cookie");
      await assertRefused(await confirm({ ...asked, cookie: "" }, cookies), "no cookie");
      await assertRefused(await confirm({ ...asked, binding: other.binding }, cookies), "another binding");
    }
    assert.equal(rowOf(session)?.["status"], "ongoing");
    assert.equal(await userinfoStatus(access_token), 200);
  });

  test("the answer needs the cookie and the binding of its request, and comes in time", async () => {
    const { session } = await signedIn();
    const asked = await confirmation(await leave({}, session));
    const other = await confirmation(await leave({}, session));
    await assertRefused(await confirm({ ...asked, cookie: other.cookie }, session), "another cookie");
    await assertRefused(await confirm({ ...asked, cookie: "" }, session), "no cookie");
    await assertRefused(await confirm({ ...asked, binding: other.binding }, session), "another binding");
    await assertRefused(await confirm({ ...asked, request: "unknown" }, session), "unknown request");
    await assertRefused(await confirm(asked, session, "other"), "unknown decision");
    assert.equal((await send("/logout/confirm", { headers: { cookie: session } })).status, 405);
    now += 600_000;
    await assertRefused(await confirm(asked, session), "late");
    assert.equal(rowOf(session)?.["status"], "ongoing");
  });

  test("a POST without the session cookie is asked for again by GET", async () => {
    const { id_token } = await signedIn();
    const response = await leave(full(id_token), "", "POST");
    assert.equal(response.status, 303);
    const target = client.location(response);
    assert.equal(`${target.origin}${target.pathname}`, `${issuer}/logout`);
    assert.deepEqual(Object.fromEntries(target.searchParams), full(id_token));
  });

  test("both languages, by ui_locales and by the browser", async () => {
    const { session } = await signedIn();
    const asked = await confirmation(await leave({ ui_locales: "ja" }, session));
    for (const text of [
      "<h1>ログアウトの確認</h1>",
      "花子 (Hanako) としてログインしています。IdP からログアウトしますか？",
      "ログアウトすると、発行済みのアクセストークンも使用できなくなります。",
      ">ログアウト</button>",
      ">キャンセル</button>",
    ]) {
      assert.ok(asked.html.includes(text), `${text}\n${asked.html}`);
    }
    const kept = await (await confirm(asked, session, "cancel")).text();
    assert.ok(kept.includes("<h1>ログアウトのキャンセル</h1><p>IdP にログインしたままです。</p>"), kept);
    const next = await confirmation(await leave({}, session));
    assert.equal(await title(await confirm(next, session)), "Signed out");
    const last = await signedIn();
    const ending = await confirmation(await leave({ ui_locales: "ja" }, last.session));
    const done = await (await confirm(ending, last.session)).text();
    assert.ok(done.includes("<h1>ログアウトの完了</h1><p>IdP からログアウトしました。</p>"), done);
    const none = await (await send("/logout", { headers: { "accept-language": "ja" } })).text();
    const text = "<h1>未ログイン</h1><p>このブラウザには、IdP にログイン中のセッションがありません。</p>";
    assert.ok(none.includes(text), none);
    const refused = await (await leave({ client_id: "other", ui_locales: "ja" })).text();
    assert.ok(refused.includes("ログアウトの要求が正しくありません。"), refused);
  });
});

describe("an old tab after a sign-out in another tab", () => {
  const signedOutElsewhere = async () => {
    const { started, session } = await signIn();
    const asked = await confirmation(await leave({}, session));
    assert.equal((await confirm(asked, session)).status, 200);
    assert.equal(rowOf(session)?.["status"], "ended");
    return { started, rows: stored("session") };
  };

  const countHashes = (): (() => number) => {
    let computed = 0;
    host = {
      ...host,
      derive: async (input) => {
        computed += 1;
        return hashing.derive(input);
      },
    };
    return () => computed;
  };

  const assertNeverHashed = async (started: client.Started): Promise<() => number> => {
    const computed = countHashes();
    const counted = stored("throttle");
    for (let sent = 0; sent < 6; sent++) {
      assert.equal((await client.login(send, started)).status, 400);
      assert.deepEqual(stored("throttle"), counted);
    }
    assert.equal(computed(), 0);
    return computed;
  };

  test("the same password sent again is refused before it is counted or hashed, and a new login works", async () => {
    const { started } = await signedOutElsewhere();
    const computed = await assertNeverHashed(started);
    const fresh = await client.start(send, { prompt: "login" });
    assert.equal((await client.login(send, fresh)).status, 200);
    assert.equal(computed(), 1);
  });

  test("the same password is refused before it is counted or hashed once the session has no row", async () => {
    const { started } = await signIn();
    sql.all("DELETE FROM rows WHERE tbl = 'session'");
    await assertNeverHashed(started);
  });

  test("the same password is still accepted and hashed once the session has only expired", async () => {
    const { started, session } = await signIn();
    sql.all("UPDATE rows SET value = json_set(value, '$.used_at', ?) WHERE tbl = 'session'", second() - 86_401);
    assert.equal(await answered(session), "Sign in");
    const computed = countHashes();
    assert.equal((await client.login(send, started)).status, 200);
    assert.equal(computed(), 1);
  });

  test("the same password sent again opens no session", async () => {
    const { started, rows } = await signedOutElsewhere();
    const repeated = await client.login(send, started);
    assert.equal(repeated.status, 400);
    assert.equal(sessionSet(repeated), undefined);
    assert.deepEqual(stored("session"), rows);
  });

  for (const decision of ["allow", "deny"]) {
    test(`${decision} on the old consent screen and the same password after it open no session`, async () => {
      const { started, rows } = await signedOutElsewhere();
      const logins = stored("login");
      assert.equal((await client.consent(send, started, decision, started.cookie)).status, 400);
      assert.deepEqual(stored("login"), logins);
      assert.equal((await client.login(send, started)).status, 400);
      assert.deepEqual(stored("session"), rows);
      assert.deepEqual(stored("code"), []);
    });
  }
});

describe("the other session of two sign-ins at the same time, after a sign-out", () => {
  const signedOutOfOne = async () => {
    const other = await signIn();
    const kept = await signIn();
    const asked = await confirmation(await leave({}, kept.session));
    assert.equal((await confirm(asked, kept.session)).status, 200);
    assert.equal(rowOf(kept.session)?.["status"], "ended");
    assert.equal(rowOf(other.session)?.["status"], "ongoing");
    return other;
  };

  test("the same password sent again returns the Cookie of the session", async () => {
    const other = await signedOutOfOne();
    const repeated = await client.login(send, other.started);
    assert.equal(repeated.status, 200);
    const session = client.sessionCookie(repeated);
    assert.equal(parts(session).id, parts(other.session).id);
    assert.equal(await answered(session), "Allow access");
  });

  test("the same password sent again after the consent was allowed opens a new session", async () => {
    const other = await signedOutOfOne();
    assert.equal(await title(await client.consent(send, other.started, "allow", other.started.cookie)), "Sign in");
    const repeated = await client.login(send, other.started);
    assert.equal(repeated.status, 200);
    const session = client.sessionCookie(repeated);
    assert.notEqual(parts(session).id, parts(other.session).id);
    assert.equal(rowOf(other.session)?.["status"], "ended");
    assert.equal(rowOf(session)?.["status"], "ongoing");
  });
});

describe("a sign-in that was sent twice", () => {
  const twice = async (previous?: string) => {
    const started = await client.start(send, { prompt: "login" });
    const cookies = jar(started.cookie, previous);
    const first = await client.login(send, started, "hanako", cookies);
    const repeated = await client.login(send, started, "hanako", cookies);
    assert.equal(first.status, 200);
    assert.equal(repeated.status, 200);
    assert.equal(await title(repeated), "Allow access");
    return { started, first: client.sessionCookie(first), repeated: client.sessionCookie(repeated) };
  };

  const ongoing = (): Row[] => stored("session").filter((row) => row.value["status"] === "ongoing");

  const assertOne = async (first: string, repeated: string, started: client.Started): Promise<void> => {
    assert.equal(ongoing().length, 1);
    assert.equal(parts(repeated).id, parts(first).id);
    assert.notEqual(parts(repeated).secret, parts(first).secret);
    assert.equal(await answered(first), "Sign in");
    assert.equal(await answered(repeated), "Allow access");
    assert.equal((await client.consent(send, started, "allow", jar(started.cookie, repeated))).status, 303);
  };

  test("with no session before", async () => {
    const { started, first, repeated } = await twice();
    await assertOne(first, repeated, started);
  });

  test("at the same time, and the last answer finishes", async () => {
    const started = await client.start(send, { prompt: "login" });
    const answers = await Promise.all([1, 2].map(() => client.login(send, started)));
    assert.deepEqual(answers.map((answer) => answer.status), [200, 200]);
    assert.equal(ongoing().length, 1);
    const cookies = answers.map((answer) => jar(started.cookie, client.sessionCookie(answer)));
    const valid = await Promise.all(cookies.map((cookie) => answered(cookie)));
    assert.deepEqual([...valid].sort(), ["Allow access", "Sign in"]);
    const last = cookies[valid.indexOf("Allow access")] ?? "";
    assert.ok(client.location(await client.consent(send, started, "allow", last)).searchParams.has("code"));
  });

  test("with a session of the same user before", async () => {
    const before = await establish("hanako");
    const { started, first, repeated } = await twice(before.session);
    assert.equal(parts(first).id, parts(before.session).id);
    await assertOne(first, repeated, started);
  });

  test("with a session of another user before", async () => {
    const before = await establish("taro");
    const { started, first, repeated } = await twice(before.session);
    await assertOne(first, repeated, started);
    assert.equal(rowOf(before.session)?.["status"], "ended");
  });

  test("with the cookie of the first answer", async () => {
    const started = await client.start(send, { prompt: "login" });
    const first = client.sessionCookie(await client.login(send, started));
    const repeated = client.sessionCookie(await client.login(send, started, "hanako", jar(started.cookie, first)));
    await assertOne(first, repeated, started);
  });

  test("the first of two tabs sent again ends the session that the second opened", async () => {
    const one = await client.start(send, { prompt: "login" });
    const two = await client.start(send, { prompt: "login" });
    const first = client.sessionCookie(await client.login(send, one));
    const second = client.sessionCookie(await client.login(send, two));
    const repeated = client.sessionCookie(await client.login(send, one, "hanako", jar(one.cookie, second)));
    assert.equal(rowOf(second)?.["status"], "ended");
    assert.equal(await answered(second), "Sign in");
    assert.equal(ongoing().length, 1);
    assert.equal(parts(repeated).id, parts(first).id);
    assert.equal(await answered(repeated), "Allow access");
  });

  test("a tab sent back from its consent screen ends the session that it had opened", async () => {
    const started = await client.start(send, { prompt: "login" });
    const first = client.sessionCookie(await client.login(send, started));
    const back = await client.consent(send, started, "allow", started.cookie);
    assert.equal(await title(back), "Sign in");
    const again = client.sessionCookie(await client.login(send, started));
    assert.equal(rowOf(first)?.["status"], "ended");
    assert.equal(await answered(first), "Sign in");
    assert.equal(ongoing().length, 1);
    assert.equal(await answered(again), "Allow access");
  });

  test("a sign-in with the cookie of an expired session opens another and ends it", async () => {
    const before = await establish("hanako");
    now += 86_410_000;
    const { session } = await signIn("hanako", before.session);
    assert.notEqual(parts(session).id, parts(before.session).id);
    assert.equal(rowOf(before.session)?.["status"], "ended");
    assert.equal(ongoing().length, 1);
    assert.equal(await answered(session), "Allow access");
  });

  test("a sign-in with the cookie of an expired session refuses the code and the token of that session", async () => {
    const before = await establish("hanako");
    for (let use = 0; use < 7; use++) {
      now += 86_000_000;
      assert.equal(await answered(before.session), "code");
    }
    now += 604_800_000 - 7 * 86_000_000 - 10_000;
    const issued = await reissued(before.session);
    const { access_token } = await tokens(issued.code, issued.verifier);
    const control = await reissued(before.session);
    const pending = await reissued(before.session);
    now += 20_000;
    assert.equal(await answered(before.session), "Sign in");
    assert.equal(rowOf(before.session)?.["status"], "ongoing");
    await tokens(control.code, control.verifier);
    assert.equal(await userinfoStatus(access_token), 200);

    const after = await establish("hanako", before.session);
    assert.notEqual(parts(after.session).id, parts(before.session).id);
    assert.deepEqual(rowOf(before.session), { status: "ended", expires_at: second() + 660 });
    const codes = stored("code");
    const response = await exchanged(pending.code, pending.verifier);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "invalid_grant" });
    assert.deepEqual(stored("code"), codes);
    const row = codes.find(({ key }) => key === digest(pending.code))?.value;
    assert.ok(row !== undefined && row["token_key"] === undefined);
    assert.equal(await userinfoStatus(access_token), 401);

    const fresh = await tokens(after.code, after.verifier);
    assert.equal(await userinfoStatus(fresh.access_token), 200);
  });

  test("sent again, it keeps when the session was last used and what it consented to", async () => {
    const started = await client.start(send, { prompt: "login" });
    const first = client.sessionCookie(await client.login(send, started));
    const { verifier, challenge } = client.pkce();
    const path = client.authorizePath({ ...client.authorizationRequest(challenge), prompt: "consent" });
    const other = await client.startedBy(await send(path, { headers: { cookie: first } }), verifier);
    assert.equal((await client.consent(send, other, "allow", jar(other.cookie, first))).status, 303);
    const { secret: before, ...kept } = rowOf(first) ?? {};
    now += 60_000;
    const repeated = client.sessionCookie(await client.login(send, started, "hanako", jar(started.cookie, first)));
    const { secret: after, ...still } = rowOf(repeated) ?? {};
    assert.deepEqual(still, kept);
    assert.deepEqual(kept["clients"], [client.clientId]);
    assert.notEqual(after, before);
    assert.equal(await answered(first), "Sign in");
    assert.equal(await answered(repeated), "code");
  });

  test("needs the same user and the right password, and is counted", async () => {
    const started = await client.start(send, { prompt: "login" });
    await client.login(send, started);
    const before = stored("session");
    assert.equal((await client.login(send, started, "taro")).status, 400);
    assert.equal((await client.login(send, started, "hanako", started.cookie, "wrong")).status, 400);
    assert.deepEqual(stored("session"), before);
    const counted = sql
      .all("SELECT value FROM rows WHERE tbl = 'throttle' ORDER BY rowid")
      .map((row) => JSON.parse(String(row["value"])).attempts as number);
    assert.equal(counted[0], 3);
  });
});
