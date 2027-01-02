import assert from "node:assert/strict";
import { createHash, createPrivateKey, generateKeyPairSync, sign as rsaSign, type KeyObject } from "node:crypto";
import { beforeEach, describe, test } from "node:test";
import { handleClient, type Context } from "../worker/app/client/app.ts";
import { sessionCookiePrefix } from "../worker/app/cookies.ts";
import { browserOf, codeOf, loginOf, SecretDigest, sessionOf, timeOf } from "../worker/app/provider/domain/brand.ts";
import { Login } from "../worker/app/provider/domain/login.ts";
import { decideLogin, writesOf } from "../worker/app/provider/domain/login-rule.ts";
import {
  Session,
  type EndedSession,
  type RunningSession,
  type UnreadableSession,
} from "../worker/app/provider/domain/session.ts";
import { gateSignIn } from "../worker/app/provider/domain/sign-in.ts";
import { loadSetup, readClientSecret, type Setup } from "../worker/plugins/keys.ts";
import { enter } from "../worker/app/entry.ts";
import { handle, type Host } from "../worker/app/provider/provider.ts";
import { createSchema, deleteExpired, maximumRows, type Sql } from "../worker/plugins/store.ts";
import { Browser, signInWith, type Page } from "./browser.ts";
import * as client from "./client.ts";
import { clientStore, core, database, hashing } from "./harness.ts";

const issuer = "https://op.example";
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

const stored = (table: string): { key: string; value: Record<string, unknown> }[] =>
  sql
    .all("SELECT key, value FROM rows WHERE tbl = ? ORDER BY rowid", table)
    .map((row) => ({ key: String(row["key"]), value: JSON.parse(String(row["value"])) as Record<string, unknown> }));

const rows = (table: string): number => stored(table).length;

const statuses = (): unknown[] => stored("session").map((row) => row.value["status"]);

const jar = (...cookies: (string | undefined)[]): string => cookies.filter((cookie) => cookie !== undefined).join("; ");

type Asked = { response: Response; verifier: string };

const ask = async (extra: Record<string, string> = {}, cookies?: string): Promise<Asked> => {
  const { verifier, challenge } = client.pkce();
  const response = await send(client.authorizePath({ ...client.authorizationRequest(challenge), ...extra }), {
    redirect: "manual",
    headers: cookies === undefined ? {} : { cookie: cookies },
  });
  return { response, verifier };
};

const outcome = async (response: Response): Promise<string> => {
  if (response.status === 303) {
    const target = client.location(response);
    assert.equal(`${target.origin}${target.pathname}`, client.redirectUri);
    assert.equal(target.searchParams.get("state"), "state-1");
    assert.equal(target.searchParams.get("iss"), issuer);
    return target.searchParams.get("error") ?? (target.searchParams.get("code") === null ? "nothing" : "code");
  }
  assert.equal(response.status, 200);
  const title = /<h1>([^<]*)<\/h1>/.exec(await response.clone().text())?.[1];
  return title === "Sign in" ? "sign-in" : title === "Allow access" ? "consent" : `${title}`;
};

const answered = async (extra: Record<string, string> = {}, cookies?: string): Promise<string> =>
  outcome((await ask(extra, cookies)).response);

const opened = async (extra: Record<string, string> = {}, cookies?: string): Promise<client.Started> => {
  const { response, verifier } = await ask(extra, cookies);
  return client.startedBy(response, verifier);
};

const signIn = async (user = "hanako", previous?: string, extra: Record<string, string> = {}) => {
  const started = await opened({ prompt: "login", ...extra }, previous);
  const response = await client.login(send, started, user, jar(started.cookie, previous));
  assert.equal(response.status, 200);
  return { started, session: client.sessionCookie(response) };
};

const establish = async (user = "hanako", previous?: string) => {
  const { started, session } = await signIn(user, previous);
  const target = client.location(await client.consent(send, started, "allow", jar(started.cookie, session)));
  return { session, code: target.searchParams.get("code") ?? "", verifier: started.verifier };
};

const tokenFor = async (code: string, verifier: string): Promise<string> => {
  const response = await client.exchange(send, readClientSecret(sql), client.tokenRequest(code, verifier));
  assert.equal(response.status, 200);
  return ((await response.json()) as { id_token: string }).id_token;
};

const claims = (token: string): Record<string, unknown> =>
  JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString()) as Record<string, unknown>;

const codeClaims = async (response: Response, verifier: string): Promise<Record<string, unknown>> =>
  claims(await tokenFor(client.location(response).searchParams.get("code") ?? "", verifier));

