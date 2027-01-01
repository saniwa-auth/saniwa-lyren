import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { handleClient, type Context } from "../worker/app/client/app.ts";
import { ClientSessionId, IdToken, Instant, LogoutState, Sid, Subject } from "../worker/app/client/domain/brand.ts";
import { ClientSession, SignOut } from "../worker/app/client/domain/session.ts";
import { loadSetup, readClientSecret, type Setup } from "../worker/plugins/keys.ts";
import { enter } from "../worker/app/entry.ts";
import { handle, type Host } from "../worker/app/provider/provider.ts";
import { createSchema, maximumRows, type Sql } from "../worker/plugins/store.ts";
import { Browser, signInWith, type Page } from "./browser.ts";
import { clientStore, core, database, hashing } from "./harness.ts";

const issuer = "https://op.example";
const sessionName = "__Host-lyren_client_session";
const signOutName = "__Host-lyren_client_logout";

let sql: Sql;
let clientSql: Sql;
let setup: Setup;
let host: Host;
let context: Context;
let now: number;
let send: (request: Request) => Promise<Response>;
let browser: Browser;
let seenByProvider: string[];

beforeEach(async () => {
  sql = database();
  createSchema(sql);
  setup = await loadSetup(sql);
  now = Date.now();
  host = { core, sql, setup, issuer, now: () => now, maximumRows, ...hashing };
  const store = await clientStore();
  clientSql = store.sql;
  seenByProvider = [];
  const provider = (request: Request): Promise<Response> => {
    seenByProvider.push(request.headers.get("cookie") ?? "");
    return handle(request, host);
  };
  context = { issuer, secret: async () => readClientSecret(sql), idp: provider, now: () => now, sessions: store.sessions };
  send = (request) =>
    enter(request, {
      limiter: { limit: async () => ({ success: true }) },
      client: (forwarded) => handleClient(forwarded, context),
      provider,
    });
  browser = new Browser(send, issuer);
});

const rows = (): Record<string, unknown>[] =>
  clientSql
    .all("SELECT value FROM rows WHERE tbl = 'session' ORDER BY rowid")
    .map((row) => JSON.parse(String(row["value"])) as Record<string, unknown>);

const providerSessions = (): unknown[] =>
  sql.all("SELECT value FROM rows WHERE tbl = 'session'").map((row) => JSON.parse(String(row["value"])).status);

const signIn = async (user = "hanako", button = "Start the demo"): Promise<Page> => {
  const screen = await browser.press(await browser.open("/"), button);
  // The provider skips both screens while its session lasts.
  if (screen.url.pathname === "/client/callback") return screen;
  return browser.press(await signInWith(browser, screen, user), "Allow");
};

const signedInAs = async (user = "hanako", button?: string): Promise<Page> =>
  browser.press(await signIn(user, button), "Exchange the code");

const shown = async (): Promise<string | undefined> =>
  /<p>You are signed in as ([^<]*)\.<\/p>/.exec((await browser.open("/?lang=en")).body)?.[1];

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

const request = (path: string, cookies: Record<string, string>, init: RequestInit = {}): Promise<Response> => {
  const headers = new Headers(init.headers);
  headers.set("cookie", Object.entries(cookies).map(([name, value]) => `${name}=${value}`).join("; "));
  return send(new Request(`${issuer}${path}`, { ...init, headers }));
};

const leave = (cookies: Record<string, string>, origin = issuer): Promise<Response> =>
  request("/client/logout", cookies, {
    method: "POST",
    headers: { origin, "content-type": "application/x-www-form-urlencoded" },
    body: "lang=en",
  });

const cookieSet = (response: Response, name: string): string | undefined =>
  response.headers.getSetCookie().find((cookie) => cookie.startsWith(`${name}=`));

