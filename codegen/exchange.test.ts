import assert from "node:assert/strict";
import { test } from "node:test";
import {
  apply,
  authorizationCode,
  checkClient,
  checkRedirect,
  checkVerifier,
  clearedTally,
  clientId,
  count,
  countedOnce,
  decide,
  initial,
  put,
  round,
  rule,
  stateCodesAt,
  stateTokensAt,
  time,
  tokenId,
  type CodeState,
  type Parsed,
  type State,
} from "../generated/typescript/exchange.ts";

const accept = <Value>(parsed: Parsed<Value>): Value => {
  assert.equal(parsed.kind, "ok");
  if (parsed.kind !== "ok") throw new Error("rejected");
  return parsed.value;
};

const code = accept(authorizationCode("code"));
const unused: CodeState = {
  kind: "unused",
  value: {
    client: accept(clientId("client")),
    expiresAt: accept(time(2)),
    version: "oauth_2_1",
    challenge: "with_challenge",
    kind: "confidential",
  },
};

test("identifiers reject an empty string", () => {
  for (const create of [authorizationCode, clientId, tokenId]) {
    assert.deepEqual(create(""), { kind: "rejected" });
    assert.deepEqual(create("a"), { kind: "ok", value: "a" });
  }
});

test("a time rejects everything but a safe integer from 0", () => {
  for (const value of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53]) {
    assert.deepEqual(time(value), { kind: "rejected" });
  }
  for (const value of [0, Number.MAX_SAFE_INTEGER]) {
    assert.deepEqual(time(value), { kind: "ok", value });
  }
});

test("passing time beyond the safe integers throws instead of rounding", () => {
  const last: State = { ...initial, clock: accept(time(Number.MAX_SAFE_INTEGER)) };
  assert.throws(() => apply(last, { kind: "time_passed" }), RangeError);
});

test("a count and a round reject everything but a safe integer from 0", () => {
  for (const create of [count, round]) {
    for (const value of [-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53]) {
      assert.deepEqual(create(value), { kind: "rejected" });
    }
    for (const value of [0, Number.MAX_SAFE_INTEGER]) {
      assert.deepEqual(create(value), { kind: "ok", value });
    }
  }
});

test("counting beyond the safe integers throws instead of rounding", () => {
  const until = accept(time(1));
  const full = { made: accept(count(Number.MAX_SAFE_INTEGER)), until, round: accept(round(0)) };
  assert.throws(() => countedOnce(full), RangeError);
  const last = { made: accept(count(0)), until, round: accept(round(Number.MAX_SAFE_INTEGER)) };
  assert.throws(() => clearedTally(until, { kind: "tally_held", value: last }), RangeError);
});

test("a key that a table does not have reads as the initial value", () => {
  assert.deepEqual(stateCodesAt(initial.codes, code), { kind: "absent" });
  assert.deepEqual(stateTokensAt(initial.tokens, accept(tokenId("token"))), { kind: "no_token" });
});

test("an update writes a copy and keeps the original", () => {
  const table = put(initial.codes, code, unused);
  assert.deepEqual([...table], [[code, unused]]);
  assert.equal(initial.codes.size, 0);

  const issued = apply(initial, {
    kind: "code_issued",
    value: {
      code,
      client: accept(clientId("client")),
      expiresAt: accept(time(2)),
      version: "oauth_2_1",
      challenge: "with_challenge",
      kind: "confidential",
      nonce: "without_nonce",
    },
  });
  assert.deepEqual([...issued.codes], [[code, unused]]);
  assert.equal(initial.codes.size, 0);
});

const SECRET = "secret-identifier";

const throwsWithout = (run: () => unknown, message: string): void => {
  assert.throws(run, (error) => {
    assert.ok(error instanceof Error);
    assert.equal(error.message, message);
    assert.doesNotMatch(String(error.stack), /secret/);
    return true;
  });
};

const forged =
  (run: (...values: never[]) => unknown, ...values: readonly unknown[]): (() => unknown) =>
  () =>
    Reflect.apply(run, undefined, values);

const presentation = {
  code: SECRET,
  client: SECRET,
  token: SECRET,
  authentication: "authenticated",
  redirect: "same_redirect_uri",
  verifier: "verifier_matches",
};
const exchange = { kind: "exchange_code", value: presentation };
const unknown = { kind: SECRET, value: { code: SECRET, token: SECRET } };
const replay = { kind: "replay_detected", value: { code: SECRET, token: SECRET } };

test("a command or an event of no declared kind is not named in the error", () => {
  throwsWithout(forged(rule, initial, unknown), "unexpected Command");
  throwsWithout(forged(apply, initial, unknown), "unexpected Event");
});

