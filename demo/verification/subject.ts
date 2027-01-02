import { Cause } from "../../plugins/typescript/contract/brand.ts";
import { FUTURE, TokenSeen, type Subject as ConformanceSubject } from "../../plugins/typescript/contract/conformance.ts";
import { err, ok, type Result } from "../../plugins/typescript/contract/result.ts";
import type { Binding } from "../../plugins/typescript/contract/rule-judge.ts";
import type { AuthorizationCode, CodeChallenge, Time } from "../../plugins/typescript/contract/rules.ts";
import { separately, StorageError, type Classify } from "../../plugins/typescript/contract/storage.ts";
import { codeStorage } from "../worker/app/provider/code-storage.ts";
import { Challenge, Nonce, RedirectUri, Scope, SessionKey, Subject, timeOf } from "../worker/app/provider/domain/brand.ts";
import { Code, type Attributes, type UnusedCode, type UsedCode } from "../worker/app/provider/domain/code.ts";
import { Token } from "../worker/app/provider/domain/token.ts";
import { readToken } from "../worker/plugins/authorization-code.ts";
import { maximumRows, type Sql } from "../worker/plugins/store.ts";

const known = <Value>(value: Value | undefined): Value => {
  if (value === undefined) throw new TypeError("the verification built an invalid value");
  return value;
};

// FNV-1a
const seedOf = (code: AuthorizationCode): number =>
  Array.from(code).reduce(
    (hash, character) => Math.imul(hash ^ (character.codePointAt(0) ?? 0), 0x01000193) >>> 0,
    0x811c9dc5,
  );

const spellingOf = (seed: number): string => seed.toString(16).padStart(8, "0");

// Every attribute depends on the code, so that a storage which keeps a fixed value is found.
const attributesOf = (code: AuthorizationCode, challenge: CodeChallenge): Attributes => {
  const seed = seedOf(code);
  const spelling = spellingOf(seed);
  const digest = spelling.repeat(6).slice(0, 43);
  return {
    redirectUri: known(RedirectUri(`https://client.example/${spelling}`)),
    challenge: challenge === "with_challenge" ? known(Challenge(digest)) : null,
    subject: known(Subject(`subject-${spelling}`)),
    nonce: seed % 2 === 0 ? known(Nonce(`nonce-${spelling}`)) : null,
    scope: known(Scope(`openid s${spelling}`)),
    authTime: known(timeOf(seed)),
    session: seed % 3 === 0 ? null : known(SessionKey(digest)),
  };
};

// The storage sweeps by the real time, so no row of the run may end before FUTURE.
const tokenExpiryOf = (code: AuthorizationCode): Time => known(timeOf(FUTURE + seedOf(code)));

export const binding: Binding<UnusedCode, UsedCode> = {
  granted: ({ code, client, expiresAt, version, challenge, kind }) =>
    Code.unused(
      code,
      { kind: "unused", value: { client, expiresAt, version, challenge, kind } },
      attributesOf(code, challenge),
    ),
  spent: (code, granted, token) =>
    Code.used(
      code,
      { kind: "used", value: { granted: Code.granted(granted), token } },
      granted,
      tokenExpiryOf(code),
    ),
  grantOf: Code.granted,
  spentOf: (spent) => spent.held.value,
};

const tokenSeen = (row: unknown): Result<TokenSeen, StorageError> => {
  const restored = Token.restore(row);
  if (restored.kind === "err") return err(StorageError.failed(Cause(restored.error)));
  const token = restored.value;
  if (token === null) return ok(TokenSeen.noToken());
  return ok(token.status === "active" ? TokenSeen.active(token.client) : TokenSeen.revoked());
};

// No exception of the SQLite of a Durable Object is known to mean that nothing was written.
const classify: Classify = () => undefined;

export const subjectOn = (sql: Sql): ConformanceSubject<UnusedCode, UsedCode> => ({
  binding,
  connect: async () => {
    const context = { sql, limits: maximumRows, now: Math.floor(Date.now() / 1000), source: null };
    return {
      storage: separately(sql.transaction, codeStorage.open(context), classify),
      token: async (id) => tokenSeen(readToken(context, id)),
      // The Durable Object owns the database, so a connection holds nothing to release.
      close: async () => {},
    };
  },
});