describe("the session of the demo client", () => {
  test("the start screen shows it after an exchange, and again when it is opened again", async () => {
    assert.equal(await shown(), undefined);
    const result = await signIn();
    assert.equal(await shown(), undefined);
    const tokens = await browser.press(result, "Exchange the code");
    const value = browser.jar.get(sessionName) ?? "";
    assert.match(value, /^[A-Za-z0-9_-]{43}$/);
    assert.ok(
      tokens.headers
        .getSetCookie()
        .includes(`${sessionName}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400`),
    );
    for (let i = 0; i < 2; i++) {
      const home = await browser.open("/?lang=en");
      assert.match(
        home.body,
        /<p>You are signed in as hanako\.<\/p><div class="actions"><form method="post" action="\/client\/logout"><input type="hidden" name="lang" value="en"><button class="ly-button ly-button-quiet" type="submit">Sign out<\/button><\/form><\/div>/,
      );
    }
    const [row, ...more] = rows();
    assert.equal(more.length, 0);
    assert.deepEqual(Object.keys(row ?? {}).sort(), ["idToken", "kind", "lastUsedAt", "sid", "signedInAt", "subject"]);
    assert.ok(!JSON.stringify(row).includes(value));
    assert.ok(seenByProvider.every((cookie) => !cookie.includes("__Host-lyren_client_") && !cookie.includes(value)));
  });

  test("it ends after 24 hours without use", async () => {
    await signedInAs();
    now += 86_399_000;
    assert.equal(await shown(), "hanako");
    now += 86_399_000;
    assert.equal(await shown(), "hanako");
    now += 86_400_000;
    assert.equal(await shown(), undefined);
    assert.equal(rows().length, 0);
    assert.ok(!browser.jar.has(sessionName));
  });

  test("it ends 7 days after the sign-in, however often it is used", async () => {
    await signedInAs();
    for (let day = 0; day < 7; day++) {
      now += 86_000_000;
      assert.equal(await shown(), "hanako", `${day}`);
    }
    now += 3_000_000;
    assert.equal(await shown(), undefined);
    assert.equal(rows().length, 0);
  });

  test("a row that cannot be read, and a cookie sent twice, are no session", async () => {
    await signedInAs();
    const value = browser.jar.get(sessionName) ?? "";
    const twice = await send(
      new Request(`${issuer}/`, { headers: { cookie: `${sessionName}=${value}; ${sessionName}=${value}` } }),
    );
    assert.ok(!(await twice.text()).includes("signed in as"));
    clientSql.all("UPDATE rows SET value = json_remove(value, '$.idToken') WHERE tbl = 'session'");
    assert.equal(await shown(), undefined);
    await signedInAs();
    clientSql.all("UPDATE rows SET value = 'not json' WHERE tbl = 'session'");
    assert.equal(await shown(), undefined);
  });

  test("a failed exchange or signature verification makes none, and leaves the one there is", async () => {
    await browser.press(await signIn(), "Exchange with a wrong code_verifier");
    assert.equal(rows().length, 0);
    assert.ok(!browser.jar.has(sessionName));

    await signedInAs();
    const before = { cookie: browser.jar.get(sessionName), rows: rows() };
    const other = await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
      true,
      ["sign", "verify"],
    );
    const { n } = await crypto.subtle.exportKey("jwk", other.publicKey);
    override("/jwks", async (response) => {
      const { keys } = (await response.json()) as { keys: object[] };
      return Response.json({ keys: [{ ...keys[0], n }] });
    });
    const unverified = await signedInAs();
    assert.match(unverified.body, /<dd>Failed<\/dd>/);
    assert.ok(!(unverified.headers.get("set-cookie") ?? "").includes(sessionName));
    override("/token", () => Response.json({}));
    await signedInAs();
    assert.deepEqual({ cookie: browser.jar.get(sessionName), rows: rows() }, before);
  });

  test("a new sign-in removes the row before it and takes a new ID", async () => {
    await signedInAs("hanako");
    const first = browser.jar.get(sessionName);
    await signedInAs("taro", "Sign in as another user");
    assert.notEqual(browser.jar.get(sessionName), first);
    assert.deepEqual(rows().map((row) => row["subject"]), ["taro"]);
    assert.equal(await shown(), "taro");
  });

  test("attempts that are started afterwards do not drop its cookie", async () => {
    await signedInAs();
    const home = await browser.open("/");
    for (let i = 0; i < 20; i++) await browser.press(home, "Sign in as another user");
    assert.equal(await shown(), "hanako");
  });

  test("a storage that fails keeps the result of the exchange", async () => {
    context = { ...context, sessions: { ...context.sessions, establish: async () => Promise.reject(new Error("full")) } };
    const tokens = await signedInAs();
    assert.equal(tokens.status, 200);
    assert.match(tokens.body, /The IdP accepted the code and issued tokens/);
    assert.match(tokens.headers.get("set-cookie") ?? "", /^__Host-lyren_client_[\w-]{16}=exchanged\./);
    assert.ok(!browser.jar.has(sessionName));
  });

  test("a storage that fails for another user leaves no session of the user before", async () => {
    await signedInAs("hanako");
    const working = context.sessions;
    const failing = async (): Promise<never> => Promise.reject(new Error("down"));
    for (const [end, left] of [
      [working.end, 0],
      [failing, 1],
    ] as const) {
      context = { ...context, sessions: working };
      await signedInAs("hanako", "Sign in as another user");
      context = { ...context, sessions: { ...working, establish: failing, end } };
      const tokens = await signedInAs("taro", "Sign in as another user");
      assert.match(tokens.body, /The IdP accepted the code and issued tokens/);
      assert.ok(tokens.headers.getSetCookie().includes(`${sessionName}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`));
      assert.ok(!browser.jar.has(sessionName));
      assert.equal(await shown(), undefined);
      assert.equal(rows().length, left);
    }
  });

  test("a full table makes room from the sender that holds the most", async () => {
    const { sql: small, sessions } = await clientStore({ ...maximumRows, session: 3 });
    const at = Instant(100) as Instant;
    const session = ClientSession.start(
      Subject("hanako") as Subject,
      Sid("sid") as Sid,
      IdToken("a.b.c") as IdToken,
      at,
    );
    const id = (letter: string): ClientSessionId => ClientSessionId(letter.repeat(43)) as ClientSessionId;
    await sessions.establish(undefined, id("a"), session, "192.0.2.1");
    for (const letter of ["b", "c", "d"]) await sessions.establish(undefined, id(letter), session, "192.0.2.2");
    assert.ok(await sessions.resume(id("a"), at));
    assert.equal(await sessions.resume(id("b"), at), undefined);
    assert.ok(await sessions.resume(id("d"), at));
    assert.ok(!JSON.stringify(small.all("SELECT * FROM rows WHERE tbl = 'session'")).includes("192.0.2."));
  });
});

