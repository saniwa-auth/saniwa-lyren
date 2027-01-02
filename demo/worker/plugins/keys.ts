import { algorithm, keyed, randomValue, sha256 } from "./crypto.ts";
import type { Sql } from "./store.ts";

export type Setup = {
  readonly clientSecretDigest: string;
  readonly kid: string;
  readonly n: string;
  readonly e: string;
  readonly signingKey: CryptoKey;
  readonly verifyKey: CryptoKey;
  readonly sourceKey: CryptoKey;
};

const storedSetup = (sql: Sql, name: string): string | undefined => {
  const [row] = sql.all("SELECT value FROM rows WHERE tbl = 'setup' AND key = ?", name);
  return row === undefined ? undefined : String(row["value"]);
};

export const readClientSecret = (sql: Sql): string => {
  const secret = storedSetup(sql, "client_secret");
  if (secret === undefined) throw new Error("the client secret is not made yet");
  return secret;
};

const keepSetup = (sql: Sql, name: string, value: string): void => {
  sql.all("INSERT OR IGNORE INTO rows (tbl, key, value, expires_at) VALUES ('setup', ?, ?, NULL)", name, value);
};

export const loadSourceKey = async (sql: Sql): Promise<CryptoKey> => {
  // A provider that was set up before has the signing key and not this secret.
  keepSetup(sql, "source_secret", randomValue());
  const secret = new TextEncoder().encode(storedSetup(sql, "source_secret") ?? "");
  return crypto.subtle.importKey("raw", secret, keyed, false, ["sign"]);
};

export const loadSetup = async (sql: Sql): Promise<Setup> => {
  if (storedSetup(sql, "signing_key") === undefined) {
    const pair = await crypto.subtle.generateKey(
      { ...algorithm, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
      true,
      ["sign", "verify"],
    );
    const exported = await crypto.subtle.exportKey("jwk", pair.privateKey);
    sql.transaction(() => {
      keepSetup(sql, "signing_key", JSON.stringify({ ...exported, kid: randomValue() }));
      keepSetup(sql, "client_secret", randomValue());
    });
  }
  const jwk = JSON.parse(storedSetup(sql, "signing_key") ?? "") as JsonWebKey & { kid: string; n: string; e: string };
  return {
    clientSecretDigest: await sha256(storedSetup(sql, "client_secret") ?? ""),
    kid: jwk.kid,
    n: jwk.n,
    e: jwk.e,
    signingKey: await crypto.subtle.importKey("jwk", jwk, algorithm, false, ["sign"]),
    verifyKey: await crypto.subtle.importKey("jwk", { kty: "RSA", n: jwk.n, e: jwk.e }, algorithm, false, ["verify"]),
    sourceKey: await loadSourceKey(sql),
  };
};
