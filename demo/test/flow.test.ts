import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import { createLocalJWKSet, jwtVerify, type JSONWebKeySet } from "jose";
import { CoreFailure } from "../worker/app/provider/core.ts";
import { metadataOf, type BasicSupport, type PublicClientSupport } from "../worker/app/provider/domain/rules.ts";
import { metadataDocument } from "../worker/app/provider/metadata.ts";
import { loadSetup, type Setup } from "../worker/plugins/keys.ts";
import { handle, type Host } from "../worker/app/provider/provider.ts";
import {
  createSchema,
  deleteExpired,
  maximumRows,
  nextExpiry,
  applyWrites,
  sweepTime,
  type Sql,
} from "../worker/plugins/store.ts";
import * as client from "./client.ts";
import { core, database, hashing } from "./harness.ts";

const issuer = "https://op.example";
let sql: Sql;
let setup: Setup;
let host: Host;
let secret: string;
let now: number;
let send: client.Send;

beforeEach(async () => {
  sql = database();
  createSchema(sql);
  setup = await loadSetup(sql);
  secret = String(sql.all("SELECT value FROM rows WHERE tbl = 'setup' AND key = 'client_secret'")[0]?.["value"]);
  now = Date.now();
  host = { core, sql, setup, issuer, now: () => now, maximumRows, ...hashing };
  send = (path, init) => handle(new Request(`${issuer}${path}`, init), host);
});

const rows = (table: string): number =>
  Number(sql.all("SELECT COUNT(*) AS total FROM rows WHERE tbl = ?", table)[0]?.["total"]);

const json = async (response: Response): Promise<Record<string, unknown>> =>
  (await response.json()) as Record<string, unknown>;

const refused = async (response: Response, status: number, error: string): Promise<void> => {
  assert.equal(response.status, status);
  assert.deepEqual(await json(response), { error });
};

const assertCommonHeaders = (response: Response): void => {
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("referrer-policy"), "no-referrer");
};

const assertRefusedPage = async (response: Response): Promise<void> => {
  assert.equal(response.status, 400);
  assert.equal(response.headers.get("location"), null);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html/);
  assert.match(await response.text(), /Request refused/);
};

const assertErrorRedirect = (response: Response, error: string, state: string | null = "state-1"): void => {
  assert.equal(response.status, 303);
  const target = client.location(response);
  assert.equal(`${target.origin}${target.pathname}`, client.redirectUri);
  assert.equal(target.searchParams.get("error"), error);
  assert.equal(target.searchParams.get("state"), state);
  assert.equal(target.searchParams.get("iss"), issuer);
  assert.equal(target.searchParams.get("code"), null);
};

describe("metadata", () => {
  test("discovery and the key set", async () => {
    const discovery = await send("/.well-known/openid-configuration");
    assert.equal(discovery.status, 200);
    assert.equal(discovery.headers.get("cache-control"), null);
    assertCommonHeaders(discovery);
    const metadata = await json(discovery);
    assert.deepEqual(metadata, {
      issuer,
      authorization_endpoint: `${issuer}/authorize`,
      token_endpoint: `${issuer}/token`,
      userinfo_endpoint: `${issuer}/userinfo`,
      jwks_uri: `${issuer}/jwks`,
      end_session_endpoint: `${issuer}/logout`,
      scopes_supported: ["openid"],
      response_types_supported: ["code"],
      response_modes_supported: ["query"],
      grant_types_supported: ["authorization_code"],
      subject_types_supported: ["public"],
      id_token_signing_alg_values_supported: ["RS256"],
      token_endpoint_auth_methods_supported: ["client_secret_basic"],
      code_challenge_methods_supported: ["S256"],
      claims_supported: ["iss", "sub", "aud", "exp", "iat", "auth_time", "nonce", "sid"],
      request_parameter_supported: false,
      request_uri_parameter_supported: false,
      claims_parameter_supported: false,
      authorization_response_iss_parameter_supported: true,
      ui_locales_supported: ["ja", "en"],
      prompt_values_supported: ["none", "login", "consent", "select_account"],
    });

    const keys = await send("/jwks");
    assert.equal(keys.headers.get("cache-control"), null);
    const set = (await keys.json()) as JSONWebKeySet;
    assert.deepEqual(Object.keys(set.keys[0] ?? {}).sort(), ["alg", "e", "kid", "kty", "n", "use"]);
  });

  test("unknown paths and methods", async () => {
    assert.equal((await send("/nothing")).status, 404);
    const wrong = await send("/token");
    assert.equal(wrong.status, 405);
    assert.equal(wrong.headers.get("allow"), "POST");
    for (const path of ["/authorize", "/userinfo"]) {
      for (const method of ["PUT", "DELETE"]) {
        const other = await send(path, { method });
        assert.equal(other.status, 405);
        assert.equal(other.headers.get("allow"), "GET, POST");
      }
    }
  });

  test("only the configured issuer is answered, whatever origin a request has", async () => {
    const elsewhere = "https://elsewhere.example";
    const answered: string[] = [];
    const other: client.Send = async (path, init) => {
      const response = await handle(new Request(`${elsewhere}${path}`, init), host);
      answered.push(JSON.stringify([...response.headers]), await response.clone().text());
      return response;
    };
    const metadata = await json(await other("/.well-known/openid-configuration"));
    assert.equal(metadata["issuer"], issuer);
    for (const name of ["authorization_endpoint", "token_endpoint", "userinfo_endpoint", "jwks_uri"]) {
      assert.ok(String(metadata[name]).startsWith(`${issuer}/`), name);
    }
    await other("/jwks");
    const started = await client.start(other);
    await client.login(other, started);
    const target = client.location(await client.consent(other, started));
    assert.equal(target.searchParams.get("iss"), issuer);
    const form = client.tokenRequest(target.searchParams.get("code") ?? "", started.verifier);
    const token = await json(await client.exchange(other, secret, form));
    const claims = Buffer.from(String(token["id_token"]).split(".")[1] ?? "", "base64url").toString();
    assert.equal(JSON.parse(claims).iss, issuer);
    await other(client.authorizePath({ ...client.authorizationRequest("x"), scope: "none" }), { redirect: "manual" });
    for (const text of [...answered, claims]) assert.ok(!text.includes("elsewhere"), text);
  });
});

