import { DurableObject } from "cloudflare:workers";
import { fromBase64url } from "./crypto.ts";
import { derive, type Derivation } from "./password.ts";
import { deleteExpired, nextExpiry, sweepTime, type Sql } from "./store.ts";

export type HasherEnv = {
  readonly HASHER: {
    idFromName(name: string): unknown;
    get(id: unknown): { derive(input: Derivation): Promise<Uint8Array> };
  };
};

// A hash takes about 0.2 seconds, so it runs in objects that no other request waits for.
export class Hasher extends DurableObject<HasherEnv> {
  derive(input: Derivation): Uint8Array {
    return derive(input);
  }
}

// The senders are spread over 256 objects.
export const hasherOf = (env: HasherEnv, source: string) =>
  env.HASHER.get(env.HASHER.idFromName(String(fromBase64url(source)?.[0] ?? 0)));

export class Stored extends DurableObject {
  protected readonly sql: Sql;

  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env);
    this.sql = {
      all: (query, ...bindings) => ctx.storage.sql.exec(query, ...bindings).toArray(),
      transaction: (run) => ctx.storage.transactionSync(run),
    };
  }

  override async alarm(): Promise<void> {
    deleteExpired(this.sql, Math.floor(Date.now() / 1000));
    await this.scheduleSweep();
  }

  protected async scheduleSweep(): Promise<void> {
    const next = nextExpiry(this.sql);
    if (next === undefined) return;
    const wanted = sweepTime(next, Date.now());
    const scheduled = await this.ctx.storage.getAlarm();
    if (scheduled === null || wanted < scheduled) await this.ctx.storage.setAlarm(wanted);
  }
}
