import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  browserOf,
  Issuer,
  KeyId,
  logoutOf,
  SecretDigest,
  sessionOf,
  timeOf,
} from "../worker/app/provider/domain/brand.ts";
import {
  Current,
  Hint,
  Logout,
  Wanted,
  type Answered,
  type LogoutOutcome,
  type Requested,
} from "../worker/app/provider/domain/logout.ts";
import type { HintSignature, SessionId, Time } from "../worker/app/provider/domain/rules.ts";
import { PresentedCookie } from "../worker/app/provider/domain/session-cookie.ts";
import { Session } from "../worker/app/provider/domain/session.ts";

const must = <Value>(value: Value | undefined): Value => {
  assert.ok(value !== undefined);
  return value;
};

const issuer = must(Issuer("https://op.example"));
const ownKey = must(KeyId("key-1"));
const signedOut = "https://op.example/client/signed-out";
const now = must(timeOf(100_000));
const later = (seconds: number): Time => must(timeOf(now + seconds));
const logoutId = must(logoutOf("logout-1"));
const browser = must(browserOf("browser-1"));
const otherBrowser = must(browserOf("browser-2"));
const hanakoId = must(sessionOf("session-hanako"));
const taroId = must(sessionOf("session-taro"));
const secret = must(SecretDigest("s".repeat(43)));
const otherSecret = must(SecretDigest("o".repeat(43)));

const sessionRow = (subject: string, usedAt: number = now - 10): Record<string, unknown> => ({
  status: "ongoing",
  subject,
  auth_time: usedAt,
  used_at: usedAt,
  expires_at: now + 10_000,
  clients: [],
  secret,
});
const hanako = Session.restore(hanakoId, sessionRow("hanako"));
const taro = Session.restore(taroId, sessionRow("taro"));

const cookie = must(PresentedCookie.parse({ id: "cookie-1", secret: "secret-1" }));
const signedIn = (id: SessionId, session: Session | null, presented = secret): Current =>
  Current.of(id, session, cookie, presented);
const asHanako = signedIn(hanakoId, hanako);
const asTaro = signedIn(taroId, taro);
const anonymous = Current.of(hanakoId, null, null, secret);

const claims = { alg: "RS256", kid: "key-1", iss: "https://op.example", sub: "hanako", aud: "demo-client" };
const hintOf = (facts: unknown, signature: HintSignature = "signature_verified") =>
  Hint.parse(facts, signature, ownKey, issuer);
const wantedOf = (facts: { client_id?: unknown; post_logout_redirect_uri?: unknown; state?: unknown } = {}) => {
  const parsed = Wanted.parse({ client_id: null, post_logout_redirect_uri: null, state: null, ...facts }, issuer);
  assert.ok(parsed.kind === "ok");
  return parsed.value;
};
const returning = wantedOf({ post_logout_redirect_uri: signedOut, state: "out-1" });
const back = { redirectUri: signedOut, state: "out-1" };

const request = (given: Partial<Requested> = {}): LogoutOutcome => {
  const outcome = Logout.request({
    now,
    hint: hintOf(claims),
    wanted: returning,
    language: "ja",
    current: asHanako,
    logout: logoutId,
    browser,
    row: null,
    ...given,
  });
  assert.ok(outcome.kind === "ok");
  return outcome.value;
};

const answer = (row: unknown, given: Partial<Answered> = {}): LogoutOutcome => {
  const outcome = Logout.answer({
    now,
    logout: logoutId,
    row,
    browser,
    shown: hanakoId,
    decision: "logout_confirmed",
    current: asHanako,
    target: hanako,
    ...given,
  });
  assert.ok(outcome.kind === "ok");
  return outcome.value;
};

const writesOf = (outcome: LogoutOutcome) => {
  assert.ok(outcome.kind !== "refused");
  return outcome.writes;
};
const rowOf = (outcome: LogoutOutcome): unknown => {
  const write = writesOf(outcome).find(({ table }) => table === "logout");
  assert.ok(write !== undefined);
  return JSON.parse(JSON.stringify(write.value)) as unknown;
};
const sessionWrites = (outcome: LogoutOutcome) => writesOf(outcome).filter(({ table }) => table === "session");
const endedHanako = {
  table: "session",
  key: hanakoId,
  value: { status: "ended", expires_at: now + 660 },
  expires_at: now + 660,
};