describe("what discovery declares", () => {
  const discovered = async (): Promise<Record<string, unknown>> =>
    json(await send("/.well-known/openid-configuration"));

  test("the ID Token has the listed claims, the issuer of discovery and the subject of user info", async () => {
    const metadata = await discovered();
    const started = await client.start(send, { nonce: "nonce-2" });
    await client.login(send, started);
    const code = client.location(await client.consent(send, started)).searchParams.get("code") ?? "";
    const token = await json(await client.exchange(send, secret, client.tokenRequest(code, started.verifier)));
    const payload = String(token["id_token"]).split(".")[1] ?? "";
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString()) as Record<string, unknown>;
    assert.deepEqual(Object.keys(claims).sort(), (metadata["claims_supported"] as string[]).toSorted());
    assert.equal(claims["iss"], metadata["issuer"]);
    const user = await json(await client.userinfo(send, String(token["access_token"])));
    assert.equal(user["sub"], claims["sub"]);
  });

  test("a request made of the listed values succeeds, and one of other values is refused", async () => {
    const metadata = await discovered();
    const listed = (name: string): string[] => metadata[name] as string[];
    const scope = listed("scopes_supported").join(" ");
    const credentials: Record<string, Record<string, string>> = {
      client_secret_basic: { authorization: client.basic(secret) },
    };
    const exchanged = async (
      authorization: Record<string, string>,
      grantType = "authorization_code",
      method = "client_secret_basic",
    ): Promise<number> => {
      const started = await client.start(send, { scope, ...authorization });
      await client.login(send, started);
      const code = client.location(await client.consent(send, started)).searchParams.get("code") ?? "";
      const form = { ...client.tokenRequest(code, started.verifier), grant_type: grantType };
      return (await client.post(send, "/token", form, credentials[method])).status;
    };
    for (const value of listed("response_types_supported")) {
      assert.equal(await exchanged({ response_type: value }), 200, value);
    }
    for (const value of listed("response_modes_supported")) {
      assert.equal(await exchanged({ response_mode: value }), 200, value);
    }
    for (const value of listed("code_challenge_methods_supported")) {
      assert.equal(await exchanged({ code_challenge_method: value }), 200, value);
    }
    for (const value of listed("grant_types_supported")) assert.equal(await exchanged({}, value), 200, value);
    for (const value of listed("token_endpoint_auth_methods_supported")) {
      assert.equal(await exchanged({}, undefined, value), 200, value);
    }

    const unlisted: [string, string[]][] = [
      ["response_types_supported", ["token", "id_token"]],
      ["response_modes_supported", ["fragment", "form_post"]],
      ["code_challenge_methods_supported", ["plain"]],
      ["grant_types_supported", ["client_credentials", "password"]],
      ["token_endpoint_auth_methods_supported", ["client_secret_post", "none"]],
    ];
    for (const [name, values] of unlisted) {
      for (const value of values) assert.ok(!listed(name).includes(value), `${name} ${value}`);
    }
    // The other values above are refused by the tests of the two endpoints.
    const asked = { ...client.authorizationRequest(client.pkce().challenge), response_type: "id_token" };
    assertErrorRedirect(await send(client.authorizePath(asked), { redirect: "manual" }), "unsupported_response_type");
    const { code, verifier } = await client.obtainCode(send);
    const form = client.tokenRequest(code, verifier);
    const ownGrant = { ...form, grant_type: "client_credentials" };
    await refused(await client.exchange(send, secret, ownGrant), 400, "unsupported_grant_type");
    await refused(await client.post(send, "/token", { ...form, client_id: client.clientId }), 401, "invalid_client");
  });

  test("the methods of client authentication follow what is accepted, and none at all is an error", () => {
    const methods = (basic: BasicSupport, publicClients: PublicClientSupport): readonly string[] =>
      metadataDocument(metadataOf(basic, publicClients)).token_endpoint_auth_methods_supported;
    assert.deepEqual(methods("basic_accepted", "public_clients_refused"), ["client_secret_basic"]);
    assert.deepEqual(methods("basic_refused", "public_clients_accepted"), ["none"]);
    assert.deepEqual(methods("basic_accepted", "public_clients_accepted"), ["client_secret_basic", "none"]);
    assert.throws(() => methods("basic_refused", "public_clients_refused"), /no client can authenticate/);
  });
});

describe("the authorization code flow", () => {
  test("authorize, sign in, consent, exchange and user info", async () => {
    const started = await client.start(send);
    assert.equal(started.page.status, 200);
    assertCommonHeaders(started.page);
    assert.equal(started.page.headers.get("cache-control"), "no-store");
    assert.equal(
      started.page.headers.get("content-security-policy"),
      "default-src 'none'; style-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
    );
    assert.match(
      started.page.headers.get("set-cookie") ?? "",
      /^__Host-lyren_login_[\w-]{16}=[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=600$/,
    );

    const asked = await client.login(send, started, "taro");
    assert.equal(asked.status, 200);
    assert.match(asked.headers.get("content-security-policy") ?? "", /form-action 'self';/);
    assert.match(await asked.text(), /Signed in as Taro/);

    const allowed = await client.consent(send, started);
    assert.equal(allowed.status, 303);
    const target = client.location(allowed);
    assert.equal(target.searchParams.get("state"), "state-1");
    assert.equal(target.searchParams.get("iss"), issuer);

    const code = target.searchParams.get("code") ?? "";
    const issued = await client.exchange(send, secret, client.tokenRequest(code, started.verifier));
    assert.equal(issued.status, 200);
    assert.equal(issued.headers.get("cache-control"), "no-store");
    const token = await json(issued);
    assert.equal(token["token_type"], "Bearer");
    assert.equal(token["expires_in"], 600);
    assert.equal(token["scope"], "openid");

    const keys = createLocalJWKSet((await (await send("/jwks")).json()) as JSONWebKeySet);
    const { payload, protectedHeader } = await jwtVerify(String(token["id_token"]), keys, {
      issuer,
      audience: client.clientId,
      algorithms: ["RS256"],
      currentDate: new Date(now),
    });
    assert.equal(protectedHeader.kid, setup.kid);
    assert.equal(payload.sub, "taro");
    assert.equal(payload["nonce"], "nonce-1");
    assert.equal(payload.iat, Math.floor(now / 1000));
    assert.equal(payload.exp, Math.floor(now / 1000) + 600);
    assert.equal(payload["auth_time"], Math.floor(now / 1000));

    const user = await client.userinfo(send, String(token["access_token"]));
    assert.equal(user.status, 200);
    assert.deepEqual(await json(user), { sub: "taro" });
  });

  test("no code, token or secret is stored as it is", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const token = await json(await client.exchange(send, secret, client.tokenRequest(code, verifier)));
    const stored = JSON.stringify(sql.all("SELECT key, value FROM rows WHERE tbl <> 'setup'"));
    for (const value of [code, verifier, secret, String(token["access_token"])]) assert.ok(!stored.includes(value));
  });

  test("redirect_uri may be left out of the token request, and is compared when sent", async () => {
    const first = await client.obtainCode(send);
    const { redirect_uri: _, ...without } = client.tokenRequest(first.code, first.verifier);
    assert.equal((await client.exchange(send, secret, without)).status, 200);

    const second = await client.obtainCode(send);
    const other = { ...client.tokenRequest(second.code, second.verifier), redirect_uri: "https://client.example/other" };
    await refused(await client.exchange(send, secret, other), 400, "invalid_grant");
    assert.equal(
      (await client.exchange(send, secret, client.tokenRequest(second.code, second.verifier))).status,
      200,
    );
  });

  test("denied consent", async () => {
    const started = await client.start(send);
    await client.login(send, started);
    assertErrorRedirect(await client.consent(send, started, "deny"), "access_denied");
    assert.equal(rows("code"), 0);
    await assertRefusedPage(await client.consent(send, started, "allow"));
  });
});

