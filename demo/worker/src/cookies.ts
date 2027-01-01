// The same as cookie_prefix in demo/lyren/main.lyr.
export const loginCookiePrefix = "__Host-lyren_login_";
export const clientCookiePrefix = "__Host-lyren_client_";

const prefixes = [loginCookiePrefix, clientCookiePrefix] as const;

// The longest cookie of the client is under 300 characters, and 32 of this length add 16 KiB to a request.
export const longestCookie = 512;

export const keptPerPrefix = 16;

// Another site can make a browser collect login cookies, so their number must not refuse a request.
export const ownCookies = (header: string): string => {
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