describe("the sign-in with a user name and a password", () => {
  test("the screen names the demo users and has two fields", async () => {
    const { html } = await opened();
    for (const user of ["hanako", "taro"]) {
      assert.ok(html.includes(`<tr><td><code>${user}</code></td><td><code>lyren-${user}</code></td></tr>`), html);
    }
    assert.ok(
      html.includes(
        '<label class="ly-field">User name<input type="text" name="username" autocomplete="username" required autocapitalize="off" spellcheck="false"></label>',
      ),
      html,
    );
    assert.ok(
      html.includes(
        '<label class="ly-field">Password<input type="password" name="password" autocomplete="current-password" required autocapitalize="off" spellcheck="false"></label>',
      ),
      html,
    );
    for (const part of ["aria-describedby", "aria-invalid", "placeholder", 'role="status"']) {
      assert.ok(!html.includes(part), part);
    }
  });

  test("each demo user signs in with their own password", async () => {
    for (const user of ["hanako", "taro"]) {
      const { code, verifier } = await establish(user);
      assert.equal(claims(await tokenFor(code, verifier))["sub"], user);
    }
  });

  test("a wrong password, an unknown name and empty fields show the screen again", async () => {
    const started = await opened();
    const before = stored("login");
    const attempts: [string, string][] = [
      ["hanako", "lyren-taro"],
      ["hanako", "lyren-hanako "],
      ["hanako", "LYREN-HANAKO"],
      ["Hanako", "lyren-hanako"],
      ["mallory", "lyren-hanako"],
      ["", ""],
      ["hanako", ""],
      ["", "lyren-hanako"],
    ];
    for (const [user, password] of attempts) {
      const response = await client.login(send, started, user, started.cookie, password);
      assert.equal(response.status, 200, `${user} ${password}`);
      assert.equal(response.headers.get("set-cookie"), null);
      assert.equal(response.headers.get("location"), null);
      const html = await response.text();
      assert.ok(
        html.includes('<span role="status" id="password-hint">The user name or the password is not correct.</span>'),
        html,
      );
      assert.equal(html.match(/aria-describedby="password-hint" aria-invalid="true"/g)?.length, 2);
      assert.equal(html.includes(`value="${user}"`), user !== "");
      assert.ok(!/<input type="password"[^>]* value=/.test(html), html);
      assert.ok(html.includes(`name="request" value="${started.request}"`), html);
    }
    assert.deepEqual(stored("login"), before);
    assert.equal(rows("session"), 0);

    const bare = { request: started.request, binding: started.binding };
    assert.equal((await client.post(send, "/login", bare, { cookie: started.cookie })).status, 200);
    const twice: [string, string][] = [...Object.entries(bare), ["username", "hanako"], ["username", "taro"]];
    assert.equal((await client.post(send, "/login", twice, { cookie: started.cookie })).status, 400);
    assert.equal(await outcome(await client.login(send, started)), "consent");
  });

  test("the name that is put back is escaped, and a long one is left out", async () => {
    const started = await opened();
    const hostile = `"><script>'&`;
    const response = await client.login(send, started, hostile, started.cookie, "p-marker");
    const html = await response.text();
    assert.ok(html.includes('value="&quot;&gt;&lt;script&gt;&#39;&amp;"'), html);
    assert.ok(!html.includes("<script>"), html);
    assert.ok(!html.includes("p-marker"), html);

    const longest = await client.login(send, started, '"'.repeat(256), started.cookie, "x");
    assert.ok((await longest.text()).includes(`value="${"&quot;".repeat(256)}"`));
    for (const long of ["a".repeat(257), '"'.repeat(5000), "\u0001".repeat(5000)]) {
      const over = await client.login(send, started, long, started.cookie, "x");
      assert.equal(over.status, 200);
      assert.ok(!/<input type="text"[^>]* value=/.test(await over.text()));
    }
  });

  test("a wrong password does not open what another browser or a late request may not", async () => {
    const mine = await opened();
    const other = await opened();
    assert.equal((await client.login(send, mine, "hanako", other.cookie, "x")).status, 400);
    assert.equal((await client.login(send, mine, "hanako", "", "x")).status, 400);
    now += 600_000;
    assert.equal((await client.login(send, mine, "hanako", mine.cookie, "x")).status, 400);
  });

  test("a login row of the version before can still be answered", async () => {
    const started = await opened();
    const { expected: _, ...without } = stored("login")[0]?.value ?? {};
    sql.all("UPDATE rows SET value = ? WHERE tbl = 'login'", JSON.stringify(without));
    assert.equal(await outcome(await client.login(send, started)), "consent");
    assert.equal((await client.consent(send, started)).status, 303);
  });
});