describe("authorization requests that are refused", () => {
  const request = (change: Record<string, string | undefined>): [string, string][] =>
    Object.entries({ ...client.authorizationRequest(client.pkce().challenge), ...change }).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    );
  const ask = (parameters: client.Form): Promise<Response> =>
    send(client.authorizePath(parameters), { redirect: "manual" });

  test("an unregistered redirect URI or client is not redirected to", async () => {
    await assertRefusedPage(await ask(request({ redirect_uri: "https://evil.example/callback" })));
    await assertRefusedPage(await ask(request({ redirect_uri: `${client.redirectUri}/` })));
    await assertRefusedPage(await ask(request({ redirect_uri: undefined })));
    await assertRefusedPage(await ask(request({ client_id: "other" })));
    await assertRefusedPage(await ask([...request({}), ["redirect_uri", client.redirectUri]]));
    await assertRefusedPage(await ask([...request({}), ["client_id", client.clientId]]));
    assert.equal(rows("login"), 0);
  });

  const unregisteredClient = /The client is not registered\./;
  const unregisteredRedirect = /This redirect_uri is not registered for the client\./;

  const stored = (): unknown[] => sql.all("SELECT * FROM rows ORDER BY tbl, key");

  const assertRefusedAs = async (reason: RegExp, sent: client.Form, answering = ask): Promise<void> => {
    const label = JSON.stringify(sent).slice(0, 300);
    const before = stored();
    const response = await answering(sent);
    assert.equal(response.status, 400, label);
    assert.equal(response.headers.get("location"), null, label);
    assert.match(response.headers.get("content-type") ?? "", /^text\/html/, label);
    const page = await response.text();
    assert.match(page, /Request refused/, label);
    assert.match(page, reason, label);
    assert.deepEqual(stored(), before, label);
  };

  const posted = (form: client.Form): Promise<Response> => client.post(send, "/authorize", form);

  test("client_id is refused when it is missing, empty, repeated or unknown", async () => {
    const cases: client.Form[] = [
      request({ client_id: undefined }),
      request({ client_id: "" }),
      [...request({ client_id: "" }), ["client_id", client.clientId]],
      [...request({}), ["client_id", ""]],
      [...request({ client_id: "" }), ["client_id", ""]],
      [...request({}), ["client_id", client.clientId]],
      request({ client_id: "other" }),
      request({ client_id: client.clientId.toUpperCase() }),
      request({ client_id: `${client.clientId} ` }),
    ];
    for (const parameters of cases) await assertRefusedAs(unregisteredClient, parameters);
  });

  test("redirect_uri is refused unless it is sent once as the registered string", async () => {
    const cases: client.Form[] = [
      request({ redirect_uri: undefined }),
      request({ redirect_uri: "" }),
      [...request({ redirect_uri: "" }), ["redirect_uri", client.redirectUri]],
      [...request({}), ["redirect_uri", ""]],
      [...request({ redirect_uri: "" }), ["redirect_uri", ""]],
      [...request({}), ["redirect_uri", client.redirectUri]],
      request({ redirect_uri: `${issuer}:8443/client/callback` }),
      request({ redirect_uri: `${issuer}:443/client/callback` }),
      request({ redirect_uri: "https://OP.example/client/callback" }),
      request({ redirect_uri: "http://op.example/client/callback" }),
      request({ redirect_uri: `${client.redirectUri}?next=1` }),
      request({ redirect_uri: `${client.redirectUri}#part` }),
    ];
    for (const parameters of cases) await assertRefusedAs(unregisteredRedirect, parameters);
  });

  test("client_id is judged before redirect_uri", async () => {
    const evil = "https://evil.example/callback";
    const cases: client.Form[] = [
      request({ client_id: undefined, redirect_uri: undefined }),
      request({ client_id: "", redirect_uri: "" }),
      request({ client_id: "other", redirect_uri: evil }),
      request({ client_id: "other", redirect_uri: undefined }),
      [...request({}), ["client_id", client.clientId], ["redirect_uri", client.redirectUri]],
    ];
    for (const parameters of cases) await assertRefusedAs(unregisteredClient, parameters);
  });

  test("a POST with an unregistered client or redirect URI is refused", async () => {
    await assertRefusedAs(unregisteredClient, request({ client_id: "other" }), posted);
    await assertRefusedAs(unregisteredRedirect, request({ redirect_uri: "https://evil.example/callback" }), posted);
    await assertRefusedAs(unregisteredRedirect, request({ redirect_uri: `${issuer}:8443/client/callback` }), posted);
    await assertRefusedAs(unregisteredClient, request({ client_id: "other", redirect_uri: "x" }), posted);
  });

  test("a client_id or redirect_uri as long as a request may be is refused", async () => {
    const long = "a".repeat(7000);
    await assertRefusedAs(unregisteredClient, request({ client_id: long }));
    await assertRefusedAs(unregisteredRedirect, request({ redirect_uri: `${client.redirectUri}${long}` }));
    const body = (change: Record<string, string | undefined>, ...raw: string[]): string =>
      [new URLSearchParams(request(change)).toString(), ...raw].join("&");
    for (const filler of ["a", '"', "\u0001"]) {
      const whole = filler.repeat(16_000);
      const half = filler.repeat(8_000);
      await assertRefusedAs(unregisteredClient, body({ client_id: undefined }, `client_id=${whole}`), posted);
      await assertRefusedAs(unregisteredRedirect, body({ redirect_uri: undefined }, `redirect_uri=${whole}`), posted);
      const both = body({ client_id: undefined, redirect_uri: undefined }, `client_id=${half}`, `redirect_uri=${half}`);
      await assertRefusedAs(unregisteredClient, both, posted);
    }
  });

  test("a development issuer on plain http accepts its registered URI and no other port", async () => {
    for (const local of ["http://localhost:8787", "http://127.0.0.1:8787", "http://[::1]:8787"]) {
      const here = { ...host, issuer: local };
      const asked = (parameters: client.Form): Promise<Response> =>
        handle(new Request(`${local}${client.authorizePath(parameters)}`), here);
      const accepted = await asked(request({ redirect_uri: `${local}/client/callback` }));
      assert.equal(accepted.status, 200, local);
      const elsewhere = `${local.replace("8787", "9999")}/client/callback`;
      await assertRefusedAs(unregisteredRedirect, request({ redirect_uri: elsewhere }), asked);
    }
  });

  const assertUnanswered = async (altered: Host["core"], label: string): Promise<void> => {
    for (const parameters of [request({}), request({ response_type: "token" })]) {
      const before = stored();
      const path = client.authorizePath(parameters);
      const response = await handle(new Request(`${issuer}${path}`), { ...host, core: altered });
      assert.equal(response.status, 500, label);
      assert.equal(response.headers.get("location"), null, label);
      assert.equal(response.headers.get("set-cookie"), null, label);
      assert.deepEqual(stored(), before, label);
    }
  };

  test("a decide without a known request_check is answered 500 and does not redirect", async () => {
    const checkedAs =
      (checked: unknown): Host["core"] =>
      (name, input) =>
        core(name, name === "decide" ? { ...(input as object), request_check: checked } : input);
    for (const checked of [undefined, null, "", "accepted", "may_redirect ", true]) {
      await assertUnanswered(checkedAs(checked), String(checked));
    }
    const control = await handle(new Request(`${issuer}${client.authorizePath(request({}))}`), {
      ...host,
      core: checkedAs("may_redirect"),
    });
    assert.equal(control.status, 200);
  });

  test("facts that the host cannot read are answered 500 and do not redirect", async () => {
    const sent = { kind: "sent", value: client.clientId };
    const cases: unknown[] = [
      undefined,
      null,
      {},
      { client_id: sent },
      { client_id: sent, redirect_uri: { kind: "sent" } },
      { client_id: sent, redirect_uri: { kind: "sent", value: "" } },
      { client_id: { kind: "other" }, redirect_uri: sent },
    ];
    for (const facts of cases) {
      const altered: Host["core"] = (name, input) => {
        const made = core(name, input);
        return name === "plan" ? { ...(made as object), authorization: facts } : made;
      };
      await assertUnanswered(altered, JSON.stringify(facts) ?? "undefined");
    }
  });

  test("parameters named request_check or authorization are not judged", async () => {
    const forged = JSON.stringify({
      client_id: { kind: "sent", value: client.clientId },
      redirect_uri: { kind: "sent", value: client.redirectUri },
    });
    const claimed = { request_check: "may_redirect", authorization: forged };
    await assertRefusedAs(unregisteredClient, request({ client_id: "other", ...claimed }));
    await assertRefusedAs(unregisteredClient, request({ client_id: "other", ...claimed }), posted);
    const evil = "https://evil.example/callback";
    await assertRefusedAs(unregisteredRedirect, request({ redirect_uri: evil, ...claimed }));
    await assertRefusedAs(unregisteredRedirect, request({ redirect_uri: evil, ...claimed }), posted);
    for (const extra of [{ request_check: "client_refused" }, { request_check: "x", authorization: "{}" }]) {
      assert.equal((await ask(request(extra))).status, 200);
      assert.equal((await posted(request(extra))).status, 200);
    }
  });

  test("errors go to the redirect URI with state and iss", async () => {
    const cases: [Record<string, string | undefined>, string][] = [
      [{ code_challenge: undefined, code_challenge_method: undefined }, "invalid_request"],
      [{ code_challenge: undefined }, "invalid_request"],
      [{ code_challenge_method: undefined }, "invalid_request"],
      [{ code_challenge_method: "plain" }, "invalid_request"],
      [{ code_challenge: "short" }, "invalid_request"],
      [{ response_type: undefined }, "invalid_request"],
      [{ response_type: "token" }, "unsupported_response_type"],
      [{ scope: undefined }, "invalid_scope"],
      [{ scope: "profile openidx" }, "invalid_scope"],
      [{ prompt: "none" }, "login_required"],
      [{ prompt: "none login" }, "invalid_request"],
      [{ request: "x.y.z" }, "request_not_supported"],
      [{ request_uri: "https://client.example/r" }, "request_uri_not_supported"],
      [{ response_mode: "fragment" }, "invalid_request"],
      [{ response_mode: "form_post" }, "invalid_request"],
      [{ response_mode: "Query" }, "invalid_request"],
    ];
    for (const [change, error] of cases) assertErrorRedirect(await ask(request(change)), error);
    assert.equal(rows("login"), 0);
  });

  test("response_mode query is accepted", async () => {
    const started = await client.start(send, { response_mode: "query" });
    assert.equal(started.page.status, 200);
  });

  test("a POST is read from its form body alone", async () => {
    const { verifier, challenge } = client.pkce();
    const parameters = client.authorizationRequest(challenge);
    const page = await client.post(send, "/authorize?state=from-the-query", parameters);
    assert.equal(page.status, 200);
    const started = await client.startedBy(page, verifier);
    await client.login(send, started);
    const target = client.location(await client.consent(send, started));
    assert.equal(target.searchParams.get("state"), "state-1");
    const form = client.tokenRequest(target.searchParams.get("code") ?? "", verifier);
    assert.equal((await client.exchange(send, secret, form)).status, 200);

    await assertRefusedPage(await client.post(send, client.authorizePath(parameters), ""));
    await assertRefusedPage(await client.post(send, "/authorize", parameters, { "content-type": "text/plain" }));
    await assertRefusedPage(await client.post(send, "/authorize", "state=%ff"));
    assertErrorRedirect(
      await client.post(send, "/authorize", [...Object.entries(parameters), ["scope", "openid"]]),
      "invalid_request",
    );
  });

  test("a repeated parameter", async () => {
    assertErrorRedirect(await ask([...request({}), ["scope", "openid"]]), "invalid_request");
    assertErrorRedirect(await ask([...request({}), ["unknown", "1"], ["unknown", "2"]]), "invalid_request");
    assertErrorRedirect(await ask([...request({}), ["state", "state-2"]]), "invalid_request", null);
  });
});

