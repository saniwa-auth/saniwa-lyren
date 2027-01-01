export type AbiMap = { readonly buildId: string };

export type CoreFunction = "plan" | "decide" | "complete";

export type Core = (name: CoreFunction, input: unknown) => unknown;

type Call = (base: number, length: number, out: number, room: number) => [number, number];

type Exports = Record<CoreFunction, Call> & {
  readonly memory: WebAssembly.Memory;
  readonly host_buffer: () => [number, number];
};

export class CoreFailure extends Error {}

const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true });

const run = (exports: Exports, name: CoreFunction, input: string): unknown => {
  const [base, size] = exports.host_buffer().map((word) => word >>> 0) as [number, number];
  const half = size >>> 1;
  const { read, written } = encoder.encodeInto(input, new Uint8Array(exports.memory.buffer, base, half));
  if (read !== input.length) throw new CoreFailure();
  const [tag, length] = exports[name](base, written, base + half, half);
  if (tag !== 0) throw new CoreFailure();
  return JSON.parse(decoder.decode(new Uint8Array(exports.memory.buffer, base + half, length >>> 0)));
};

export const loadCore = (module: WebAssembly.Module, map: AbiMap): Core => {
  const ids = WebAssembly.Module.customSections(module, "lyren.build");
  if (ids.length !== 1 || decoder.decode(ids[0]) !== map.buildId) {
    throw new Error("the Wasm module and its ABI map are from different builds");
  }
  return (name, input) => {
    try {
      // An export with a mutable slice does not give its heap back, so no instance is used twice.
      const { exports } = new WebAssembly.Instance(module);
      return run(exports as unknown as Exports, name, JSON.stringify(input));
    } catch {
      // The message of a trap may quote the input.
      throw new CoreFailure();
    }
  };
};