describe("a sign-out from the demo client", () => {
  const completion = {
    en: ["Sign out", "Signed out", "You are signed out of the client and the IdP.", "Back to the start"],
    ja: ["ログアウト", "ログアウトの完了", "クライアントと IdP からログアウトしました。", "最初の画面に戻る"],
  } as const;

  for (const language of ["en", "ja"] as const) {
    test(`through the confirmation of the provider to the completion, ${language}`, async () => {
      const [label, title, text, back] = completion[language];
      await signedInAs();
      const home = await browser.open(`/?lang=${language}`);
      assert.ok(
        home.body.includes(language === "ja" ? "hanako としてログインしています。" : "You are signed in as hanako."),
        home.body,
      );
      const asked = await browser.press(home, label);
      assert.equal(asked.url.pathname, "/logout");
      assert.equal(asked.url.searchParams.get("post_logout_redirect_uri"), `${issuer}/client/signed-out`);
      assert.equal(asked.url.searchParams.get("ui_locales"), language);
      assert.equal(asked.url.searchParams.get("id_token_hint")?.split(".").length, 3);
      assert.match(asked.url.searchParams.get("state") ?? "", /^[\w-]{43}$/);
      assert.equal(rows().length, 0);
      assert.ok(!browser.jar.has(sessionName));

      const done = await browser.press(asked, label);
      assert.equal(done.url.pathname, "/client/signed-out");
      assert.ok(
        done.body.includes(`<h1>${title}</h1><p>${text}</p>\n<p><a href="/?lang=${language}">${back}</a></p>`),
        done.body,
      );
      assert.ok(!browser.jar.has(signOutName));
      assert.deepEqual(providerSessions(), ["ended"]);
      const after = await browser.follow(done, back);
      assert.ok(!after.body.includes("/client/logout"), after.body);
      assert.equal((await browser.open(done.url.href)).url.pathname, "/");
      assert.ok(seenByProvider.every((cookie) => !cookie.includes("__Host-lyren_client_")));
    });
  }

  test("canceling at the provider leaves the client signed out", async () => {
    await signedInAs();
    const asked = await browser.press(await browser.open("/?lang=en"), "Sign out");
    const canceled = await browser.press(asked, "Cancel");
    assert.match(canceled.body, /<h1>Sign-out canceled<\/h1>/);
    assert.equal(await shown(), undefined);
    assert.equal(rows().length, 0);
    assert.deepEqual(providerSessions(), ["ongoing"]);
  });

  test("a completion without the state of this browser goes back to the start", async () => {
    await signedInAs();
    const left = await leave({ [sessionName]: browser.jar.get(sessionName) ?? "" });
    assert.equal(left.status, 303);
    const state = new URL(left.headers.get("location") ?? "").searchParams.get("state") ?? "";
    const kept = cookieSet(left, signOutName) ?? "";
    assert.equal(kept, `${signOutName}=en.${state}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=600`);
    assert.equal(
      cookieSet(left, sessionName),
      `${sessionName}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`,
    );
    const cookie = { [signOutName]: `en.${state}` };
    const refused: [string, Record<string, string>][] = [
      ["/client/signed-out", cookie],
      ["/client/signed-out?state=other", cookie],
      [`/client/signed-out?state=${state}`, {}],
      [`/client/signed-out?state=${state}`, { [signOutName]: state }],
    ];
    for (const [path, cookies] of refused) {
      const response = await request(path, cookies);
      assert.equal(response.status, 303, path);
      assert.equal(response.headers.get("location"), "/", path);
      assert.equal(response.headers.get("set-cookie"), null, path);
    }
    assert.equal((await request(`/client/signed-out?state=${state}`, cookie)).status, 200);
  });

  test("a POST from another origin is refused, and ends nothing", async () => {
    await signedInAs();
    const cookies = { [sessionName]: browser.jar.get(sessionName) ?? "" };
    for (const origin of ["https://other.example", "null"]) {
      const response = await leave(cookies, origin);
      assert.equal(response.status, 403, origin);
      assert.equal(response.headers.get("set-cookie"), null);
    }
    assert.equal(rows().length, 1);
    assert.equal(await shown(), "hanako");
  });

  test("a discovery that fails ends nothing, and the next press carries the hint", async () => {
    await signedInAs();
    const cookies = { [sessionName]: browser.jar.get(sessionName) ?? "" };
    const working = context;
    override("/.well-known/openid-configuration", () => new Response(null, { status: 500 }));
    const failed = await leave(cookies);
    assert.equal(failed.status, 502);
    assert.equal(failed.headers.get("set-cookie"), null);
    assert.equal(rows().length, 1);

    context = working;
    const again = await leave(cookies);
    assert.equal(again.status, 303);
    const target = new URL(again.headers.get("location") ?? "");
    assert.equal(target.searchParams.get("id_token_hint")?.split(".").length, 3);
    assert.equal(target.searchParams.get("post_logout_redirect_uri"), `${issuer}/client/signed-out`);
    assert.match(target.searchParams.get("state") ?? "", /^[\w-]{43}$/);
    assert.equal(rows().length, 0);
  });

  test("without a session of the client, the provider is asked with no hint", async () => {
    await signedInAs();
    now += 86_400_000;
    const response = await leave({ [sessionName]: browser.jar.get(sessionName) ?? "" });
    assert.equal(response.status, 303);
    assert.equal(response.headers.get("location"), `${issuer}/logout?ui_locales=en`);
    assert.equal(cookieSet(response, signOutName), undefined);
    assert.match(cookieSet(response, sessionName) ?? "", /Max-Age=0$/);
    assert.equal(rows().length, 0);
  });
});