describe("the browser that started a request", () => {
  test("another browser cannot sign in or consent", async () => {
    const mine = await client.start(send);
    const other = await client.start(send);
    await assertRefusedPage(await client.login(send, mine, "hanako", other.cookie));
    await assertRefusedPage(await client.login(send, mine, "hanako", ""));
    const twice = `${mine.cookie}; ${mine.cookie.split("=")[0]}=${other.cookie.split("=")[1]}`;
    await assertRefusedPage(await client.login(send, mine, "hanako", twice));
    assert.equal((await client.login(send, mine)).status, 200);
    await assertRefusedPage(await client.consent(send, mine, "allow", other.cookie));
    await assertRefusedPage(await client.consent(send, mine, "allow", ""));
    assert.equal((await client.consent(send, mine)).status, 303);
  });

  const finish = async (tab: client.Started, cookies: string): Promise<void> => {
    const target = client.location(await client.consent(send, tab, "allow", `${cookies}; ${tab.session}`));
    const form = client.tokenRequest(target.searchParams.get("code") ?? "", tab.verifier);
    assert.equal((await client.exchange(send, secret, form)).status, 200);
  };

  const joined = (...tabs: client.Started[]): string => tabs.map((tab) => tab.cookie).join("; ");

  // Each pair of tabs can be answered once, so each order opens a pair of its own.
  const bothFinish = async (open: () => Promise<[client.Started, client.Started]>): Promise<void> => {
    for (const reversed of [false, true]) {
      const [first, second] = await open();
      assert.notEqual(second.cookie.split("=")[0], first.cookie.split("=")[0]);
      assert.notEqual(second.cookie.split("=")[1], first.cookie.split("=")[1]);
      const cookies = joined(first, second);
      const tabs = reversed ? [second, first] : [first, second];
      for (const tab of tabs) assert.equal((await client.login(send, tab, "hanako", cookies)).status, 200);
      for (const tab of tabs) await finish(tab, cookies);
    }
  };

  test("two tabs opened one after the other go to the end in either order", async () => {
    await bothFinish(async () => {
      const first = await client.start(send);
      const { verifier, challenge } = client.pkce();
      const path = client.authorizePath(client.authorizationRequest(challenge));
      const second = await send(path, { headers: { cookie: first.cookie } });
      return [first, await client.startedBy(second, verifier)];
    });
  });

  test("two tabs opened at once without a cookie both go to the end", async () => {
    await bothFinish(() => Promise.all([client.start(send), client.start(send)]));
  });

  test("a second tab started by a POST from another site keeps the first one", async () => {
    await bothFinish(async () => {
      const first = await client.start(send);
      // A browser sends no SameSite=Lax cookie with such a POST.
      const { verifier, challenge } = client.pkce();
      const second = await client.post(send, "/authorize", client.authorizationRequest(challenge));
      return [first, await client.startedBy(second, verifier)];
    });
  });

  test("the cookie of another request is refused", async () => {
    const mine = await client.start(send);
    const other = await client.start(send);
    const renamed = `${mine.cookie.split("=")[0]}=${other.cookie.split("=")[1]}`;
    await assertRefusedPage(await client.login(send, mine, "hanako", renamed));
    const moved = `${other.cookie.split("=")[0]}=${mine.cookie.split("=")[1]}`;
    await assertRefusedPage(await client.login(send, { ...mine, binding: other.binding }, "hanako", moved));
    for (const binding of ["", "A".repeat(16), `${mine.binding}A`, "..", mine.request]) {
      await assertRefusedPage(await client.login(send, { ...mine, binding }, "hanako", mine.cookie));
    }
    assert.equal((await client.login(send, mine)).status, 200);
    await assertRefusedPage(await client.consent(send, mine, "allow", renamed));
    await assertRefusedPage(await client.consent(send, { ...mine, binding: other.binding }, "allow", moved));
    assert.equal((await client.consent(send, mine)).status, 303);
  });

  test("an answered consent removes the cookie of its request", async () => {
    for (const decision of ["allow", "deny"]) {
      const started = await client.start(send);
      await client.login(send, started);
      const answered = await client.consent(send, started, decision);
      // Consent is a use of the session, whose cookie is then set again.
      const [cleared, ...others] = answered.headers.getSetCookie();
      assert.equal(cleared, `${started.cookie.split("=")[0]}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`);
      assert.equal(others.length, decision === "allow" ? 1 : 0);
    }
  });

  test("the cookie is found among many others", async () => {
    const started = await client.start(send);
    const others = Array.from({ length: 900 }, (_, index) => `c${index}=1`).join("; ");
    const cookies = `${others}; ${started.cookie}`;
    assert.ok(cookies.length < 8192);
    assert.equal((await client.login(send, started, "hanako", cookies)).status, 200);
    assert.equal((await client.consent(send, started, "allow", `${cookies}; ${started.session}`)).status, 303);
  });

  test("each step happens once and in order", async () => {
    const started = await client.start(send);
    await assertRefusedPage(await client.consent(send, started));
    assert.equal((await client.login(send, started)).status, 200);
    await assertRefusedPage(await client.login(send, started, "taro"));
    assert.equal((await client.consent(send, started)).status, 303);
    await assertRefusedPage(await client.consent(send, started));
    await assertRefusedPage(await client.login(send, started));
    assert.equal(rows("code"), 1);
  });

  test("an unknown user, decision or request", async () => {
    const started = await client.start(send);
    const unknown = await client.login(send, started, "mallory");
    assert.equal(unknown.status, 200);
    assert.match(await unknown.text(), /The user name or the password is not correct\./);
    assert.equal(rows("session"), 0);
    await assertRefusedPage(await client.login(send, { ...started, request: "unknown" }));
    await client.login(send, started);
    await assertRefusedPage(await client.consent(send, started, "maybe"));
  });

  test("a request expires after ten minutes", async () => {
    const early = await client.start(send);
    const late = await client.start(send);
    now += 599_000;
    assert.equal((await client.login(send, early)).status, 200);
    now += 1_000;
    await assertRefusedPage(await client.consent(send, early));
    await assertRefusedPage(await client.login(send, late));
  });
});

