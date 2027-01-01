import { DurableObject } from "cloudflare:workers";
import abi from "../generated/idp.abi.json" with { type: "json" };
import module from "../generated/idp.wasm";
import { loadCore } from "./core.ts";
import { loadSetup } from "./crypto.ts";
import { handle, type Host } from "./provider.ts";
import { createSchema, deleteExpired, maximumRows, nextExpiry, sweepTime, type Sql } from "./store.ts";

type Env = { readonly PROVIDER: DurableObjectNamespace; readonly ISSUER: string };

const core = loadCore(module, abi);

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
      this.#host = { core, sql: this.#sql, setup, issuer: env.ISSUER, now: Date.now, maximumRows };
    });
  }

  override async fetch(request: Request): Promise<Response> {
    const response = await handle(request, this.#host as Host);
    await this.#scheduleSweep();
    return response;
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
  fetch: (request: Request, env: Env): Promise<Response> =>
    env.PROVIDER.get(env.PROVIDER.idFromName("provider")).fetch(request),
};
