// The same as cookie_prefix in demo/lyren/shared.lyr.
export const loginCookiePrefix = "__Host-lyren_login_";
export const clientCookiePrefix = "__Host-lyren_client_";
export const clientSessionCookiePrefix = `${clientCookiePrefix}session=`;
export const signOutCookiePrefix = `${clientCookiePrefix}logout=`;
// The same as session_cookie in demo/lyren/shared.lyr. The = keeps a longer name out.
export const sessionCookiePrefix = "__Host-lyren_session=";

// The client never gets the cookies of the provider, and the provider never those of the client.
export const providerCookiePrefixes = [loginCookiePrefix, sessionCookiePrefix] as const;
// A cookie counts for the first prefix that fits it, so the shortest comes last.
export const clientCookiePrefixes = [clientSessionCookiePrefix, signOutCookiePrefix, clientCookiePrefix] as const;

const allPrefixes = [...providerCookiePrefixes, ...clientCookiePrefixes];

// The longest cookie of the client is under 300 characters, and 32 of this length add 16 KiB to a request.
export const longestCookie = 512;

export const keptPerPrefix = 16;

// Another site can make a browser collect login cookies, so their number must not refuse a request.
export const ownCookies = (header: string, prefixes: readonly string[] = allPrefixes): string => {
  const kept: string[] = [];
  const counts = new Map<string, number>();
  // A browser lists cookies of one path from the oldest on.
  for (const pair of header.split(";").reverse()) {
    const cookie = pair.trim();
    const prefix = prefixes.find((candidate) => cookie.startsWith(candidate));
    if (prefix === undefined || cookie.length > longestCookie) continue;
    const count = counts.get(prefix) ?? 0;
    if (count === keptPerPrefix) continue;
    counts.set(prefix, count + 1);
    kept.push(cookie);
  }
  return kept.reverse().join("; ");
};