describe("long values", () => {
  const nonceOf = (token: Record<string, unknown>): unknown =>
    JSON.parse(Buffer.from(String(token["id_token"]).split(".")[1] ?? "", "base64url").toString()).nonce;

  const throughToken = async (started: client.Started, state: string, nonce: string): Promise<void> => {
    assert.equal(started.page.status, 200);
    assert.equal((await client.login(send, started)).status, 200);
    const target = client.location(await client.consent(send, started));
    assert.equal(target.searchParams.get("state"), state);
    const form = client.tokenRequest(target.searchParams.get("code") ?? "", started.verifier);
    const issued = await client.exchange(send, secret, form);
    assert.equal(issued.status, 200);
    assert.equal(nonceOf(await json(issued)), nonce);
  };

  const longest = [
    "\u0001".repeat(512),
    '"'.repeat(512),
    "😀".repeat(128),
    `${"\u0001".repeat(254)}${'"'.repeat(254)}😀`,
  ];

  test("a nonce of 512 bytes reaches the ID Token", async () => {
    for (const nonce of longest) {
      assert.equal(Buffer.byteLength(nonce), 512);
      await throughToken(await client.start(send, { nonce }), "state-1", nonce);
    }
  });

  test("a longer nonce is refused to the redirect URI", async () => {
    for (const nonce of ["a".repeat(513), "\u0001".repeat(513), `${"😀".repeat(128)}a`, "\u0001".repeat(5000)]) {
      const parameters = { ...client.authorizationRequest(client.pkce().challenge), nonce };
      assertErrorRedirect(await client.post(send, "/authorize", parameters), "invalid_request");
    }
    assert.equal(rows("login"), 0);
  });

  test("the longest state and the longest nonce together", async () => {
    const nonce = "\u0001".repeat(512);
    for (const unit of ["\u0001", '"', "\\", " ", "😀", "a"]) {
      for (const method of ["GET", "POST"]) {
        const { verifier, challenge } = client.pkce();
        const base = { ...client.authorizationRequest(challenge), nonce, state: "" };
        const limit = method === "GET" ? 8192 - `${issuer}/authorize?`.length : 16384;
        const cost = new URLSearchParams({ x: unit }).toString().length - 2;
        const state = unit.repeat(Math.floor((limit - new URLSearchParams(base).toString().length) / cost));
        const parameters = { ...base, state };
        const page =
          method === "GET"
            ? await send(client.authorizePath(parameters))
            : await client.post(send, "/authorize", parameters);
        await throughToken(await client.startedBy(page, verifier), state, nonce);

        const over = { ...parameters, nonce: "a".repeat(513), state: state.slice(0, -2) };
        assertErrorRedirect(await client.post(send, "/authorize", over), "invalid_request", over.state);
      }
    }
  });
});

