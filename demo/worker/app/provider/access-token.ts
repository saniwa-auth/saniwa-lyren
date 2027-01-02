import { acceptToken } from "./domain/access.ts";
import { timeOf, tokenOf } from "./domain/brand.ts";
import type { AccessReply } from "./domain/rules.ts";

// A row that cannot be read gives no reason to accept its token.
export const accessTokenReply = (rows: readonly unknown[], digest: unknown, now: unknown): AccessReply => {
  const key = tokenOf(digest);
  const at = timeOf(now);
  if (key === undefined || at === undefined) throw new Error("the access token cannot be read");
  const judged = acceptToken(key, { token: rows[0] ?? null, session: rows[1] ?? null }, at);
  return judged.kind === "ok" ? judged.value : "invalid_token";
};