describe("the row of a sign-out in the domain", () => {
  const staying = {
    browser,
    target: hanakoId,
    expires_at: now + 600,
    progress: "awaiting_answer",
    language: "ja",
  };
  const leaving = { ...staying, redirect_uri: signedOut, state: "out-1" };

  test("is written as it was read", () => {
    const rows = [staying, leaving, { ...leaving, state: null }];
    for (const progress of ["awaiting_answer", "signed_out", "kept_signed_in"]) rows.push({ ...leaving, progress });
    for (const row of rows) {
      const held = Logout.restore(logoutId, row);
      assert.ok(held !== null);
      assert.deepEqual(Logout.row(held), { table: "logout", key: logoutId, value: row, expires_at: now + 600 });
    }
    assert.equal(Logout.restore(logoutId, { ...leaving, progress: "signed_out" })?.record.progress, "logout_done");
    assert.equal(Logout.restore(logoutId, staying)?.record.leaving.kind, "stays");
    assert.equal(Logout.restore(logoutId, leaving)?.record.leaving.kind, "returns_to");
  });

  test("is not read with a missing or an unknown value", () => {
    const without = (name: string): unknown =>
      Object.fromEntries(Object.entries(leaving).filter(([key]) => key !== name));
    const unreadable = [
      null,
      "row",
      ...["browser", "target", "expires_at", "progress", "language", "state"].map(without),
      { ...leaving, browser: "" },
      { ...leaving, target: 1 },
      { ...leaving, expires_at: -1 },
      { ...leaving, progress: "logout_done" },
      { ...leaving, language: "fr" },
      { ...leaving, redirect_uri: null },
      { ...leaving, state: 1 },
    ];
    for (const row of unreadable) {
      assert.equal(Logout.restore(logoutId, row), null, JSON.stringify(row));
      assert.deepEqual(answer(row), { kind: "refused", language: null, presence: "signed_in" });
    }
  });
});

describe("the request to sign out", () => {
  test("refuses a hint that cannot be trusted", () => {
    const untrusted = [
      hintOf(claims, "signature_unverified"),
      hintOf("unreadable"),
      ...[
        { alg: "HS256" },
        { alg: null },
        { kid: "key-2" },
        { kid: null },
        { iss: "https://other.example" },
        { iss: null },
        { sub: "" },
        { sub: null },
        { aud: "" },
        { aud: null },
        { aud: ["demo-client"] },
        { aud: "other-client" },
      ].map((wrong) => hintOf({ ...claims, ...wrong })),
    ];
    for (const hint of untrusted) assert.deepEqual(request({ hint }), { kind: "refused", language: "ja", presence: "signed_in" });
  });

  test("refuses another client and an unregistered URI", () => {
    const hint = hintOf(null);
    const other = wantedOf({ client_id: "other-client" });
    const elsewhere = wantedOf({ post_logout_redirect_uri: `${signedOut}/` });
    const refused = { kind: "refused", language: "ja", presence: "signed_in" };
    assert.deepEqual(request({ hint, wanted: other }), refused);
    assert.deepEqual(request({ hint, wanted: elsewhere }), refused);
    assert.deepEqual(request({ wanted: other }), refused);
    assert.deepEqual(request({ wanted: elsewhere }), refused);
  });

  test("returns with the state for a hint and the registered URI, and stays without a hint", () => {
    assert.deepEqual(request({ current: anonymous }), {
      kind: "completed",
      back,
      session: "session_untouched",
      language: "ja",
      writes: [],
    });
    assert.deepEqual(request({ current: anonymous, hint: hintOf(null) }), {
      kind: "completed",
      back: null,
      session: "session_untouched",
      language: "ja",
      writes: [],
    });
  });

  test("completes without a write when no session is valid", () => {
    const idle = Session.restore(hanakoId, sessionRow("hanako", now - 90_000));
    const ended = Session.restore(hanakoId, { status: "ended", expires_at: now + 10 });
    const invalid = [
      anonymous,
      signedIn(hanakoId, idle),
      signedIn(hanakoId, ended),
      signedIn(hanakoId, hanako, otherSecret),
    ];
    for (const current of invalid) {
      const outcome = request({ current });
      assert.equal(outcome.kind, "completed");
      assert.deepEqual(writesOf(outcome), []);
    }
  });

  test("always asks when the session is valid", () => {
    for (const hint of [hintOf(claims), hintOf(null)]) {
      const outcome = request({ hint, language: "en" });
      assert.ok(outcome.kind === "confirmation");
      assert.deepEqual([outcome.shown, outcome.user, outcome.language], [hanakoId, "hanako", "en"]);
      assert.equal(outcome.writes.length, 1);
      assert.equal(outcome.writes[0]?.expires_at, now + 600);
    }
  });

  test("fails for an identifier in use, whether its row can be read or not", () => {
    for (const row of [rowOf(request()), {}, "row"]) {
      const outcome = Logout.request({
        now,
        hint: hintOf(claims),
        wanted: returning,
        language: "ja",
        current: asHanako,
        logout: logoutId,
        browser,
        row,
      });
      assert.deepEqual(outcome, { kind: "err", error: "logout_number_in_use" });
    }
  });
});