describe("the token endpoint", () => {
  test("a used code is refused and its access token is revoked", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const token = await json(await client.exchange(send, secret, client.tokenRequest(code, verifier)));
    const access = String(token["access_token"]);
    assert.equal((await client.userinfo(send, access)).status, 200);
    await refused(await client.exchange(send, secret, client.tokenRequest(code, verifier)), 400, "invalid_grant");
    const revoked = await client.userinfo(send, access);
    assert.equal(revoked.status, 401);
    assert.equal(revoked.headers.get("www-authenticate"), 'Bearer error="invalid_token"');
  });

  test("a replay after the code has expired still revokes", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const token = await json(await client.exchange(send, secret, client.tokenRequest(code, verifier)));
    now += 120_000;
    deleteExpired(sql, Math.floor(now / 1000));
    await refused(await client.exchange(send, secret, client.tokenRequest(code, verifier)), 400, "invalid_grant");
    assert.equal((await client.userinfo(send, String(token["access_token"]))).status, 401);
  });

  test("a replay with another verifier or redirect URI revokes nothing", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const token = await json(await client.exchange(send, secret, client.tokenRequest(code, verifier)));
    const wrong = client.tokenRequest(code, client.pkce().verifier);
    await refused(await client.exchange(send, secret, wrong), 400, "invalid_grant");
    const elsewhere = { ...client.tokenRequest(code, verifier), redirect_uri: "https://client.example/other" };
    await refused(await client.exchange(send, secret, elsewhere), 400, "invalid_grant");
    assert.equal((await client.userinfo(send, String(token["access_token"]))).status, 200);
  });

  test("a wrong code_verifier leaves the code unused", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const wrong = client.tokenRequest(code, client.pkce().verifier);
    await refused(await client.exchange(send, secret, wrong), 400, "invalid_grant");
    assert.equal(rows("token"), 0);
    assert.equal((await client.exchange(send, secret, client.tokenRequest(code, verifier))).status, 200);
  });

  test("a request without code_verifier is refused once the client is authenticated, and uses up nothing", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const { code_verifier: _, ...bare } = client.tokenRequest(code, verifier);
    await refused(await client.exchange(send, secret, bare), 400, "invalid_grant");
    const elsewhere = { ...bare, redirect_uri: "https://client.example/other" };
    await refused(await client.exchange(send, secret, elsewhere), 400, "invalid_grant");
    await refused(await client.exchange(send, "wrong", bare), 401, "invalid_client");
    await refused(await client.exchange(send, secret, { ...bare, code: "unknown" }), 400, "invalid_grant");
    assert.equal(rows("token"), 0);
    const issued = await client.exchange(send, secret, client.tokenRequest(code, verifier));
    assert.equal(issued.status, 200);
    const access = String((await json(issued))["access_token"]);
    await refused(await client.exchange(send, secret, bare), 400, "invalid_grant");
    assert.equal((await client.userinfo(send, access)).status, 200);
  });

  test("a code at the second of its end is expired", async () => {
    const before = await client.obtainCode(send);
    now += 59_000;
    assert.equal(
      (await client.exchange(send, secret, client.tokenRequest(before.code, before.verifier))).status,
      200,
    );
    const at = await client.obtainCode(send);
    now += 60_000;
    await refused(await client.exchange(send, secret, client.tokenRequest(at.code, at.verifier)), 400, "invalid_grant");
  });

  test("an access token at the second of its end is expired", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const token = await json(await client.exchange(send, secret, client.tokenRequest(code, verifier)));
    now += 599_000;
    assert.equal((await client.userinfo(send, String(token["access_token"]))).status, 200);
    now += 1_000;
    assert.equal((await client.userinfo(send, String(token["access_token"]))).status, 401);
  });

  test("client authentication", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const form = client.tokenRequest(code, verifier);
    const wrong = await client.exchange(send, "wrong", form);
    assert.equal(wrong.headers.get("www-authenticate"), 'Basic realm="token"');
    await refused(wrong, 401, "invalid_client");
    await refused(
      await client.post(send, "/token", form, { authorization: client.basic(secret, "other") }),
      401,
      "invalid_client",
    );
    await refused(await client.post(send, "/token", form), 401, "invalid_client");
    await refused(
      await client.post(send, "/token", { ...form, client_id: client.clientId, client_secret: secret }),
      401,
      "invalid_client",
    );
    await refused(await client.post(send, "/token", form, { authorization: "Basic !" }), 401, "invalid_client");
    await refused(await client.exchange(send, secret, { ...form, client_secret: secret }), 400, "invalid_request");
    await refused(await client.exchange(send, secret, { ...form, client_id: "other" }), 400, "invalid_request");
    const unknown = client.tokenRequest("unknown", verifier);
    await refused(await client.exchange(send, secret, unknown), 400, "invalid_grant");
    await refused(await client.exchange(send, "wrong", unknown), 401, "invalid_client");
    assert.equal((await client.exchange(send, secret, { ...form, client_id: client.clientId })).status, 200);
    await refused(await client.exchange(send, "wrong", form), 401, "invalid_client");
  });

  test("requests that are not well formed", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const form = client.tokenRequest(code, verifier);
    const { code: _, ...noCode } = form;
    const { grant_type: __, ...noGrant } = form;
    for (const bad of [noCode, noGrant, { ...form, code_verifier: "short" }]) {
      await refused(await client.exchange(send, secret, bad), 400, "invalid_request");
    }
    await refused(
      await client.exchange(send, secret, [...Object.entries(form), ["code", code]]),
      400,
      "invalid_request",
    );
    await refused(
      await client.exchange(send, secret, { ...form, grant_type: "password" }),
      400,
      "unsupported_grant_type",
    );
    await refused(
      await client.post(send, "/token", form, { authorization: client.basic(secret), "content-type": "text/plain" }),
      400,
      "invalid_request",
    );
    assert.equal((await client.exchange(send, secret, form)).status, 200);
  });

  test("of two exchanges at the same time only one succeeds", async () => {
    for (let round = 0; round < 10; round++) {
      const { code, verifier } = await client.obtainCode(send);
      const form = client.tokenRequest(code, verifier);
      const both = await Promise.all([client.exchange(send, secret, form), client.exchange(send, secret, form)]);
      assert.deepEqual(both.map((response) => response.status).sort(), [200, 400]);
    }
  });

  test("user info by POST takes the token from the Authorization header only", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const token = await json(await client.exchange(send, secret, client.tokenRequest(code, verifier)));
    const access = String(token["access_token"]);
    const posted = await send("/userinfo", { method: "POST", headers: { authorization: `Bearer ${access}` } });
    assert.equal(posted.status, 200);
    assert.deepEqual(await json(posted), { sub: "hanako" });
    const inBody = await client.post(send, "/userinfo", { access_token: access });
    assert.equal(inBody.status, 401);
    assert.equal(inBody.headers.get("www-authenticate"), "Bearer");
  });

  test("rows that have ended are refused before any sweep removes them", async () => {
    const waiting = await client.start(send);
    const unused = await client.obtainCode(send);
    const used = await client.obtainCode(send);
    const token = await json(await client.exchange(send, secret, client.tokenRequest(used.code, used.verifier)));
    now += 600_000;
    const kept = [rows("login"), rows("code"), rows("token")];
    await assertRefusedPage(await client.login(send, waiting));
    await refused(
      await client.exchange(send, secret, client.tokenRequest(unused.code, unused.verifier)),
      400,
      "invalid_grant",
    );
    assert.equal((await client.userinfo(send, String(token["access_token"]))).status, 401);
    assert.deepEqual([rows("login"), rows("code"), rows("token")], kept);
    assert.ok(kept.every((count) => count > 0));
  });

  test("user info takes the token from the Authorization header only", async () => {
    const { code, verifier } = await client.obtainCode(send);
    const token = await json(await client.exchange(send, secret, client.tokenRequest(code, verifier)));
    const queried = await send(`/userinfo?access_token=${String(token["access_token"])}`);
    assert.equal(queried.status, 401);
    assert.equal(queried.headers.get("www-authenticate"), "Bearer");
    assert.equal((await client.userinfo(send, "unknown")).status, 401);
    assert.equal((await client.userinfo(send, code)).status, 401);
  });
});

