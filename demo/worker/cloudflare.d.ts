declare module "cloudflare:workers" {
  export class DurableObject<Env = unknown> {
    protected ctx: DurableObjectState;
    protected env: Env;
    constructor(ctx: DurableObjectState, env: Env);
    fetch?(request: Request): Promise<Response>;
    alarm?(): Promise<void>;
  }
}

declare module "*.wasm" {
  const module: WebAssembly.Module;
  export default module;
}

declare module "*.verification.json" {
  const record: unknown;
  export default record;
}

declare module "*.abi.json" {
  const map: { readonly buildId: string };
  export default map;
}

type DurableObjectState = {
  readonly storage: {
    readonly sql: {
      exec(query: string, ...bindings: (string | number | null)[]): { toArray(): Record<string, unknown>[] };
    };
    transactionSync<T>(run: () => T): T;
    getAlarm(): Promise<number | null>;
    setAlarm(time: number): Promise<void>;
  };
  blockConcurrencyWhile<T>(run: () => Promise<T>): Promise<T>;
};

type DurableObjectNamespace = {
  idFromName(name: string): unknown;
  get(id: unknown): {
    fetch(request: Request): Promise<Response>;
    clientSecret(): Promise<string>;
  };
};

// The Workers runtime adds this to Web Crypto.
interface SubtleCrypto {
  timingSafeEqual(one: ArrayBufferView, other: ArrayBufferView): boolean;
}
