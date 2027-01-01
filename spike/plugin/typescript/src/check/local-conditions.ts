import {
  authorizationCode,
  clientId,
  time,
  tokenId,
  type Grant,
  type Parsed,
} from "../../../../../generated/typescript/exchange.ts";
import { LooseResponse, Request, Response, Row, type LoosePlugin, type Operation, type Plugin } from "../domain/contract.ts";
import type { Storage } from "../domain/storage.ts";
import { issueReceipt } from "../driver/receipt.ts";

const required = <Value>(parsed: Parsed<Value>): Value => {
  if (parsed.kind !== "ok") throw new RangeError("invalid sample");
  return parsed.value;
};

export const clients = ["client-a", "client-b"].map((value) => required(clientId(value)));
export const tokens = ["token-1", "token-2"].map((value) => required(tokenId(value)));
export const times = [0, 1, 999, 1000, 1001, Number.MAX_SAFE_INTEGER - 1, Number.MAX_SAFE_INTEGER].map((value) =>
  required(time(value)),
);
const sampleCode = required(authorizationCode("code"));

const grants: readonly Grant[] = clients.flatMap((client) => times.map((expiresAt) => ({ client, expiresAt })));
const requests: readonly Request[] = clients.flatMap((client) =>
  tokens.flatMap((token) => times.map((now) => Request.of(client, token, now))),
);

export type Condition = "fresh" | "no_write" | "earned" | "deterministic" | "round_trip" | "honors_expiry";

type Machine<State, Record, Input> = {
  readonly begin: (request: Request) => State;
  readonly next: (state: State) => Operation<Record>;
  readonly resume: (state: State, response: Input) => State;
  readonly isGranted: (state: State) => boolean;
  readonly inputs: readonly Input[];
  readonly isClaim: (response: Input) => boolean;
  readonly saw: (row: Row<Record>) => Input;
  readonly wrote: Input;
  readonly claimed: () => Input;
};

export type Report = {
  readonly violations: readonly Condition[];
  readonly stateKinds: readonly string[];
  readonly responseKinds: readonly string[];
  readonly pairs: number;
  readonly grantedExchanges: number;
};

const reload = <Record>(storage: Storage<Record>, grant: Grant): Record => {
  const decoded = storage.fromColumns(storage.columns(storage.encode(grant)));
  if (decoded.kind !== "ok") throw new Error("the record cannot be read back");
  return decoded.record;
};

const rowsOf = <Record>(storage: Storage<Record>): readonly Row<Record>[] =>
  grants.flatMap((grant) => {
    const record = reload(storage, grant);
    return [Row.unused(record), ...tokens.map((token) => Row.used(record, token))];
  });

const freshReceipt = () => {
  const receipt = issueReceipt(1, sampleCode, required(tokenId("token-1")));
  if (receipt === undefined) throw new Error("no receipt for one updated row");
  return receipt;
};

const kindOf = (value: unknown) =>
  typeof value === "object" && value !== null && "kind" in value && typeof value.kind === "string" ? value.kind : "unknown";

const check = <State, Record, Input>(machine: Machine<State, Record, Input>, storage: Storage<Record>): Report => {
  const violations = new Set<Condition>();

  for (const grant of grants) {
    const decoded = storage.decode(reload(storage, grant));
    if (decoded.client !== grant.client || decoded.expiresAt !== grant.expiresAt) violations.add("round_trip");
  }

  const states = new Map<string, State>();
  const remember = (state: State) => {
    states.set(JSON.stringify(state), state);
  };
  for (const request of requests) {
    const state = machine.begin(request);
    if (machine.isGranted(state)) violations.add("fresh");
    remember(state);
  }

  const seen: { readonly state: State; readonly input: Input; readonly result: string }[] = [];
  const responseKinds = new Set<string>();
  // A Map visits the entries added during the loop, so this reaches every reachable state.
  for (const state of states.values()) {
    if (states.size > 20_000) throw new Error("too many states");
    if (machine.next(state).kind === "write") violations.add("no_write");
    for (const input of machine.inputs) {
      responseKinds.add(kindOf(input));
      const result = machine.resume(state, input);
      if (machine.isGranted(result) && !machine.isGranted(state) && !machine.isClaim(input)) violations.add("earned");
      seen.push({ state, input, result: JSON.stringify(result) });
      remember(result);
    }
  }
  for (const { state, input, result } of seen.toReversed()) {
    if (JSON.stringify(machine.resume(state, input)) !== result) violations.add("deterministic");
  }

  let grantedExchanges = 0;
  for (const grant of grants) {
    for (const request of requests) {
      let state = machine.begin(request);
      for (let step = 0; step < 8; step += 1) {
        const operation = machine.next(state);
        if (operation.kind === "rest") break;
        const input =
          operation.kind === "read"
            ? machine.saw(Row.unused(reload(storage, grant)))
            : operation.kind === "write"
              ? machine.wrote
              : machine.claimed();
        state = machine.resume(state, input);
      }
      if (machine.isGranted(state)) {
        grantedExchanges += 1;
        if (request.client !== grant.client || request.now >= grant.expiresAt) violations.add("honors_expiry");
      }
    }
  }

  return {
    violations: [...violations].sort(),
    stateKinds: [...new Set([...states.values()].map(kindOf))].sort(),
    responseKinds: [...responseKinds].sort(),
    pairs: seen.length,
    grantedExchanges,
  };
};

export const checkPlugin = <Record, State>(plugin: Plugin<Record, State>): Report =>
  check<State, Record, Response<Record>>(
    {
      begin: plugin.begin,
      next: plugin.next,
      resume: plugin.resume,
      isGranted: (state) => plugin.answer(state).kind === "granted",
      inputs: [
        ...rowsOf(plugin.storage).map((row) => Response.saw(row)),
        Response.wrote<Record>(),
        Response.claimed<Record>(freshReceipt()),
        Response.missed<Record>(),
        Response.quiet<Record>(),
      ],
      isClaim: (response) => response.kind === "claimed",
      saw: Response.saw,
      wrote: Response.wrote<Record>(),
      claimed: () => Response.claimed<Record>(freshReceipt()),
    },
    plugin.storage,
  );

export const checkLoosePlugin = <Record, State>(plugin: LoosePlugin<Record, State>): Report =>
  check<State, Record, LooseResponse<Record>>(
    {
      begin: plugin.begin,
      next: plugin.next,
      resume: plugin.resume,
      isGranted: (state) => plugin.answer(state).kind === "granted",
      inputs: [
        ...rowsOf(plugin.storage).map((row) => LooseResponse.saw(row)),
        LooseResponse.wrote<Record>(),
        LooseResponse.claimed<Record>(),
        LooseResponse.missed<Record>(),
        LooseResponse.quiet<Record>(),
      ],
      isClaim: (response) => response.kind === "claimed",
      saw: LooseResponse.saw,
      wrote: LooseResponse.wrote<Record>(),
      claimed: () => LooseResponse.claimed<Record>(),
    },
    plugin.storage,
  );