test("a value inside a state is not named in the error", () => {
  const codes = { ...initial, codes: new Map([[SECRET, unknown]]) };
  throwsWithout(forged(rule, codes, exchange), "unexpected CodeState");
  const tokens = { ...initial, tokens: new Map([[SECRET, unknown]]) };
  throwsWithout(forged(apply, tokens, replay), "unexpected TokenSlot");
});

test("a string that is not in a union is not named in the error", () => {
  const command = { ...exchange, value: { ...presentation, authentication: SECRET } };
  throwsWithout(forged(rule, initial, command), "unexpected ClientAuthentication");
  throwsWithout(
    forged(decide, SECRET, SECRET, SECRET, SECRET, SECRET, SECRET),
    "unexpected ClientCheck",
  );
  throwsWithout(
    forged(decide, "client_accepted", SECRET, SECRET, SECRET, SECRET, SECRET),
    "unexpected ClientMatch",
  );
  throwsWithout(forged(checkClient, SECRET, SECRET, SECRET), "unexpected ClientAuthentication");
  throwsWithout(forged(checkRedirect, SECRET, "no_redirect_uri"), "unexpected OauthVersion");
  throwsWithout(forged(checkRedirect, SECRET, SECRET), "unexpected RedirectMatch");
});

test("a clock that is not a number is not named in the error", () => {
  const state = { ...initial, clock: SECRET };
  throwsWithout(forged(apply, state, { kind: "time_passed" }), "not a time");
});

test("a table that is not a map is not named in the error", () => {
  const issuance = { code: SECRET, client: SECRET, expiresAt: 2, version: SECRET };
  const issued = { kind: "code_issued", value: issuance };
  const listed = { ...initial, codes: [SECRET] };
  throwsWithout(forged(apply, listed, issued), "unexpected table");
  const written = { ...initial, codes: SECRET };
  throwsWithout(forged(apply, written, issued), "unexpected table");
  assert.throws(forged(rule, written, exchange), (error) => {
    assert.ok(error instanceof TypeError);
    assert.doesNotMatch(String(error.stack), /secret/);
    return true;
  });
});

test("an exchange is answered as the composed checks decide, for every combination", () => {
  const owner = accept(clientId("client"));
  const token = accept(tokenId("token"));
  const clients = { same_client: owner, different_client: accept(clientId("other")) };
  const ends = { in_time: accept(time(1)), expired: accept(time(0)) };
  const replies = {
    redeem: ["accepted", "code_exchanged"],
    report_replay: ["invalid_grant", "replay_detected"],
    reject_client: ["invalid_client", "no_event"],
    reject_grant: ["invalid_grant", "no_event"],
    reject_request: ["invalid_request", "no_event"],
  } as const;
  const seen = new Set<string>();
  let count = 0;
  for (const version of ["oauth_2_0", "oauth_2_1"] as const)
  for (const kind of ["confidential", "public"] as const)
  for (const challenge of ["with_challenge", "without_challenge"] as const)
  for (const timeliness of ["in_time", "expired"] as const) {
    const granted = { client: owner, expiresAt: ends[timeliness], version, challenge, kind };
    const issued = apply(initial, { kind: "code_issued", value: { code, ...granted, nonce: "with_nonce" } });
    const redeemed = apply(issued, { kind: "code_exchanged", value: { code, granted, token } });
    for (const [status, state] of [["code_unused", issued], ["code_redeemed", redeemed]] as const)
    for (const match of ["same_client", "different_client"] as const)
    for (const authentication of ["authenticated", "no_credentials", "unauthenticated"] as const)
    for (const redirect of ["same_redirect_uri", "different_redirect_uri", "no_redirect_uri"] as const)
    for (const verifier of ["verifier_matches", "verifier_differs", "no_verifier"] as const) {
      const redemption = decide(
        checkClient(match, kind, authentication),
        match,
        status,
        checkRedirect(version, redirect),
        checkVerifier(version, kind, challenge, verifier),
        timeliness,
      );
      const value = { code, client: clients[match], token: accept(tokenId("fresh")), authentication, redirect, verifier };
      const { reply, outcome } = rule(state, { kind: "exchange_code", value });
      const event = outcome.kind === "happened" ? outcome.value.kind : outcome.kind;
      assert.deepEqual(
        [reply, event],
        replies[redemption],
        [version, kind, challenge, timeliness, status, match, authentication, redirect, verifier].join(" "),
      );
      seen.add(redemption);
      count++;
    }
  }
  assert.equal(count, 2 ** 6 * 3 ** 3);
  assert.deepEqual([...seen].sort(), Object.keys(replies).sort());
});