describe("hostile input", () => {
  test("no parameter of a request is shown in a page", async () => {
    const marker = `"><marker>'&`;
    const started = await client.start(send, { state: marker, nonce: marker, login_hint: marker, unknown: marker });
    const consentPage = await (await client.login(send, started)).text();
    const refusedPage = await (await client.login(send, { ...started, request: marker })).text();
    const unregistered = await send(
      client.authorizePath({ ...client.authorizationRequest("x"), redirect_uri: marker, client_id: marker }),
    );
    for (const page of [started.html, consentPage, refusedPage, await unregistered.text()]) {
      assert.ok(!page.includes("marker"), page);
    }
  });

  test("what reaches a page function is escaped", () => {
    // The host makes this value at random, so only a direct call can put markup in it.
    const hostile = `"><script>'&`;
    const escaped = "&quot;&gt;&lt;script&gt;&#39;&amp;";
    const asked = { content_type: null, authorization: null, cookie: null, body: "", query: "" };
    const env = { issuer, client_secret_digest: "", kid: "", n: "", e: "" };
    const call = (request: object, rowsGiven: unknown[], value: string, more: object = {}): string => {
      const made = core("decide", {
        request,
        now: 100,
        fresh: [
          { value, digest: "abcdefghijklmnop-key" },
          { value: "cookie", digest: "browser" },
        ],
        digests: ["abcdefghijklmnop-key", "browser", "source", "pair", "session", "secret"],
        rows: rowsGiven,
        ...more,
        env,
      }) as { result: { status: number; body: string } };
      assert.equal(made.result.status, 200);
      return made.result.body;
    };
    const query = new URLSearchParams(client.authorizationRequest(client.pkce().challenge)).toString();
    const signIn = call({ ...asked, method: "GET", path: "/authorize", query }, [], hostile, {
      request_check: "may_redirect",
      ruled: { reply: "sign_in_page", cookie: null, login_cookie: { value: "cookie", max_age: 600 }, subject: null },
    });
    const consentPage = call(
      {
        ...asked,
        method: "POST",
        path: "/login",
        content_type: "application/x-www-form-urlencoded",
        cookie: "__Host-lyren_login_abcdefghijklmnop=cookie",
        body: Buffer.from(new URLSearchParams({ request: hostile, binding: "abcdefghijklmnop", username: "hanako", password: "lyren-hanako" }).toString()).toString("base64url"),
      },
      [
        {
          browser: "browser",
          client: client.clientId,
          redirect_uri: client.redirectUri,
          challenge: "x",
          expires_at: 200,
          progress: "awaiting_user",
          language: "en",
        },
        null,
        null,
        null,
        null,
        null,
      ],
      "unused",
      {
        password_matched: true,
        ruled: { reply: "consent_page", cookie: { value: "cookie", max_age: 600 }, login_cookie: null, subject: "hanako" },
      },
    );
    for (const page of [signIn, consentPage]) {
      assert.ok(!page.includes("<script>"), page);
      assert.ok(page.includes(`value="${escaped}"`), page);
    }
  });

  test("text that needs escapes in JSON comes back as it was", async () => {
    const state = 'a"b\\c\n\u0001<é花😀> &=+%#';
    const started = await client.start(send, { state, nonce: state });
    await client.login(send, started);
    const target = client.location(await client.consent(send, started));
    assert.equal(target.searchParams.get("state"), state);
    const form = client.tokenRequest(target.searchParams.get("code") ?? "", started.verifier);
    const token = await json(await client.exchange(send, secret, form));
    const payload = String(token["id_token"]).split(".")[1] ?? "";
    assert.equal(JSON.parse(Buffer.from(payload, "base64url").toString()).nonce, state);
  });

  test("the claims are written as JSON.stringify writes them", async () => {
    const nonce = '\b\t\n\f\r\u0000\u001f\u007f"\\/<é花😀>\u2028';
    const started = await client.start(send, { nonce });
    await client.login(send, started);
    const target = client.location(await client.consent(send, started));
    const form = client.tokenRequest(target.searchParams.get("code") ?? "", started.verifier);
    const token = await json(await client.exchange(send, secret, form));
    const payload = Buffer.from(String(token["id_token"]).split(".")[1] ?? "", "base64url").toString();
    assert.equal(JSON.parse(payload).nonce, nonce);
    assert.equal(payload, JSON.stringify(JSON.parse(payload)));
  });

  test("broken percent escapes and bytes that are no UTF-8", async () => {
    const path = client.authorizePath(client.authorizationRequest(client.pkce().challenge));
    for (const tail of ["&x=%ff", "&x=%zz", "&x=%2", "&%c3=1"]) {
      await assertRefusedPage(await send(`${path}${tail}`));
    }
    const headers = { "content-type": "application/x-www-form-urlencoded", authorization: client.basic(secret) };
    for (const body of ["code=%ff", "code=%", new Uint8Array([99, 61, 255])]) {
      await refused(await send("/token", { method: "POST", headers, body }), 400, "invalid_request");
    }
    const badPair = `Basic ${Buffer.from([255, 58, 255]).toString("base64")}`;
    await refused(await client.post(send, "/token", "a=1", { authorization: badPair }), 401, "invalid_client");
  });

  test("inputs at the limits of length", async () => {
    const long = await client.start(send, { state: "é".repeat(600) });
    assert.equal(long.page.status, 200);
    await client.login(send, long);
    assert.equal(client.location(await client.consent(send, long)).searchParams.get("state"), "é".repeat(600));

    for (const state of [" ".repeat(7000), "!".repeat(2500)]) {
      const many = await client.start(send, { state });
      await client.login(send, many);
      assert.equal(client.location(await client.consent(send, many)).searchParams.get("state"), state);
    }
    const parameters = client.authorizationRequest(client.pkce().challenge);
    const fixed = new URLSearchParams({ ...parameters, state: "" }).toString().length;
    const largest = " ".repeat(16384 - fixed);
    const posted = await client.post(send, "/authorize", { ...parameters, state: largest });
    assert.equal(posted.status, 200);
    const large = await client.startedBy(posted, "");
    assert.equal((await client.login(send, large)).status, 200);
    assert.equal(client.location(await client.consent(send, large)).searchParams.get("state"), largest);

    const plus = await client.post(send, "/token", "+".repeat(16384), { authorization: client.basic(secret) });
    await refused(plus, 400, "invalid_request");

    const room = 8192 - `${issuer}/authorize?`.length;
    for (const query of ["a".repeat(room), "&".repeat(room), "a=1&".repeat(room >> 2), "%41".repeat(room / 3 | 0)]) {
      await assertRefusedPage(await send(`/authorize?${query}`));
    }
    assert.equal((await send(`/authorize?${"a".repeat(room + 1)}`)).status, 414);

    const headers = { authorization: client.basic(secret), cookie: "a=1;".repeat(2048) };
    for (const body of ["a".repeat(16384), "&".repeat(16384), "+".repeat(16384), "%41".repeat(5461)]) {
      await refused(await client.post(send, "/token", body, headers), 400, "invalid_request");
    }
    assert.equal((await client.post(send, "/token", "a".repeat(16385), headers)).status, 413);
    const bearer = `Bearer ${'"'.repeat(8000)}`;
    assert.equal((await send("/userinfo", { headers: { authorization: bearer, cookie: "\\".repeat(8192) } })).status, 401);
    const pair = `Basic ${Buffer.from("a".repeat(6000)).toString("base64")}`;
    await refused(await client.post(send, "/token", "a=1", { authorization: pair }), 401, "invalid_client");
  });
});

