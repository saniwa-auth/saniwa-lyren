export const algorithm = { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" } as const;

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

export const fromBase64url = (text: string): Uint8Array<ArrayBuffer> | undefined => {
  if (!/^[A-Za-z0-9_-]+$/.test(text) || text.length % 4 === 1) return undefined;
  return Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (character) => character.charCodeAt(0));
};

// RS256 whatever the header of the token says, which the core judges.
export const signedBy = async (key: CryptoKey, token: string): Promise<boolean> => {
  const [header, payload, signature, ...more] = token.split(".");
  if (header === undefined || payload === undefined || signature === undefined || more.length > 0) return false;
  const bytes = fromBase64url(signature);
  if (bytes === undefined) return false;
  return crypto.subtle.verify(algorithm, key, bytes, new TextEncoder().encode(`${header}.${payload}`));
};

export const keyed = { name: "HMAC", hash: "SHA-256" } as const;

// An address is short enough to be found from a plain digest, so a secret goes into it.
export const hiddenSender = async (key: CryptoKey, sender: string): Promise<string> =>
  base64url(new Uint8Array(await crypto.subtle.sign(keyed, key, new TextEncoder().encode(sender))));