describe("the answer to a confirmation", () => {
  const asked = (): unknown => rowOf(request());

  test("ends the target when confirmed", () => {
    const outcome = answer(asked());
    assert.ok(outcome.kind === "completed");
    assert.deepEqual([outcome.back, outcome.session, outcome.language], [back, "session_closed", "ja"]);
    assert.deepEqual(sessionWrites(outcome), [endedHanako]);
    assert.equal((rowOf(outcome) as { progress: string }).progress, "signed_out");
  });

  test("ends the target when the cookie is gone", () => {
    assert.deepEqual(sessionWrites(answer(asked(), { current: anonymous })), [endedHanako]);
  });

  test("keeps the session and does not return when canceled", () => {
    const outcome = answer(asked(), { decision: "logout_canceled" });
    assert.equal(outcome.kind, "canceled");
    assert.deepEqual(sessionWrites(outcome), []);
    assert.equal((rowOf(outcome) as { progress: string }).progress, "kept_signed_in");
    assert.deepEqual(answer(rowOf(outcome)), { kind: "refused", language: "ja", presence: "signed_in" });
  });

  test("stays when canceled without a session", () => {
    const outcome = answer(asked(), { decision: "logout_canceled", current: anonymous });
    assert.ok(outcome.kind === "completed");
    assert.deepEqual([outcome.back, outcome.session], [null, "session_untouched"]);
    assert.equal("redirect_uri" in (rowOf(outcome) as object), false);
  });

  test("is refused from another browser and after the confirmation expired", () => {
    const row = asked();
    assert.deepEqual(answer(row, { browser: otherBrowser }), { kind: "refused", language: "ja", presence: "signed_in" });
    assert.deepEqual(answer(row, { now: later(600) }), { kind: "refused", language: "ja", presence: "signed_in" });
    assert.equal(answer(row, { now: later(599) }).kind, "completed");
    assert.deepEqual(answer(null), { kind: "refused", language: null, presence: "signed_in" });
  });

  test("shows the new session instead of ending it after another user signed in", () => {
    const outcome = answer(asked(), { current: asTaro });
    assert.ok(outcome.kind === "confirmation");
    assert.deepEqual([outcome.shown, outcome.user], [taroId, "taro"]);
    assert.deepEqual(sessionWrites(outcome), []);
    const moved = rowOf(outcome) as { target: string; expires_at: number; redirect_uri: string; state: string };
    assert.deepEqual(
      [moved.target, moved.expires_at, moved.redirect_uri, moved.state],
      [taroId, now + 600, signedOut, "out-1"],
    );
  });

  test("never ends the new session for the page that showed the old one", () => {
    const moved = rowOf(answer(asked(), { current: asTaro }));
    const again = answer(moved, { current: asTaro, target: taro });
    assert.ok(again.kind === "confirmation");
    assert.deepEqual([again.shown, again.user], [taroId, "taro"]);
    assert.deepEqual(sessionWrites(again), []);

    const confirmed = answer(rowOf(again), { current: asTaro, target: taro, shown: taroId });
    assert.ok(confirmed.kind === "completed");
    assert.equal(confirmed.session, "session_closed");
    assert.deepEqual(sessionWrites(confirmed), [{ ...endedHanako, key: taroId }]);
  });

  test("completes a repeated confirmation with the same return when no session is valid", () => {
    const done = rowOf(answer(asked()));
    const ended = Session.restore(hanakoId, endedHanako.value);
    const repeated = answer(done, { current: signedIn(hanakoId, ended), target: ended });
    assert.ok(repeated.kind === "completed");
    assert.deepEqual([repeated.back, repeated.session], [back, "session_untouched"]);
    assert.deepEqual(sessionWrites(repeated), []);
    assert.deepEqual(answer(done, { current: asTaro }), { kind: "refused", language: "ja", presence: "signed_in" });
    assert.deepEqual(answer(done, { decision: "logout_canceled", current: anonymous }), {
      kind: "refused",
      language: "ja",
      presence: "nobody",
    });
  });
});
