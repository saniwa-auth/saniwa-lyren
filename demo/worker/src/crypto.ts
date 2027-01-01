import type { Sql } from "./store.ts";

export type Setup = {
  readonly clientSecretDigest: string;
  readonly kid: string;
  readonly n: string;
  readonly e: string;
  readonly signingKey: CryptoKey;
};

const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } as const;

export const base64url = (bytes: Uint8Array): string => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
};

export const sha256 = async (text: string): Promise<string> =>
  base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));

export const randomValue = (): string => base64url(crypto.getRandomValues(new Uint8Array(32)));

export const sign = async (key: CryptoKey, input: string): Promise<string> =>
  base64url(new Uint8Array(await crypto.subtle.sign(algorithm, key, new TextEncoder().encode(input))));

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
  };
};
