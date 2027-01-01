import { DurableObject } from "cloudflare:workers";
import abi from "../generated/idp.abi.json" with { type: "json" };
import module from "../generated/idp.wasm";
import { handleClient } from "./client/app.ts";
import { loadCore } from "./core.ts";
import { fromBase64url, loadSetup, readClientSecret } from "./crypto.ts";
import { enter, type Limiter } from "./entry.ts";
import { derive, type Derivation } from "./password.ts";
import { handle, type Host } from "./provider.ts";
import { createSchema, deleteExpired, maximumRows, nextExpiry, sweepTime, type Sql } from "./store.ts";

type Env = {
  readonly PROVIDER: DurableObjectNamespace;
  readonly HASHER: {
    idFromName(name: string): unknown;
    get(id: unknown): { derive(input: Derivation): Promise<Uint8Array> };
  };
  readonly LIMITER: Limiter;
  readonly ISSUER: string;
};

const core = loadCore(module, abi);

// A hash takes about 0.2 seconds, so it runs in objects that no other request waits for.
export class Hasher extends DurableObject<Env> {
  derive(input: Derivation): Uint8Array {
    return derive(input);
  }
}

// The senders are spread over 256 objects.
const hasherOf = (env: Env, source: string) =>
  env.HASHER.get(env.HASHER.idFromName(String(fromBase64url(source)?.[0] ?? 0)));

export class Provider extends DurableObject<Env> {
  readonly #sql: Sql;
  #host: Host | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.#sql = {
      all: (query, ...bindings) => ctx.storage.sql.exec(query, ...bindings).toArray(),
      transaction: (run) => ctx.storage.transactionSync(run),
    };
    ctx.blockConcurrencyWhile(async () => {
      createSchema(this.#sql);
      const setup = await loadSetup(this.#sql);
      this.#host = {
        core,
        sql: this.#sql,
        setup,
        issuer: env.ISSUER,
        now: Date.now,
        maximumRows,
        derive: (input, source) => hasherOf(env, source).derive(input),
        equal: (one, other) => crypto.subtle.timingSafeEqual(one, other),
      };
    });
  }

  override async fetch(request: Request): Promise<Response> {
    const response = await handle(request, this.#host as Host);
    await this.#scheduleSweep();
    return response;
  }

  // A method of the binding, which no request from outside can call.
  async clientSecret(): Promise<string> {
    return readClientSecret(this.#sql);
  }

  override async alarm(): Promise<void> {
    deleteExpired(this.#sql, Math.floor(Date.now() / 1000));
    await this.#scheduleSweep();
  }

  async #scheduleSweep(): Promise<void> {
    const next = nextExpiry(this.#sql);
    if (next === undefined) return;
    const wanted = sweepTime(next, Date.now());
    const scheduled = await this.ctx.storage.getAlarm();
    if (scheduled === null || wanted < scheduled) await this.ctx.storage.setAlarm(wanted);
  }
}

export default {
  fetch: (request: Request, env: Env): Promise<Response> => {
    const stub = env.PROVIDER.get(env.PROVIDER.idFromName("provider"));
    const provider = (forwarded: Request): Promise<Response> => stub.fetch(forwarded);
    const context = { issuer: env.ISSUER, secret: () => stub.clientSecret(), idp: provider, now: Date.now };
    return enter(request, {
      limiter: env.LIMITER,
      client: (forwarded) => handleClient(forwarded, context),
      provider,
    });
  },
};