describe("the session", () => {
  test("its cookie and its row", async () => {
    const started = await opened();
    const response = await client.login(send, started);
    assert.match(
      response.headers.get("set-cookie") ?? "",
      /^__Host-lyren_session=[\w-]{43}\.[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400$/,
    );
    const [row] = stored("session");
    const [id = "", secret = ""] = client.sessionCookie(response).slice(sessionCookiePrefix.length).split(".");
    const digest = (value: string): string => createHash("sha256").update(value).digest("base64url");
    assert.deepEqual(row?.value, {
      status: "ongoing",
      subject: "hanako",
      auth_time: second(),
      used_at: second(),
      expires_at: second() + 604_800,
      clients: [],
      secret: digest(secret),
    });
    assert.equal(row?.key, digest(id));
    const everything = JSON.stringify(sql.all("SELECT key, value FROM rows"));
    assert.ok(!everything.includes(id) && !everything.includes(secret));
  });

  test("a session with consent gets a code with no screen, and keeps its auth_time", async () => {
    const { session } = await establish();
    const signedInAt = second();
    const kept = stored("session");
    const logins = rows("login");
    for (const pass of [1, 2]) {
      // Within the ten minutes of a login row, so that none is swept away.
      now += 100_000;
      const { response, verifier } = await ask({}, session);
      assert.equal(await outcome(response), "code", `${pass}`);
      assert.equal(response.headers.get("set-cookie"), `${session}${attributes(86_400)}`);
      const token = await codeClaims(response, verifier);
      assert.equal(token["auth_time"], signedInAt);
      assert.equal(token["sub"], "hanako");
      assert.equal(token["nonce"], "nonce-1");
    }
    const [used] = stored("session");
    assert.deepEqual(used, { ...kept[0], value: { ...kept[0]?.value, used_at: second() } });
    assert.equal(rows("login"), logins);
  });

  const attributes = (lifetime: number): string =>
    `; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${lifetime}`;

  const keptUntil = (): unknown => sql.all("SELECT expires_at FROM rows WHERE tbl = 'session'")[0]?.["expires_at"];

  test("it ends a day after its last use", async () => {
    const { session } = await establish();
    for (let use = 0; use < 2; use++) {
      now += 86_399_000;
      const { response } = await ask({}, session);
      assert.equal(await outcome(response), "code");
      assert.equal(response.headers.get("set-cookie"), `${session}${attributes(86_400)}`);
      assert.equal(keptUntil(), second() + 86_400 + 660);
    }
    now += 86_400_000;
    assert.equal(await answered({}, session), "sign-in");
    assert.equal(await answered({ prompt: "none" }, session), "login_required");
    deleteExpired(sql, second());
    assert.equal(rows("session"), 1);
    deleteExpired(sql, second() + 660);
    assert.equal(rows("session"), 0);
  });

  test("it ends seven days after the sign-in, however often it is used", async () => {
    const { session } = await establish();
    const signedInAt = second();
    let last: Response | undefined;
    for (let use = 0; use < 7; use++) {
      now += 86_000_000;
      last = (await ask({}, session)).response;
      assert.equal(await outcome(last), "code");
    }
    assert.equal(last?.headers.get("set-cookie"), `${session}${attributes(2_800)}`);
    assert.equal(keptUntil(), signedInAt + 604_800 + 660);
    now += 2_799_000;
    assert.equal(await answered({}, session), "code");
    now += 1_000;
    assert.equal(await answered({}, session), "sign-in");
  });

  test("a request that does not use it does not renew it", async () => {
    const { session } = await signIn();
    const before = stored("session");
    now += 60_000;
    for (const prompt of ["none", "login"]) {
      const { response } = await ask({ prompt }, session);
      assert.ok(!response.headers.getSetCookie().some((cookie) => cookie.startsWith(sessionCookiePrefix)));
    }
    assert.deepEqual(stored("session"), before);
  });

  test("a consent screen for a session keeps the auth_time of the session", async () => {
    const { session } = await signIn();
    const signedInAt = second();
    now += 60_000;
    assert.equal(await answered({ prompt: "none" }, session), "consent_required");
    const started = await opened({}, session);
    assert.match(started.html, /Signed in as Hanako/);
    const [login, renewed] = started.page.headers.getSetCookie();
    assert.match(login ?? "", /^__Host-lyren_login_[\w-]{16}=[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=600$/);
    assert.equal(renewed, `${session}${attributes(86_400)}`);
    const allowed = await client.consent(send, started, "allow", jar(started.cookie, session));
    assert.equal((await codeClaims(allowed, started.verifier))["auth_time"], signedInAt);
    assert.equal(await answered({}, session), "code");
  });

  test("each sign-in has a value of its own and ends the session before it", async () => {
    const first = await establish();
    const other = await establish("hanako");
    assert.notEqual(other.session, first.session);
    assert.deepEqual(statuses(), ["ongoing", "ongoing"]);
    const third = await establish("taro", first.session);
    assert.notEqual(third.session, first.session);
    assert.deepEqual(statuses(), ["ended", "ongoing", "ongoing"]);
    assert.equal(await answered({}, first.session), "sign-in");
    assert.equal(await answered({ prompt: "none" }, first.session), "login_required");
    assert.equal(await answered({}, other.session), "code");
    assert.equal(await answered({}, third.session), "code");
  });

  test("a wrong password leaves the session that the browser had", async () => {
    const { session } = await establish();
    const started = await opened({ prompt: "login" }, session);
    await client.login(send, started, "taro", jar(started.cookie, session), "wrong");
    assert.equal(await answered({}, session), "code");
  });

  test("a forged, doubled or longer named cookie is no session", async () => {
    const { session } = await establish();
    const forged = `${sessionCookiePrefix}${"A".repeat(43)}`;
    for (const cookies of [forged, `${session}; ${forged}`, `${forged}; ${session}`, `${session}; ${session}`]) {
      assert.equal(await answered({}, cookies), "sign-in", cookies);
    }
    const renamed = session.replace("__Host-lyren_session=", "__Host-lyren_sessions=");
    assert.equal(await answered({}, renamed), "sign-in");
    assert.equal(await answered({}, `${sessionCookiePrefix}`), "sign-in");
    assert.equal(await answered({}, `other=1; ${session}`), "code");
  });

  test("a row that cannot be read is no session", async () => {
    const { session } = await establish();
    for (const value of ['{"status":"ongoing"}', '{"status":"other","expires_at":9999999999}', "{}", "[]"]) {
      sql.all("UPDATE rows SET value = ? WHERE tbl = 'session'", value);
      assert.equal(await answered({}, session), "sign-in", value);
    }
  });

  test("a full table of sessions refuses the sign-in and writes nothing", async () => {
    const started = await opened();
    const before = stored("login");
    host = { ...host, maximumRows: { ...maximumRows, session: 0 } };
    assert.equal((await client.login(send, started)).status, 503);
    assert.deepEqual(stored("login"), before);
    assert.equal(rows("session"), 0);
    host = { ...host, maximumRows };
    assert.equal((await client.login(send, started)).status, 200);
  });
});

describe("the consent that a session keeps", () => {
  test("it belongs to one session, and a new sign-in asks again", async () => {
    const first = await establish();
    assert.deepEqual(stored("session")[0]?.value["clients"], [client.clientId]);
    const { started, session } = await signIn("hanako", first.session);
    assert.equal(await answered({}, session), "consent");
    assert.equal((await client.consent(send, started, "allow", jar(started.cookie, session))).status, 303);
    assert.equal(await answered({}, session), "code");
    const elsewhere = await signIn("hanako");
    assert.equal(await answered({}, elsewhere.session), "consent");
  });

  test("a refusal is not kept", async () => {
    const { started, session } = await signIn();
    const denied = await client.consent(send, started, "deny", jar(started.cookie, session));
    assert.equal(await outcome(denied), "access_denied");
    assert.deepEqual(stored("session")[0]?.value["clients"], []);
    assert.equal(await answered({}, session), "consent");
  });

  test("allowing it twice keeps the client once", async () => {
    const { session } = await establish();
    const started = await opened({ prompt: "consent" }, session);
    await client.consent(send, started, "allow", jar(started.cookie, session));
    assert.deepEqual(stored("session")[0]?.value["clients"], [client.clientId]);
  });

});

describe("consent after the session has changed", () => {
  const signInAgain = async (response: Response, started: client.Started): Promise<void> => {
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("location"), null);
    assert.equal(response.headers.get("set-cookie"), null);
    const html = await response.text();
    assert.match(html, /<h1>Sign in<\/h1>/);
    assert.ok(html.includes(`name="request" value="${started.request}"`), html);
    assert.ok(!html.includes("aria-invalid"), html);
    const key = createHash("sha256").update(started.request).digest("base64url");
    assert.equal(stored("login").find((row) => row.key === key)?.value["progress"], "awaiting_user");
    assert.equal(rows("code"), 0);
  };

  const refused = async (started: client.Started, session: string): Promise<void> => {
    const cookies = jar(started.cookie, session);
    const before = ["login", "session"].map(stored);
    for (const decision of ["allow", "deny"]) {
      assert.equal((await client.consent(send, started, decision, cookies)).status, 400);
    }
    for (const user of ["hanako", "taro"]) {
      assert.equal((await client.login(send, started, user, cookies)).status, 400);
    }
    assert.deepEqual(["login", "session"].map(stored), before);
    assert.equal(rows("code"), 0);
  };

  const finishAs = async (user: string, started: client.Started, cookies: string): Promise<string> => {
    const response = await client.login(send, started, user, jar(started.cookie, cookies));
    const renewed = client.sessionCookie(response);
    const allowed = await client.consent(send, started, "allow", jar(started.cookie, renewed));
    return String((await codeClaims(allowed, started.verifier))["sub"]);
  };

  test("a tab left behind by another user issues no code", async () => {
    const left = await signIn("hanako");
    const taro = await signIn("taro", left.session);
    await refused(left.started, taro.session);
    assert.deepEqual(statuses(), ["ended", "ongoing"]);
    assert.deepEqual(stored("session")[1]?.value["clients"], []);
    assert.equal(await answered({}, taro.session), "consent");
  });

  test("a session that has ended, as by a sign-out, issues no code", async () => {
    const { started, session } = await signIn();
    sql.all(
      "UPDATE rows SET value = ? WHERE tbl = 'session'",
      JSON.stringify({ status: "ended", expires_at: second() + 3600 }),
    );
    await refused(started, session);
  });

  test("the code carries the auth_time of the session that is running", async () => {
    const left = await signIn("hanako");
    now += 60_000;
    const later = await signIn("hanako", left.session);
    const allowed = await client.consent(send, left.started, "allow", jar(left.started.cookie, later.session));
    assert.equal((await codeClaims(allowed, left.started.verifier))["auth_time"], second());
  });

  test("a session that has expired issues no code", async () => {
    const first = await signIn();
    now += 3_000_000;
    const started = await opened({}, first.session);
    assert.match(started.html, /Signed in as Hanako/);
    now += 600_000 - 1_000;
    sql.all(
      "UPDATE rows SET value = json_set(value, '$.expires_at', ?) WHERE tbl = 'session'",
      second(),
    );
    await signInAgain(await client.consent(send, started, "allow", jar(started.cookie, first.session)), started);
  });

  test("without the session cookie, or with an unknown one, no code is issued", async () => {
    for (const other of [undefined, `${sessionCookiePrefix}unknown`]) {
      const { started } = await signIn();
      await signInAgain(await client.consent(send, started, "allow", jar(started.cookie, other)), started);
    }
    const { started, session } = await signIn();
    await signInAgain(await client.consent(send, started, "allow", started.cookie), started);
    assert.equal(await finishAs("hanako", started, session), "hanako");
  });

  const earlierAndLater = async () => {
    const earlier = await signIn("hanako");
    const later = await signIn("hanako");
    return { earlier, later };
  };

  const sessionRows = (): { value: unknown; expires_at: unknown }[] =>
    sql
      .all("SELECT value, expires_at FROM rows WHERE tbl = 'session' ORDER BY rowid")
      .map((row) => ({ value: JSON.parse(String(row["value"])), expires_at: row["expires_at"] }));

  for (const [decision, answer] of [["allow", "code"], ["deny", "access_denied"]] as const) {
    const answerWith = (started: client.Started, session: string): Promise<Response> =>
      client.consent(send, started, decision, jar(started.cookie, session));

    test(`${decision} ends the session that the login opened before, if it is still running`, async () => {
      const { earlier, later } = await earlierAndLater();
      assert.equal(await outcome(await answerWith(earlier.started, later.session)), answer);
      assert.deepEqual(statuses(), ["ended", "ongoing"]);
      assert.deepEqual(stored("session")[0]?.value, { status: "ended", expires_at: second() + 660 });
      assert.equal(await answered({}, earlier.session), "sign-in");
    });

    test(`${decision} is refused once the session that the login opened has ended`, async () => {
      const { earlier, later } = await earlierAndLater();
      const key = stored("session")[0]?.key ?? "";
      const ended = JSON.stringify({ status: "ended", expires_at: second() + 100 });
      sql.all("UPDATE rows SET value = ?, expires_at = ? WHERE tbl = 'session' AND key = ?", ended, second() + 100, key);
      const before = sessionRows();
      now += 10_000;
      assert.equal((await answerWith(earlier.started, later.session)).status, 400);
      assert.deepEqual(sessionRows(), before);
    });

    test(`${decision} is refused once the session that the login opened has no row`, async () => {
      const { earlier, later } = await earlierAndLater();
      const key = stored("session")[0]?.key ?? "";
      sql.all("DELETE FROM rows WHERE tbl = 'session' AND key = ?", key);
      assert.equal((await answerWith(earlier.started, later.session)).status, 400);
      assert.equal(rows("session"), 1);
      assert.ok(stored("session").every((row) => row.key !== key));
    });
  }

  test("a refusal without the session cookie ends no session", async () => {
    const { earlier } = await earlierAndLater();
    const denied = await client.consent(send, earlier.started, "deny", earlier.started.cookie);
    assert.equal(await outcome(denied), "access_denied");
    assert.deepEqual(statuses(), ["ongoing", "ongoing"]);
  });

  test("a refusal needs no session", async () => {
    const { started } = await signIn();
    const denied = await client.consent(send, started, "deny", started.cookie);
    assert.equal(await outcome(denied), "access_denied");
  });

  test("the user of the hint is still expected at the sign-in that comes back", async () => {
    const { session, code, verifier } = await establish("hanako");
    const hint = await tokenFor(code, verifier);
    const started = await opened({ id_token_hint: hint, prompt: "consent" }, session);
    assert.match(started.html, /Signed in as Hanako/);
    assert.equal((await client.consent(send, started, "allow", started.cookie)).status, 200);
    assert.equal(await outcome(await client.login(send, started, "taro")), "login_required");
  });
});

describe("two tabs of one browser", () => {
  test("the second sign-in of the same user keeps the row, and both finish", async () => {
    const first = await opened();
    const other = await opened();
    const cookies = jar(first.cookie, other.cookie);
    const one = client.sessionCookie(await client.login(send, first, "hanako", cookies));
    const two = client.sessionCookie(await client.login(send, other, "hanako", jar(cookies, one)));
    assert.deepEqual(statuses(), ["ongoing"]);
    assert.equal(await answered({}, one), "sign-in");
    // The same user is signed in, so the tab that came first can still finish.
    assert.equal(await outcome(await client.consent(send, first, "allow", jar(cookies, two))), "code");
    assert.equal(await answered({}, two), "code");
    assert.equal(await outcome(await client.consent(send, other, "allow", jar(cookies, two))), "code");
  });

  test("the tab of the user before gets no code, and that of the present user does", async () => {
    const first = await opened();
    const other = await opened();
    const cookies = jar(first.cookie, other.cookie);
    const one = client.sessionCookie(await client.login(send, first, "hanako", cookies));
    const two = client.sessionCookie(await client.login(send, other, "taro", jar(cookies, one)));
    assert.equal((await client.consent(send, first, "allow", jar(cookies, two))).status, 400);
    assert.equal(rows("code"), 0);
    assert.equal(await answered({}, two), "consent");
    const allowed = await client.consent(send, other, "allow", jar(cookies, two));
    assert.equal((await codeClaims(allowed, other.verifier))["sub"], "taro");
  });

  test("sign-ins at the same time both succeed", async () => {
    const before = await establish();
    const tabs = await Promise.all([opened({ prompt: "login" }), opened({ prompt: "login" })]);
    const responses = await Promise.all(
      tabs.map((tab) => client.login(send, tab, "hanako", jar(tab.cookie, before.session))),
    );
    const sessions = responses.map(client.sessionCookie);
    assert.notEqual(sessions[0], sessions[1]);
    for (const session of sessions) assert.equal(await answered({}, session), "consent");
    assert.equal(await answered({}, before.session), "sign-in");
  });
});

describe("prompt", () => {
  test("its values with a session that has consent", async () => {
    const { session } = await establish();
    const cases: [string, string][] = [
      ["none", "code"],
      ["login", "sign-in"],
      ["select_account", "sign-in"],
      ["consent", "consent"],
      ["login consent", "sign-in"],
      ["consent select_account", "sign-in"],
      ["other", "code"],
      ["create other", "code"],
      ["Login", "code"],
      ["", "code"],
      ["none login", "invalid_request"],
      ["consent none", "invalid_request"],
      ["none select_account", "invalid_request"],
      ["none other", "invalid_request"],
      ["none none", "invalid_request"],
      [" none", "invalid_request"],
    ];
    for (const [prompt, expected] of cases) assert.equal(await answered({ prompt }, session), expected, prompt);
  });

  test("its values without a session", async () => {
    const cases: [string, string][] = [
      ["none", "login_required"],
      ["login", "sign-in"],
      ["select_account", "sign-in"],
      ["consent", "sign-in"],
      ["none consent", "invalid_request"],
    ];
    for (const [prompt, expected] of cases) assert.equal(await answered({ prompt }), expected, prompt);
    const started = await opened({ prompt: "consent" });
    assert.equal(await outcome(await client.login(send, started)), "consent");
  });

  test("none beside another value is refused to the redirect URI and writes no row", async () => {
    const { session } = await establish();
    const everyRow = (): unknown[] => sql.all("SELECT tbl, key, value, expires_at FROM rows ORDER BY tbl, key");
    for (const cookies of [undefined, session]) {
      const before = everyRow();
      now += 10_000;
      assert.equal(await answered({ prompt: "none login" }, cookies), "invalid_request");
      assert.deepEqual(everyRow(), before);
    }
  });

  test("a POST from another site carries no session cookie", async () => {
    await establish();
    const parameters = client.authorizationRequest(client.pkce().challenge);
    const response = await client.post(send, "/authorize", { ...parameters, prompt: "none" });
    assert.equal(await outcome(response), "login_required");
  });

  test("discovery names the values", async () => {
    const metadata = (await (await send("/.well-known/openid-configuration")).json()) as Record<string, unknown>;
    assert.deepEqual(metadata["prompt_values_supported"], ["none", "login", "consent", "select_account"]);
  });
});

describe("max_age", () => {
  test("a new sign-in is asked for only when more time has passed", async () => {
    const { session } = await establish();
    assert.equal(await answered({ max_age: "0" }, session), "sign-in");
    assert.equal(await answered({ max_age: "00" }, session), "sign-in");
    now += 100_000;
    const cases: [string, string][] = [
      ["101", "code"],
      ["100", "code"],
      ["0100", "code"],
      ["99", "sign-in"],
      ["1", "sign-in"],
      ["0", "sign-in"],
      ["3600", "code"],
      ["99999999999999999999999999999999", "code"],
      ["", "code"],
    ];
    for (const [max_age, expected] of cases) assert.equal(await answered({ max_age }, session), expected, max_age);
    assert.equal(await answered({ max_age: "99", prompt: "none" }, session), "login_required");
    assert.equal(await answered({ max_age: "100", prompt: "none" }, session), "code");
  });

  test("what is no integer of 0 or more is refused", async () => {
    const { session } = await establish();
    for (const max_age of ["-1", "+1", "1.5", "1e3", "abc", " 1", "1 ", "0x10", "\uff11"]) {
      assert.equal(await answered({ max_age }, session), "invalid_request", max_age);
      assert.equal(await answered({ max_age }), "invalid_request", max_age);
    }
  });

  test("after the sign-in that it asked for, the flow goes to the end", async () => {
    const { session } = await establish();
    now += 500_000;
    const started = await opened({ max_age: "0" }, session);
    const signedIn = await client.login(send, started, "hanako", jar(started.cookie, session));
    const renewed = client.sessionCookie(signedIn);
    const allowed = await client.consent(send, started, "allow", jar(started.cookie, renewed));
    assert.equal((await codeClaims(allowed, started.verifier))["auth_time"], second());
  });
});

describe("id_token_hint", () => {
  const hintOf = async (user: string): Promise<string> => {
    const { code, verifier } = await establish(user);
    return tokenFor(code, verifier);
  };

  const encoded = (value: unknown): string =>
    Buffer.from(typeof value === "string" ? value : JSON.stringify(value)).toString("base64url");

  const ownKey = (): KeyObject => {
    const [row] = sql.all("SELECT value FROM rows WHERE tbl = 'setup' AND key = 'signing_key'");
    return createPrivateKey({ key: JSON.parse(String(row?.["value"])) as Record<string, string>, format: "jwk" });
  };

  const made = (header: unknown, payload: unknown, key: KeyObject = ownKey()): string => {
    const input = `${encoded(header)}.${encoded(payload)}`;
    return `${input}.${rsaSign("sha256", Buffer.from(input), key).toString("base64url")}`;
  };

  const head = (): Record<string, string> => ({ alg: "RS256", typ: "JWT", kid: setup.kid });
  const body = (sub = "hanako"): Record<string, unknown> => ({ iss: issuer, sub, aud: client.clientId, exp: second() + 60 });

  test("of the user of the session", async () => {
    const hint = await hintOf("hanako");
    const { session } = await establish();
    assert.equal(await answered({ id_token_hint: hint, prompt: "none" }, session), "code");
    assert.equal(await answered({ id_token_hint: hint }, session), "code");
    const posted = await client.post(
      send,
      "/authorize",
      { ...client.authorizationRequest(client.pkce().challenge), id_token_hint: hint },
      { cookie: session },
    );
    assert.equal(await outcome(posted), "code");
  });

  test("of another user than that of the session", async () => {
    const hint = await hintOf("taro");
    const { session } = await establish("hanako");
    assert.equal(await answered({ id_token_hint: hint, prompt: "none" }, session), "login_required");
    assert.equal(await answered({ id_token_hint: hint }, session), "sign-in");

    const right = await opened({ id_token_hint: hint }, session);
    assert.equal(stored("login").at(-1)?.value["expected"], "taro");
    assert.equal(await outcome(await client.login(send, right, "taro", jar(right.cookie, session))), "consent");

    const wrong = await opened({ id_token_hint: hint }, session);
    const response = await client.login(send, wrong, "hanako", jar(wrong.cookie, session));
    assert.equal(await outcome(response), "login_required");
    const cookies = response.headers.getSetCookie();
    assert.equal(cookies.length, 2);
    assert.equal(cookies[1], `${wrong.cookie.split("=")[0]}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`);
    const renewed = client.sessionCookie(response);
    assert.equal(await answered({}, renewed), "consent");
    assert.equal((await client.consent(send, wrong, "allow", jar(wrong.cookie, renewed))).status, 400);
  });

  test("the expected user is kept through a wrong password", async () => {
    const hint = await hintOf("taro");
    const started = await opened({ id_token_hint: hint });
    assert.equal(await outcome(await client.login(send, started, "taro", started.cookie, "wrong")), "sign-in");
    assert.equal(await outcome(await client.login(send, started, "hanako")), "login_required");
  });

  test("an expired one and one for another audience are accepted", async () => {
    const hint = await hintOf("hanako");
    now += 1_200_000;
    assert.ok((claims(hint)["exp"] as number) < second());
    const { session } = await establish();
    assert.equal(await answered({ id_token_hint: hint, prompt: "none" }, session), "code");
    const elsewhere = made(head(), { ...body(), aud: "someone-else", exp: 1 });
    assert.equal(await answered({ id_token_hint: elsewhere, prompt: "none" }, session), "code");
  });

  test("one that was changed, signed by another, or not of this provider is refused", async () => {
    const hint = await hintOf("hanako");
    const { session } = await establish();
    const [header = "", payload = "", signature = ""] = hint.split(".");
    const flipped = `${signature.slice(0, 100)}${signature[100] === "A" ? "B" : "A"}${signature.slice(101)}`;
    const another = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;
    const refused: Record<string, string> = {
      "changed payload": `${header}.${encoded({ ...claims(hint), sub: "taro" })}.${signature}`,
      "changed signature": `${header}.${payload}.${flipped}`,
      "another key": made(head(), body(), another),
      "alg none": `${encoded({ alg: "none", typ: "JWT", kid: setup.kid })}.${payload}.`,
      "alg rewritten": `${encoded({ alg: "HS256", typ: "JWT", kid: setup.kid })}.${payload}.${signature}`,
      "alg claimed by a valid signature": made({ ...head(), alg: "RS512" }, body()),
      "no alg": made({ kid: setup.kid }, body()),
      "another kid": made({ ...head(), kid: "other" }, body()),
      "no kid": made({ alg: "RS256" }, body()),
      "another issuer": made(head(), { ...body(), iss: "https://other.example" }),
      "no issuer": made(head(), { sub: "hanako" }),
      "no subject": made(head(), { iss: issuer }),
      "a subject that is no text": made(head(), { iss: issuer, sub: 1 }),
      "a payload that is no JSON": made(head(), "sub=hanako"),
      "two parts": `${header}.${payload}`,
      "four parts": `${hint}.x`,
      "no token": "abc",
      "a space": `${hint} `,
      "padding": `${hint}=`,
      "too long": "a".repeat(5000),
    };
    for (const [name, token] of Object.entries(refused)) {
      assert.equal(await answered({ id_token_hint: token, prompt: "none" }, session), "invalid_request", name);
      assert.equal(await answered({ id_token_hint: token }), "invalid_request", name);
    }
    for (const token of ["a".repeat(15000), ".".repeat(15000), "\u0001".repeat(5000)]) {
      const parameters = { ...client.authorizationRequest(client.pkce().challenge), id_token_hint: token };
      assert.equal(await outcome(await client.post(send, "/authorize", parameters)), "invalid_request");
    }
    assert.equal(await answered({ id_token_hint: made(head(), body()), prompt: "none" }, session), "code");
  });

  test("two hints are refused", async () => {
    const hint = await hintOf("hanako");
    const parameters = client.authorizationRequest(client.pkce().challenge);
    const twice: [string, string][] = [...Object.entries(parameters), ["id_token_hint", hint], ["id_token_hint", hint]];
    assert.equal(await outcome(await send(client.authorizePath(twice))), "invalid_request");
  });

  test("the hint of the longest ID Token is read", async () => {
    const nonce = "\u0001".repeat(512);
    const { started, session } = await signIn("hanako", undefined, { nonce });
    const allowed = await client.consent(send, started, "allow", jar(started.cookie, session));
    const hint = await tokenFor(client.location(allowed).searchParams.get("code") ?? "", started.verifier);
    const response = await client.post(
      send,
      "/authorize",
      { ...client.authorizationRequest(client.pkce().challenge), id_token_hint: hint, nonce, prompt: "none" },
      { cookie: session },
    );
    assert.equal(await outcome(response), "code");
  });
});

describe("the session in the demo client", () => {
  let seenByClient: (string | null)[];
  let seenByProvider: (string | null)[];
  let browser: Browser;

  let context: Context;

  beforeEach(async () => {
    seenByClient = [];
    seenByProvider = [];
    const provider = (request: Request): Promise<Response> => handle(request, host);
    const { sessions } = await clientStore();
    context = { issuer, secret: async () => readClientSecret(sql), idp: provider, now: () => now, sessions };
    browser = new Browser(
      (request) =>
        enter(request, {
          limiter: { limit: async () => ({ success: true }) },
          client: (forwarded) => {
            seenByClient.push(forwarded.headers.get("cookie"));
            return handleClient(forwarded, context);
          },
          provider: (forwarded) => {
            seenByProvider.push(forwarded.headers.get("cookie"));
            return provider(forwarded);
          },
        }),
      issuer,
    );
  });

  const signedIn = async (user: string): Promise<Page> => {
    const screen = await browser.press(await browser.open("/"), "Start the demo");
    return browser.press(await signInWith(browser, screen, user), "Allow");
  };

  const subject = async (result: Page): Promise<string | undefined> =>
    /<dt>UserInfo sub<\/dt><dd><code>([^<]*)<\/code>/.exec((await browser.press(result, "Exchange the code")).body)?.[1];

  test("the next start skips both screens, and the other button does not", async () => {
    const home = await browser.open("/");
    assert.match(home.body, /While you are signed in, the sign-in and consent screens are skipped\./);
    await signedIn("hanako");
    const again = await browser.press(await browser.open("/"), "Start the demo");
    assert.equal(again.url.pathname, "/client/callback", again.body);
    assert.ok(again.url.searchParams.has("code"));

    const other = await browser.press(await browser.open("/"), "Sign in as another user");
    assert.equal(other.url.pathname, "/authorize");
    assert.equal(other.url.searchParams.get("prompt"), "login");
    const result = await browser.press(await signInWith(browser, other, "taro"), "Allow");
    assert.equal(await subject(result), "taro");
    const reused = await browser.press(await browser.open("/"), "Start the demo");
    assert.equal(await subject(reused), "taro");
  });

  test("no prompt but login is passed on", async () => {
    for (const [sent, passed] of [
      ["", null],
      ["none", null],
      ["login consent", null],
      ["login", "login"],
    ] as const) {
      const response = await handleClient(
        new Request(`${issuer}/client/start`, {
          method: "POST",
          headers: { origin: issuer, "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ lang: "en", prompt: sent }).toString(),
        }),
        { ...context, secret: async () => "" },
      );
      assert.equal(new URL(response.headers.get("location") ?? "").searchParams.get("prompt"), passed, sent);
    }
  });

  test("the session cookie does not reach the client", async () => {
    await signedIn("hanako");
    await browser.press(await browser.open("/"), "Start the demo");
    assert.ok(browser.jar.has("__Host-lyren_session"));
    assert.ok(seenByProvider.some((cookie) => cookie?.includes("__Host-lyren_session=")));
    assert.ok(seenByClient.some((cookie) => cookie?.includes("__Host-lyren_client_")));
    for (const cookie of seenByClient) {
      assert.ok(!cookie?.includes("__Host-lyren_session") && !cookie?.includes("__Host-lyren_login_"), `${cookie}`);
    }
    for (const cookie of seenByProvider) assert.ok(!cookie?.includes("__Host-lyren_client_"), `${cookie}`);
  });
});

describe("the row of a session in the domain", () => {
  const id = sessionOf("session-1");
  const secret = SecretDigest("s".repeat(43));
  const ongoing = {
    status: "ongoing",
    subject: "hanako",
    auth_time: 1000,
    used_at: 2000,
    expires_at: 605_800,
    clients: [client.clientId],
  };
  const restored = (row: unknown): Session | null => {
    assert.ok(id !== undefined);
    return Session.restore(id, row);
  };

  test("a row that has expired is read as running and written back as it was", () => {
    for (const row of [ongoing, { ...ongoing, secret }]) {
      const session = restored(row);
      assert.ok(session?.kind === "running");
      assert.equal(Session.slot(session).kind, "session_running");
      assert.deepEqual(Session.row(session), { table: "session", key: id, value: row, expires_at: 89_060 });
    }
  });

  test("a secret is proven by the same one, and a row without one by a cookie without one", () => {
    const other = SecretDigest("o".repeat(43));
    assert.ok(secret !== undefined && other !== undefined);
    const kept = restored({ ...ongoing, secret });
    assert.equal(Session.proof(kept, secret), "session_proven");
    assert.equal(Session.proof(kept, other), "session_unproven");
    assert.equal(Session.proof(kept, null), "session_unproven");
    assert.equal(Session.proof(restored(ongoing), null), "session_proven");
    assert.equal(Session.proof(restored(ongoing), secret), "session_unproven");
    assert.equal(Session.proof(null, null), "session_unproven");
  });

  test("an ended session is kept as long as its tokens can live", () => {
    const now = timeOf(3000);
    const running = restored(ongoing);
    assert.ok(running?.kind === "running" && now !== undefined);
    const ended = Session.ended(running, now);
    assert.ok(ended.kind === "ok");
    const row = { status: "ended", expires_at: 3660 };
    assert.deepEqual(Session.row(ended.value), { table: "session", key: id, value: row, expires_at: 3660 });
    assert.deepEqual(restored(row), ended.value);
    assert.equal(Session.slot(ended.value).kind, "session_finished");
    assert.equal(Session.proof(ended.value, null), "session_unproven");
  });

  test("only a running session can be ended", () => {
    type Source = Parameters<typeof Session.ended>[0];
    const refused: readonly [
      RunningSession extends Source ? true : never,
      EndedSession extends Source ? never : true,
      UnreadableSession extends Source ? never : true,
      null extends Source ? never : true,
    ] = [true, true, true, true];
    assert.equal(refused.length, 4);
  });

  test("no row is no session, and a row that cannot be read is a finished one", () => {
    assert.equal(restored(null), null);
    assert.equal(Session.slot(null).kind, "no_session");
    const broken = ["text", {}, { ...ongoing, used_at: undefined }, { ...ongoing, secret: 1 }, { status: "ended" }];
    for (const row of broken) {
      assert.deepEqual(restored(row), { kind: "unreadable", id });
      assert.equal(Session.slot(restored(row)).kind, "session_finished");
    }
  });
});

describe("the rows of a login in the domain", () => {
  const consenting = {
    browser: "browser",
    client: client.clientId,
    redirect_uri: `${issuer}/client/callback`,
    state: null,
    nonce: null,
    challenge: "c".repeat(43),
    expires_at: 3000,
    language: "en",
    expected: null,
    session: "session-2",
    progress: "awaiting_consent",
    subject: "hanako",
    auth_time: 1000,
  };
  const running = {
    status: "ongoing",
    subject: "hanako",
    auth_time: 1000,
    used_at: 1000,
    expires_at: 605_800,
    clients: [],
  };

  test("a login row is written back as it was read", () => {
    const id = loginOf("login-1");
    assert.ok(id !== undefined);
    const { subject, auth_time, ...other } = consenting;
    const rows = [
      consenting,
      { ...other, progress: "awaiting_user", session: null },
      { ...other, progress: "finished", expected: subject, state: "state-1", nonce: "nonce-1" },
    ];
    for (const row of rows) {
      const read = Login.restore(row);
      assert.ok(read.kind === "ok" && read.value !== null);
      assert.deepEqual(Login.row(id, read.value), { table: "login", key: id, value: row, expires_at: 3000 });
    }
    assert.deepEqual(Login.restore({ ...consenting, language: undefined }), { kind: "err", error: "unreadable_row" });
  });

  test("a password is accepted only while the session that the login opened has not ended", () => {
    const browser = browserOf("browser");
    const opened = sessionOf("session-2");
    const now = timeOf(2000);
    assert.ok(browser !== undefined && opened !== undefined && now !== undefined);
    const gated = (login: unknown, ...sessions: (readonly [typeof opened, unknown])[]) =>
      gateSignIn({ login, sessions: new Map(sessions) }, browser, now);
    assert.deepEqual(gated(consenting), { kind: "err", error: "row_not_read" });
    for (const row of [null, { status: "ended", expires_at: 2500 }]) {
      assert.deepEqual(gated(consenting, [opened, row]), { kind: "ok", value: "closed" });
    }
    assert.deepEqual(gated(consenting, [opened, running]), { kind: "ok", value: "accepting" });
    const { subject, auth_time, ...other } = consenting;
    const unopened = { ...other, progress: "awaiting_user", session: null };
    assert.deepEqual(gated(unopened), { kind: "ok", value: "accepting" });
  });

  test("an answer to a consent writes nothing once the earlier session has ended or has no row", () => {
    const login = loginOf("login-1");
    const browser = browserOf("browser");
    const code = codeOf("code-1");
    const cookie = sessionOf("session-1");
    const earlier = sessionOf("session-2");
    const secret = SecretDigest("s".repeat(43));
    const now = timeOf(2000);
    assert.ok(login !== undefined && browser !== undefined && code !== undefined && cookie !== undefined);
    assert.ok(earlier !== undefined && secret !== undefined && now !== undefined);
    const read = Login.restore(consenting);
    assert.ok(read.kind === "ok" && read.value !== null);
    const held = read.value;

    const written = (decision: "consent_allowed" | "consent_denied", before: readonly (readonly [typeof cookie, unknown])[]) => {
      const snapshot = {
        sessions: new Map([[cookie, running] as const, ...before].map(([id, row]) => [id, Session.restore(id, row)])),
        logins: new Map([[login, held]]),
        codes: new Map([[code, null]]),
      };
      const value = { login, browser, decision, session: cookie, proof: "session_proven" as const, code };
      const decided = decideLogin({ kind: "answer_consent", value }, snapshot, now);
      const writes = writesOf(decided, snapshot, { screen: held, secret, rekeyed: null }, now);
      return writes.kind === "ok"
        ? writes.value.map((write) => [write.table, write.key, "status" in write.value ? write.value.status : write.value.progress])
        : writes.error;
    };

    const ended = { status: "ended", expires_at: 2500 };
    for (const [decision, kept] of [["consent_denied", []], ["consent_allowed", [["session", cookie, "ongoing"]]]] as const) {
      const done: readonly unknown[] = ["login", login, "finished"];
      assert.deepEqual(written(decision, [[earlier, running]]), [done, ["session", earlier, "ended"], ...kept]);
      assert.deepEqual(written(decision, [[earlier, ended]]), []);
      assert.deepEqual(written(decision, [[earlier, null]]), []);
      assert.equal(written(decision, []), "row_not_read");
    }
  });
});
