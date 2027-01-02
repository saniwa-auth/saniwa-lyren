import abi from "../generated/idp.abi.json" with { type: "json" };
import module from "../generated/idp.wasm";
import record from "../generated/code-storage.verification.json" with { type: "json" };
import { connect, Verified } from "../../../plugins/typescript/contract/verified.ts";
import { hasherOf, Stored, type HasherEnv } from "../plugins/durable-object.ts";
import { loadSetup, readClientSecret } from "../plugins/keys.ts";
import { createSchema, maximumRows } from "../plugins/store.ts";
import { handleClient } from "./client/app.ts";
import { loadSessions, type Sessions } from "./client/sessions.ts";
import { enter, type Limiter } from "./entry.ts";
import { codeStorage } from "./provider/code-storage.ts";
import { loadCore } from "./provider/core.ts";
import { handle, type Host } from "./provider/provider.ts";

export { Hasher } from "../plugins/durable-object.ts";

type Env = HasherEnv & {
  readonly PROVIDER: DurableObjectNamespace;
  readonly CLIENT: {
    idFromName(name: string): unknown;
    get(id: unknown): Sessions;
  };
  readonly LIMITER: Limiter;
  readonly ISSUER: string;
};

const core = loadCore(module, abi);

const verified = Verified.of(record, codeStorage);
if (verified.kind === "err") throw new Error(`the code storage is not verified: ${verified.error.kind}`);
const codes = connect(verified.value);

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
        codes,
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
