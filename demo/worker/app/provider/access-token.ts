import { bearerOf } from "./domain/access.ts";
import { timeOf, tokenOf } from "./domain/brand.ts";
import type { UserId } from "./domain/rules.ts";

export const accessTokenReply = (
  rows: readonly unknown[],
  digest: unknown,
  now: unknown,
): Readonly<{ subject: UserId | null }> => {
  const key = tokenOf(digest);
  const at = timeOf(now);
  if (key === undefined || at === undefined) throw new Error("the access token cannot be read");
  return { subject: bearerOf(key, { token: rows[0] ?? null, session: rows[1] ?? null, code: rows[2] ?? null }, at) };
};