describe("the host", () => {
  const authorize = async (): Promise<number> =>
    (await send(client.authorizePath(client.authorizationRequest(client.pkce().challenge)))).status;

  test("a full table answers 503 and writes nothing", async () => {
    const { code, verifier } = await client.obtainCode(send);
    host = { ...host, maximumRows: { ...maximumRows, token: 0 } };
    const full = await client.exchange(send, secret, client.tokenRequest(code, verifier));
    assert.equal(full.status, 503);
    assertCommonHeaders(full);
    assert.equal(rows("token"), 0);
    host = { ...host, maximumRows };
    assert.equal((await client.exchange(send, secret, client.tokenRequest(code, verifier))).status, 200);
  });

  test("a full table of requests before a sign-in makes room and stays at its limit", async () => {
    const started = await client.start(send);
    host = { ...host, maximumRows: { ...maximumRows, login: 1 } };
    assert.equal(await authorize(), 200);
    assert.equal(rows("login"), 1);
    assert.equal((await client.login(send, started)).status, 400);
  });

  test("ended rows do not count toward a limit", async () => {
    const signedIn = async (): Promise<number> => {
      const started = await client.start(send);
      await client.login(send, started);
      return (await client.consent(send, started)).status;
    };
    host = { ...host, maximumRows: { ...maximumRows, code: 1 } };
    assert.equal(await signedIn(), 303);
    assert.equal(await signedIn(), 503);
    now += 60_000;
    assert.equal(await signedIn(), 303);
    assert.equal(rows("code"), 1);
    assert.equal(rows("setup"), 3);
  });

  test("a row that exists is updated however full its table is", async () => {
    const started = await client.start(send);
    host = { ...host, maximumRows: { ...maximumRows, login: 0, code: 1, token: 1 } };
    assert.equal((await client.login(send, started)).status, 200);
    const target = client.location(await client.consent(send, started));
    const form = client.tokenRequest(target.searchParams.get("code") ?? "", started.verifier);
    host = { ...host, maximumRows: { ...maximumRows, login: 0, code: 0, token: 1 } };
    const token = await json(await client.exchange(send, secret, form));
    host = { ...host, maximumRows: { ...maximumRows, login: 0, code: 0, token: 0 } };
    await refused(await client.exchange(send, secret, form), 400, "invalid_grant");
    assert.equal((await client.userinfo(send, String(token["access_token"]))).status, 401);
  });

  test("a write to a table without a limit fails", () => {
    const at = Math.floor(now / 1000);
    for (const table of ["setup", "other", "constructor"]) {
      const write = { table, key: "client_secret", value: "x", expires_at: at + 60 };
      assert.throws(() => sql.transaction(() => applyWrites(sql, [write], maximumRows, at)), /without a limit/);
    }
    assert.equal(rows("setup"), 3);
    assert.equal(rows("other") + rows("constructor"), 0);
  });

  test("a sweep is never set sooner than a minute ahead", () => {
    const at = 1_000_000_000;
    assert.equal(sweepTime(at / 1000 - 5, at), at + 60_000);
    assert.equal(sweepTime(at / 1000 + 1, at), at + 60_000);
    assert.equal(sweepTime(at / 1000 + 600, at), at + 600_000);
  });

  test("expired rows are deleted and the setup stays", async () => {
    await client.obtainCode(send);
    assert.equal(nextExpiry(sql), Math.floor(now / 1000) + 60);
    deleteExpired(sql, Math.floor(now / 1000) + 600);
    assert.equal(rows("login") + rows("code") + rows("token"), 0);
    assert.equal(rows("setup"), 3);
    assert.equal(nextExpiry(sql), Math.floor(now / 1000) + 900);
    deleteExpired(sql, Math.floor(now / 1000) + 87_060);
    assert.equal(rows("session") + rows("throttle"), 0);
    assert.equal(rows("setup"), 3);
    assert.equal(nextExpiry(sql), undefined);
  });

  test("the Wasm module keeps working after many calls and after a failure", () => {
    const asked = {
      method: "GET",
      path: "/userinfo",
      query: "",
      body: "",
      content_type: null,
      authorization: "Bearer a",
      cookie: null,
    };
    for (let i = 0; i < 2000; i++) core("plan", { ...asked, query: "a".repeat(1000) });
    assert.throws(() => core("plan", { ...asked, authorization: `Bearer ${"a".repeat(400_000)}` }), CoreFailure);
    assert.throws(() => core("plan", "a".repeat(600_000)), CoreFailure);
    assert.deepEqual(core("plan", asked), {
      digests: ["a"],
      lookups: [
        { table: "token", digest: 0 },
        { table: "session", row: 0, field: "session" },
        { table: "code", row: 0, field: "code" },
      ],
    });
  });
});
