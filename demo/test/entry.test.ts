import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { clientCookiePrefix, keptPerPrefix, loginCookiePrefix, longestCookie, ownCookies } from "../worker/app/cookies.ts";
import { enter, type Routes } from "../worker/app/entry.ts";
import { rateKey } from "../worker/app/rate.ts";

describe("the entry of the Worker", () => {
  const counting = (limit: number): { routes: Routes; keys: string[]; forwarded: () => number } => {
    const keys: string[] = [];
    let forwarded = 0;
    const routes: Routes = {
      limiter: {
        limit: async ({ key }) => {
          keys.push(key);
          return { success: keys.filter((kept) => kept === key).length <= limit };
        },
      },
      client: async () => new Response("client"),
      provider: async () => {
        forwarded += 1;
        return new Response("ok");
      },
    };
    return { routes, keys, forwarded: () => forwarded };
  };
  const from = (address: string): Request =>
    new Request("https://op.example/token", { method: "POST", headers: { "cf-connecting-ip": address } });

  test("a refused request gets 429 and does not reach the provider", async () => {
    const { routes, forwarded } = counting(60);
    for (let i = 0; i < 60; i++) assert.equal((await enter(from("192.0.2.1"), routes)).status, 200);
    const refused = await enter(from("192.0.2.1"), routes);
    assert.equal(refused.status, 429);
    assert.equal(refused.headers.get("retry-after"), "60");
    assert.equal(refused.headers.get("cache-control"), "no-store");
    assert.ok(!(await refused.text()).includes("192.0.2.1"));
    assert.equal(forwarded(), 60);
  });

  test("the client has the start page and its own paths, and the provider the rest", async () => {
    const { routes, keys } = counting(60);
    const answer = async (path: string): Promise<string> =>
      (await enter(new Request(`https://op.example${path}`), routes)).text();
    for (const path of ["/", "/client/start", "/client/callback?code=a"]) assert.equal(await answer(path), "client", path);
    for (const path of ["/authorize", "/token", "/clients", "/jwks"]) assert.equal(await answer(path), "ok", path);
    assert.equal(keys.length, 7);
  });

  test("a failing limiter stops the request", async () => {
    const { routes, forwarded } = counting(1);
    const failing: Routes = { ...routes, limiter: { limit: async () => Promise.reject(new Error("down")) } };
    assert.equal((await enter(from("192.0.2.1"), failing)).status, 500);
    assert.equal(forwarded(), 0);
  });

  const cookies = (prefix: string, count: number): string[] =>
    Array.from({ length: count }, (_, index) => `${prefix}${index}=value`);

  test("only the newest cookies of each prefix pass, and no other name", () => {
    assert.equal(keptPerPrefix, 16);
    const login = cookies(loginCookiePrefix, 200);
    const client = cookies(clientCookiePrefix, 40);
    const header = ["other=1", ...login.slice(0, 100), ...client, `big=${"x".repeat(20_000)}`, ...login.slice(100)];
    assert.equal(ownCookies(header.join("; ")), [...client.slice(-16), ...login.slice(-16)].join("; "));
    assert.equal(ownCookies(`${loginCookiePrefix}a="\\ ; ${clientCookiePrefix}`), `${loginCookiePrefix}a="\\; ${clientCookiePrefix}`);
    assert.equal(ownCookies("other=1; __Host-lyren_browser=a"), "");
    assert.equal(ownCookies(""), "");
  });

  test("a cookie over the length limit is dropped and takes no place", () => {
    const exact = `${loginCookiePrefix}a=`.padEnd(longestCookie, "v");
    const over = `${exact}v`;
    const login = cookies(loginCookiePrefix, 16);
    assert.equal(ownCookies(`${over}; ${exact}`), exact);
    assert.equal(ownCookies([...login, over].join("; ")), login.join("; "));
  });

  test("the client and the provider get the kept cookies and the body", async () => {
    const seen: [string | null, string][] = [];
    const record = async (request: Request): Promise<Response> => {
      seen.push([request.headers.get("cookie"), await request.text()]);
      return new Response("ok");
    };
    const routes: Routes = { limiter: { limit: async () => ({ success: true }) }, client: record, provider: record };
    const ask = (path: string, cookie: string): Promise<Response> =>
      enter(new Request(`https://op.example${path}`, { method: "POST", headers: { cookie }, body: "a=1" }), routes);
    await ask("/client/exchange", `other=1; ${clientCookiePrefix}a=1`);
    await ask("/token", `other=1; ${loginCookiePrefix}a=1`);
    await ask("/token", "other=1");
    assert.deepEqual(seen, [
      [`${clientCookiePrefix}a=1`, "a=1"],
      [`${loginCookiePrefix}a=1`, "a=1"],
      [null, "a=1"],
    ]);
  });

  test("an IPv6 address counts as its /64", () => {
    const same = ["2001:db8:1:2::1", "2001:0db8:0001:0002:ffff:ffff:ffff:ffff", "2001:DB8:1:2:3:4:5:6"];
    for (const address of same) assert.equal(rateKey(address), "2001:db8:1:2::/64", address);
    assert.equal(rateKey("2001:db8:1:3::1"), "2001:db8:1:3::/64");
    assert.equal(rateKey("2001:db8::1"), "2001:db8:0:0::/64");
    assert.equal(rateKey("::1"), "0:0:0:0::/64");
    assert.equal(rateKey("192.0.2.1"), "192.0.2.1");
    assert.equal(rateKey("::ffff:192.0.2.1"), "192.0.2.1");
    assert.equal(rateKey(null), "unknown");
  });
});