describe("the states of a session of the client", () => {
  const at = (seconds: number): Instant => Instant(seconds) as Instant;
  const started = ClientSession.start(
    Subject("hanako") as Subject,
    Sid("sid") as Sid,
    IdToken("a.b.c") as IdToken,
    at(1000),
  );

  test("a use moves the end until 7 days after the sign-in", () => {
    assert.equal(ClientSession.endsAt(started), 1000 + 86_400);
    const used = ClientSession.use(started, at(1000 + 86_399));
    assert.equal(used.kind === "ok" && used.value.lastUsedAt, 1000 + 86_399);
    assert.equal(used.kind === "ok" && used.value.signedInAt, 1000);
    assert.deepEqual(ClientSession.use(started, at(1000 + 86_400)), { kind: "err", error: "expired" });
    const late = { ...started, lastUsedAt: at(1000 + 600_000) };
    assert.equal(ClientSession.endsAt(late), 1000 + 604_800);
  });

  test("a row is restored, and a changed one is refused", () => {
    assert.deepEqual(ClientSession.restore(JSON.parse(JSON.stringify(started))), started);
    const broken: unknown[] = [null, "x", {}, { ...started, kind: "other" }];
    for (const field of Object.keys(started)) broken.push({ ...started, [field]: "" });
    for (const row of broken) assert.equal(ClientSession.restore(row), undefined, JSON.stringify(row));
  });

  test("a sign-out is finished by its own state alone", () => {
    const leaving = SignOut.start("ja", LogoutState("one") as LogoutState);
    assert.deepEqual(SignOut.restore(SignOut.fields(leaving)), leaving);
    assert.deepEqual(SignOut.finish(leaving, LogoutState("one")), {
      kind: "ok",
      value: { kind: "left", language: "ja" },
    });
    for (const returned of [undefined, LogoutState("two")]) {
      assert.deepEqual(SignOut.finish(leaving, returned), { kind: "err", error: "other_state" });
    }
    for (const fields of [[], ["ja"], ["fr", "one"], ["ja", ""], ["ja", "one", "x"]]) {
      assert.equal(SignOut.restore(fields), undefined, fields.join());
    }
  });
});
