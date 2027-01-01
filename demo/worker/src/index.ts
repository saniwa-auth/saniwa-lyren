import { DurableObject } from "cloudflare:workers";
import abi from "../generated/idp.abi.json" with { type: "json" };
import module from "../generated/idp.wasm";
import { handleClient } from "./client/app.ts";
import { loadSessions, type Sessions } from "./client/sessions.ts";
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
  readonly CLIENT: {
    idFromName(name: string): unknown;
    get(id: unknown): Sessions;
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

class Stored extends DurableObject<Env> {
  protected readonly sql: Sql;

  constructor(ctx: DurableObjectState, env: Env) {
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

export class Provider extends Stored {
  #host: Host | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      createSchema(this.sql);
      const setup = await loadSetup(this.sql);
      this.#host = {
        core,
        sql: this.sql,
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
    await this.scheduleSweep();
    return response;
  }

  // A method of the binding, which no request from outside can call.
  async clientSecret(): Promise<string> {
    return readClientSecret(this.sql);
  }
}

export class Client extends Stored implements Sessions {
  #sessions: Sessions | undefined;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      createSchema(this.sql);
      this.#sessions = await loadSessions(this.sql);
    });
  }

  async establish(...input: Parameters<Sessions["establish"]>): Promise<void> {
    await (this.#sessions as Sessions).establish(...input);
    await this.scheduleSweep();
  }

  async resume(...input: Parameters<Sessions["resume"]>): ReturnType<Sessions["resume"]> {
    const session = await (this.#sessions as Sessions).resume(...input);
    await this.scheduleSweep();
    return session;
  }

  async end(...input: Parameters<Sessions["end"]>): ReturnType<Sessions["end"]> {
    return (this.#sessions as Sessions).end(...input);
  }
}

export default {
  fetch: (request: Request, env: Env): Promise<Response> => {
    const stub = env.PROVIDER.get(env.PROVIDER.idFromName("provider"));
    const provider = (forwarded: Request): Promise<Response> => stub.fetch(forwarded);
    const sessions = env.CLIENT.get(env.CLIENT.idFromName("client"));
    const context = { issuer: env.ISSUER, secret: () => stub.clientSecret(), idp: provider, now: Date.now, sessions };
    return enter(request, {
      limiter: env.LIMITER,
      client: (forwarded) => handleClient(forwarded, context),
      provider,
    });
  },
};
