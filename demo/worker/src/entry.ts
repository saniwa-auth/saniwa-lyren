import { isClientPath } from "./client/app.ts";
import { clientCookiePrefixes, ownCookies, providerCookiePrefixes } from "./cookies.ts";
import { failure } from "./html.ts";
import { headerLanguage } from "./language.ts";
import { rateKey } from "./rate.ts";

export type Limiter = { readonly limit: (options: { key: string }) => Promise<{ success: boolean }> };

export type Routes = {
  readonly limiter: Limiter;
  readonly client: (request: Request) => Promise<Response>;
  readonly provider: (request: Request) => Promise<Response>;
};

const withOwnCookies = (request: Request, prefixes: readonly string[]): Request => {
  const headers = new Headers(request.headers);
  const kept = ownCookies(headers.get("cookie") ?? "", prefixes);
  if (kept === "") headers.delete("cookie");
  else headers.set("cookie", kept);
  return new Request(request, { headers });
};

export const enter = async (request: Request, routes: Routes): Promise<Response> => {
  try {
    // The address goes to the limiter alone, and is neither stored nor logged.
    const { success } = await routes.limiter.limit({ key: rateKey(request.headers.get("cf-connecting-ip")) });
    if (!success) return failure(429, headerLanguage(request), { "Retry-After": "60" });
    const [handler, prefixes] = isClientPath(new URL(request.url).pathname)
      ? [routes.client, clientCookiePrefixes]
      : [routes.provider, providerCookiePrefixes];
    return await handler(withOwnCookies(request, prefixes));
  } catch {
    return failure(500, headerLanguage(request));
  }
};
