import { advance, Finding, LIMITS, Settled, type HostError, type Port, type Step } from "./flow.ts";
import { exchange, exchangePort, issue } from "./host.ts";
import { err, ok, type Result } from "./result.ts";
import { judgeExchange, judgeIssue, type Binding, type Refusal } from "./rule-judge.ts";
import {
  apply,
  authorizationCode,
  checkVerifier,
  clientId,
  initial,
  rule,
  stateCodesAt,
  stateTokensAt,
  time,
  tokenId,
  type AuthorizationCode,
  type ClientId,
  type ClientKind,
  type CodeChallenge,
  type CodeState,
  type Command,
  type Grant,
  type Issuance,
  type OauthVersion,
  type Parsed,
  type Presentation,
  type Reply,
  type State,
  type Time,
  type TokenId,
  type TokenSlot,
} from "./rules.ts";
import {
  ExchangeRecord,
  Found,
  IssueRecord,
  ReplayRecord,
  type Storage,
  type StorageError,
} from "./storage.ts";

export type TokenSeen =
  | Readonly<{ kind: "no_token" }>
  | Readonly<{ kind: "active"; client: ClientId }>
  | Readonly<{ kind: "revoked" }>;

export const TokenSeen = {
  noToken: (): TokenSeen => ({ kind: "no_token" }),
  active: (client: ClientId): TokenSeen => ({ kind: "active", client }),
  revoked: (): TokenSeen => ({ kind: "revoked" }),
} as const;

export type Connection<Granted, Spent> = Readonly<{
  storage: Storage<Granted, Spent>;
  token: (id: TokenId) => Promise<Result<TokenSeen, StorageError>>;
  close: () => Promise<void>;
}>;

/** If `binding.spent` records when the token expires, that time must be FUTURE or later too. */
export type Subject<Granted, Spent> = Readonly<{
  /** Every call opens a connection to the same storage area, which is empty when the run starts. */
  connect: () => Promise<Connection<Granted, Spent>>;
  binding: Binding<Granted, Spent>;
}>;

export type Options = Readonly<{
  rounds?: number;
  issueTrials?: number;
  concurrentTrials?: number;
  replayTrials?: number;
}>;

export type InvalidOptions = Readonly<{ kind: "invalid_options"; names: readonly (keyof Options)[] }>;

export const InvalidOptions = {
  of: (names: readonly (keyof Options)[]): InvalidOptions => ({ kind: "invalid_options", names }),
} as const;

export type ReportItem = Readonly<{
  name: string;
  runs: number;
  violations: readonly string[];
  violated: number;
  unsettled: number;
}>;

export type Report = Readonly<{ items: readonly ReportItem[] }>;

const CONNECTIONS = 8;
const ISSUE_TRIALS = 200;
const ISSUE_RETRIES = 5;
const CONCURRENT_TRIALS = 200;
const REPLAY_TRIALS = 500;
const REPLAY_DELAY_MILLISECONDS = 4;
const ROUNDS = 60;
const STEPS = 30;
const SEED = 0x4e495741;
const ORDER_LIMIT = 10_000;
const KEPT_VIOLATIONS = 5;
const SHOWN_LENGTH = 400;
const VERSIONS: readonly OauthVersion[] = ["oauth_2_0", "oauth_2_1"];
const CHALLENGES: readonly CodeChallenge[] = ["with_challenge", "without_challenge"];
const KINDS: readonly ClientKind[] = ["confidential", "public"];

type Shape =
  | Readonly<{ kind: "primitive" }>
  | Readonly<{ kind: "record"; type: string; length: number; entries: readonly (readonly [string, unknown])[] }>
  | Readonly<{ kind: "typed_array"; type: string; elements: readonly unknown[] }>
  | Readonly<{ kind: "incomparable"; type: string }>;

const Shape = {
  primitive: (): Shape => ({ kind: "primitive" }),
  incomparable: (type: string): Shape => ({ kind: "incomparable", type }),

  of: (value: unknown): Shape => {
    if (typeof value === "function") return Shape.incomparable("function");
    if (typeof value !== "object" || value === null) return Shape.primitive();
    const prototype: unknown = Object.getPrototypeOf(value);
    const type = Object.prototype.toString.call(value).slice(8, -1);
    const array = Array.isArray(value);
    const hidden = Reflect.ownKeys(value).some(
      (key) =>
        typeof key === "symbol" ||
        (!Object.prototype.propertyIsEnumerable.call(value, key) && !(array && key === "length")),
    );
    if (ArrayBuffer.isView(value) && !(value instanceof DataView)) {
      const elements: readonly unknown[] = Object.values(value);
      return hidden || elements.length !== Reflect.get(value, "length")
        ? Shape.incomparable(`${type} with properties`)
        : { kind: "typed_array", type, elements };
    }
    const plain = array ? prototype === Array.prototype : prototype === Object.prototype || prototype === null;
    if (!plain) return Shape.incomparable(type);
    if (hidden) return Shape.incomparable(`${type} with hidden properties`);
    return { kind: "record", type, length: array ? value.length : 0, entries: Object.entries(value) };
  },
} as const;

type Comparison =
  | Readonly<{ kind: "equal" }>
  | Readonly<{ kind: "different" }>
  | Readonly<{ kind: "incomparable"; type: string }>;

const Comparison = {
  equal: (): Comparison => ({ kind: "equal" }),
  different: (): Comparison => ({ kind: "different" }),
  incomparable: (type: string): Comparison => ({ kind: "incomparable", type }),

  of: (left: unknown, right: unknown): Comparison => {
    const type = incomparableIn(left) ?? incomparableIn(right);
    if (type !== undefined) return Comparison.incomparable(type);
    return equal(left, right) ? Comparison.equal() : Comparison.different();
  },
} as const;

const incomparableIn = (value: unknown): string | undefined => {
  const shape = Shape.of(value);
  switch (shape.kind) {
    case "primitive":
    case "typed_array":
      return undefined;
    case "incomparable":
      return shape.type;
    case "record":
      for (const [, entry] of shape.entries) {
        const type = incomparableIn(entry);
        if (type !== undefined) return type;
      }
      return undefined;
    default:
      return shape satisfies never;
  }
};

const equal = (left: unknown, right: unknown): boolean => {
  const one = Shape.of(left);
  const other = Shape.of(right);
  switch (one.kind) {
    case "primitive":
      return Object.is(left, right);
    case "typed_array":
      return (
        other.kind === "typed_array" &&
        one.type === other.type &&
        one.elements.length === other.elements.length &&
        one.elements.every((element, index) => Object.is(element, other.elements[index]))
      );
    case "record": {
      if (other.kind !== "record" || one.type !== other.type || one.length !== other.length) return false;
      const others = new Map(other.entries);
      return (
        one.entries.length === others.size &&
        one.entries.every(([key, entry]) => others.has(key) && equal(entry, others.get(key)))
      );
    }
    case "incomparable":
      return false;
    default:
      return one satisfies never;
  }
};

const same = (left: unknown, right: unknown): boolean => Comparison.of(left, right).kind === "equal";

const show = (value: unknown): string => {
  const text = String(JSON.stringify(value, (_, entry) => (typeof entry === "bigint" ? `${entry}n` : entry)));
  return text.length > SHOWN_LENGTH ? `${text.slice(0, SHOWN_LENGTH)}...` : text;
};

const difference = (actual: unknown, expected: unknown): string | undefined => {
  const comparison = Comparison.of(actual, expected);
  switch (comparison.kind) {
    case "equal":
      return undefined;
    case "different":
      return `${show(actual)}, not ${show(expected)}`;
    case "incomparable":
      return `a value that cannot be compared (${comparison.type})`;
    default:
      return comparison satisfies never;
  }
};

type Trial = Readonly<{ problem: string | undefined; unsettled: number }>;

const Trial = {
  of: (problem: string | undefined, unsettled = 0): Trial => ({ problem, unsettled }),
} as const;

type Tally = Readonly<{
  record: (problem: string | undefined) => void;
  expect: (what: string, actual: unknown, expected: unknown) => void;
  thrown: (problem: string) => void;
  trial: (trial: Trial) => void;
  requireSettledTrial: () => void;
  clean: () => boolean;
  item: () => ReportItem;
}>;

const Tally = {
  open: (name: string): Tally => {
    let runs = 0;
    let violated = 0;
    let unsettled = 0;
    let settledTrials = 0;
    const violations: string[] = [];
    const record = (problem: string | undefined): void => {
      runs += 1;
      if (problem === undefined) return;
      violated += 1;
      if (violations.length < KEPT_VIOLATIONS) violations.push(problem);
    };
    return {
      record,
      expect: (what, actual, expected) => {
        const problem = difference(actual, expected);
        record(problem === undefined ? undefined : `${what}: ${problem}`);
      },
      thrown: (problem) => {
        runs += 1;
        violated += 1;
        violations.push(problem);
      },
      trial: (trial) => {
        unsettled += trial.unsettled;
        if (trial.unsettled === 0) settledTrials += 1;
        record(trial.problem);
      },
      requireSettledTrial: () => {
        if (settledTrials === 0) {
          record("every trial had a request that kept ending with a serialization error, so no race was examined");
        }
      },
      clean: () => violated === 0,
      item: () => ({ name, runs, violations: [...violations], violated, unsettled }),
    };
  },
} as const;

type Random = Readonly<{
  below: (limit: number) => number;
  pick: <Value>(values: readonly [Value, ...Value[]]) => Value;
  mostly: <Value>(usual: Value, unusual: Value) => Value;
}>;

const Random = {
  seeded: (seed: number): Random => {
    let state = seed >>> 0;
    const below = (limit: number): number => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      state >>>= 0;
      return state % limit;
    };
    return {
      below,
      pick: (values) => values[below(values.length)] ?? values[0],
      mostly: (usual, unusual) => (below(8) === 0 ? unusual : usual),
    };
  },
} as const;

const known = <Value>(parsed: Parsed<Value>): Value => {
  if (parsed.kind !== "ok") throw new TypeError("the conformance suite built an invalid value");
  return parsed.value;
};

const codeOf = (name: string): AuthorizationCode => known(authorizationCode(name));
const tokenOf = (name: string): TokenId => known(tokenId(name));
const clientOf = (name: string): ClientId => known(clientId(name));
const timeOf = (value: number): Time => known(time(value));

/** Later than the year 2100 in seconds, milliseconds and microseconds, so an expiry from here on never passes. */
export const FUTURE: Time = timeOf(2 ** 52);

const EXPIRIES: readonly number[] = [
  FUTURE + 1,
  FUTURE + 2 ** 31,
  FUTURE + 2 ** 32,
  Number.MAX_SAFE_INTEGER - 1,
  Number.MAX_SAFE_INTEGER,
];

const OWNER = clientOf("client-a");

const issuanceOf = (
  code: AuthorizationCode,
  expiresAt: number,
  version: OauthVersion,
  changes: Partial<Issuance> = {},
): Issuance => ({
  code,
  client: OWNER,
  expiresAt: timeOf(expiresAt),
  version,
  challenge: "with_challenge",
  kind: "confidential",
  nonce: "with_nonce",
  ...changes,
});

const presentationOf = (
  code: AuthorizationCode,
  token: TokenId,
  changes: Partial<Presentation> = {},
): Presentation => ({
  code,
  client: OWNER,
  token,
  authentication: "authenticated",
  redirect: "same_redirect_uri",
  verifier: "verifier_matches",
  ...changes,
});

const grantedFor = <Granted, Spent>(binding: Binding<Granted, Spent>, code: AuthorizationCode): Granted =>
  binding.granted(issuanceOf(code, FUTURE + 100, "oauth_2_0"));

const refused = (refusal: Refusal) => ok(Settled.refused(refusal));

type Check = <Granted, Spent>(subject: Subject<Granted, Spent>, tally: Tally, options: Options) => Promise<void>;

const operations: Check = async ({ connect, binding }, tally) => {
  const { storage, token } = await connect();
  const first = codeOf("operations-code-1");
  const second = codeOf("operations-code-2");
  const third = codeOf("operations-code-3");
  const held = tokenOf("operations-token-1");
  const other = tokenOf("operations-token-2");
  const granted = grantedFor(binding, first);
  const replaced = binding.granted(
    issuanceOf(first, FUTURE + 200, "oauth_2_1", { challenge: "without_challenge", kind: "public" }),
  );
  const spent = Found.used(binding.spent(first, granted, held));
  const record = (code: AuthorizationCode, id: TokenId) =>
    ExchangeRecord.of(code, id, binding.spent(code, grantedFor(binding, code), id));

  tally.expect("unknown code", await storage.find(first), ok(Found.absent()));
  tally.expect("issue", await storage.issue(IssueRecord.of(first, granted)), ok("saved"));
  tally.expect("issued code", await storage.find(first), ok(Found.unused(granted)));
  tally.expect(
    "issue of a registered code",
    await storage.issue(IssueRecord.of(first, replaced)),
    ok("already_registered"),
  );
  tally.expect("code after a second issue", await storage.find(first), ok(Found.unused(granted)));
  tally.expect("exchange", await storage.exchange(record(first, held)), ok("exchanged"));
  tally.expect("exchanged code", await storage.find(first), ok(spent));
  tally.expect("exchanged token", await token(held), ok(TokenSeen.active(OWNER)));
  tally.expect("exchange of a used code", await storage.exchange(record(first, other)), ok("code_not_unused"));
  tally.expect("used code after it", await storage.find(first), ok(spent));
  tally.expect("refused token", await token(other), ok(TokenSeen.noToken()));
  tally.expect(
    "issue of a used code",
    await storage.issue(IssueRecord.of(first, replaced)),
    ok("already_registered"),
  );
  tally.expect("used code after an issue", await storage.find(first), ok(spent));
  tally.expect(
    "second issue",
    await storage.issue(IssueRecord.of(second, grantedFor(binding, second))),
    ok("saved"),
  );
  tally.expect("exchange with a taken token", await storage.exchange(record(second, held)), ok("token_taken"));
  tally.expect(
    "code after a taken token",
    await storage.find(second),
    ok(Found.unused(grantedFor(binding, second))),
  );
  tally.expect("token after it was offered again", await token(held), ok(TokenSeen.active(OWNER)));
  tally.expect(
    "revocation through another code",
    await storage.revoke(ReplayRecord.of(second, held)),
    ok("token_not_recorded"),
  );
  tally.expect("token after it", await token(held), ok(TokenSeen.active(OWNER)));
  tally.expect(
    "revocation of an unknown token",
    await storage.revoke(ReplayRecord.of(first, other)),
    ok("token_not_recorded"),
  );
  for (let attempt = 0; attempt < 2; attempt += 1) {
    tally.expect("revocation", await storage.revoke(ReplayRecord.of(first, held)), ok("revoked"));
    tally.expect("revoked token", await token(held), ok(TokenSeen.revoked()));
  }
  tally.expect("exchange of an unknown code", await storage.exchange(record(third, other)), ok("code_not_unused"));
};

type Request = Exclude<Command, Readonly<{ kind: "pass_time" }>>;

const randomRequest = (
  random: Random,
  codes: readonly [AuthorizationCode, ...AuthorizationCode[]],
  tokens: readonly [TokenId, ...TokenId[]],
): Request => {
  const code = random.pick(codes);
  const client = clientOf(random.mostly("client-a", "client-b"));
  if (random.below(4) === 0) {
    const expiresAt = timeOf(
      random.pick([FUTURE + 1, FUTURE + 100, FUTURE + 101, FUTURE + 2 ** 32, Number.MAX_SAFE_INTEGER]),
    );
    return {
      kind: "issue_code",
      value: {
        code,
        client,
        expiresAt,
        version: random.pick(["oauth_2_0", "oauth_2_1"]),
        challenge: random.pick(["with_challenge", "without_challenge"]),
        kind: random.pick(["confidential", "public"]),
        nonce: random.pick(["with_nonce", "without_nonce"]),
      },
    };
  }
  return {
    kind: "exchange_code",
    value: {
      code,
      client,
      token: random.pick(tokens),
      authentication: random.mostly("authenticated", random.pick(["no_credentials", "unauthenticated"])),
      redirect: random.mostly("same_redirect_uri", random.pick(["different_redirect_uri", "no_redirect_uri"])),
      verifier: random.pick([
        "verifier_matches",
        "verifier_matches",
        "verifier_matches",
        "no_verifier",
        "no_verifier",
        "no_verifier",
        "verifier_differs",
      ]),
    },
  };
};

const grantFields = ({ client, expiresAt, version, challenge, kind }: Grant): Grant => ({
  client,
  expiresAt,
  version,
  challenge,
  kind,
});

const Model = {
  at: (model: State, now: Time): State => ({ ...model, clock: now }),

  codeState: <Granted, Spent>(found: Found<Granted, Spent>, binding: Binding<Granted, Spent>): CodeState => {
    switch (found.kind) {
      case "absent":
        return { kind: "absent" };
      case "unused":
        return { kind: "unused", value: grantFields(binding.grantOf(found.value)) };
      case "used": {
        const { granted, token } = binding.spentOf(found.value);
        return { kind: "used", value: { granted: grantFields(granted), token } };
      }
      default:
        return found satisfies never;
    }
  },

  tokenSeen: (slot: TokenSlot): TokenSeen => {
    if (slot.kind === "no_token") return TokenSeen.noToken();
    return slot.value.status === "active" ? TokenSeen.active(slot.value.client) : TokenSeen.revoked();
  },
} as const;

type Recorded = Readonly<{ code: AuthorizationCode; token: TokenId; granted: Grant; spentToken: TokenId }>;

type Answer = Readonly<{ reply: Reply; record: Recorded | undefined }>;

const perform = async <Granted, Spent>(
  storage: Storage<Granted, Spent>,
  binding: Binding<Granted, Spent>,
  now: Time,
  command: Request,
): Promise<Result<Answer, HostError>> => {
  if (command.kind === "issue_code") {
    const settled = await issue(storage, command.value, judgeIssue(now, binding));
    if (settled.kind === "err") return settled;
    const reply = settled.value.kind === "granted" ? "accepted" : settled.value.refusal;
    return ok({ reply, record: undefined });
  }
  const settled = await exchange(storage, command.value, judgeExchange(now, binding));
  if (settled.kind === "err") return settled;
  if (settled.value.kind !== "granted") return ok({ reply: settled.value.refusal, record: undefined });
  const { code, token, spent } = settled.value.record;
  const stored = binding.spentOf(spent);
  const record = { code, token, granted: grantFields(stored.granted), spentToken: stored.token };
  return ok({ reply: "accepted", record });
};

const storedDifference = async <Granted, Spent>(
  { storage, token }: Connection<Granted, Spent>,
  binding: Binding<Granted, Spent>,
  model: State,
  codes: readonly AuthorizationCode[],
  tokens: readonly TokenId[],
): Promise<string | undefined> => {
  for (const [index, key] of codes.entries()) {
    const found = await storage.find(key);
    const actual = found.kind === "ok" ? ok(Model.codeState(found.value, binding)) : found;
    const problem = difference(actual, ok(stateCodesAt(model.codes, key)));
    if (problem !== undefined) return `code ${index}: ${problem}`;
  }
  for (const [index, key] of tokens.entries()) {
    const actual = await token(key);
    const problem = difference(actual, ok(Model.tokenSeen(stateTokensAt(model.tokens, key))));
    if (problem !== undefined) return `token ${index}: ${problem}`;
  }
  return undefined;
};

const sequential: Check = async ({ connect, binding }, tally, options) => {
  const connection = await connect();
  const random = Random.seeded(SEED);
  const replies = new Set<Reply>();
  const events = new Set<string>();
  for (let round = 0; round < (options.rounds ?? ROUNDS); round += 1) {
    const codeAt = (index: number) => codeOf(`sequential-${round}-code-${index}`);
    const tokenAt = (index: number) => tokenOf(`sequential-${round}-token-${index}`);
    const codes: [AuthorizationCode, ...AuthorizationCode[]] = [codeAt(0), codeAt(1), codeAt(2)];
    const tokens: [TokenId, ...TokenId[]] = [tokenAt(0), tokenAt(1), tokenAt(2), tokenAt(3)];
    let model = initial;
    let problem: string | undefined;
    for (let step = 0; step < STEPS && problem === undefined; step += 1) {
      const now = timeOf(random.pick([0, FUTURE + 99, FUTURE + 100, FUTURE + 101, Number.MAX_SAFE_INTEGER]));
      const command = randomRequest(random, codes, tokens);
      model = Model.at(model, now);
      const verdict = rule(model, command);
      replies.add(verdict.reply);
      let record: Answer["record"];
      if (verdict.outcome.kind === "happened") {
        const event = verdict.outcome.value;
        events.add(event.kind);
        if (event.kind === "code_exchanged") record = { ...event.value, spentToken: event.value.token };
        model = apply(model, event);
      }
      const actual = await perform(connection.storage, binding, now, command);
      const replied = difference(actual, ok({ reply: verdict.reply, record }));
      const found =
        replied === undefined
          ? await storedDifference(connection, binding, model, codes, tokens)
          : `reply ${replied}`;
      if (found !== undefined) {
        problem = `round ${round} step ${step} at ${now} ${show(command)}: ${found}`;
      }
    }
    tally.record(problem);
  }
  if (tally.clean() && (replies.size !== 5 || events.size !== 3)) {
    tally.record(`the operations missed a case: replies ${show([...replies])}, events ${show([...events])}`);
  }
};

const openPool = async <Granted, Spent>(
  connect: Subject<Granted, Spent>["connect"],
): Promise<readonly [Connection<Granted, Spent>, ...Connection<Granted, Spent>[]]> => {
  const first = await connect();
  const rest: Connection<Granted, Spent>[] = [];
  while (rest.length + 1 < CONNECTIONS) rest.push(await connect());
  return [first, ...rest];
};

// Every request finishes before an exception is passed on, so none of them runs into the next check.
const together = async <Value>(requests: readonly Promise<Value>[]): Promise<readonly Value[]> => {
  const settled = await Promise.allSettled(requests);
  return settled.map((outcome) => {
    if (outcome.status === "rejected") throw outcome.reason;
    return outcome.value;
  });
};

const aborted = (error: HostError): boolean => error.kind === "storage" && error.error.kind === "serialization";

const issueRepeated = async <Granted, Spent>(
  storage: Storage<Granted, Spent>,
  record: IssueRecord<Granted>,
) => {
  let result = await storage.issue(record);
  for (let retry = 0; retry < ISSUE_RETRIES && result.kind === "err" && result.error.kind === "serialization"; retry += 1) {
    result = await storage.issue(record);
  }
  return result;
};

const concurrentIssue: Check = async ({ connect, binding }, tally, options) => {
  const pool = await openPool(connect);
  const [first] = pool;
  for (let trial = 0; trial < (options.issueTrials ?? ISSUE_TRIALS); trial += 1) {
    const label = `issue-${trial}`;
    const code = codeOf(`${label}-code`);
    const requests = pool.map(({ storage }, index) => ({
      storage,
      granted: binding.granted(issuanceOf(code, FUTURE + 100 + index, "oauth_2_0")),
    }));
    const results = await together(
      requests.map(({ storage, granted }) => issueRepeated(storage, IssueRecord.of(code, granted))),
    );
    const saved = requests.filter((_, index) => same(results[index], ok("saved")));
    const registered = results.filter((result) => same(result, ok("already_registered")));
    const unsettled = results.filter((result) => result.kind === "err" && result.error.kind === "serialization").length;
    const [winner] = saved;
    const answered = saved.length + registered.length + unsettled === results.length;
    if (!answered || saved.length > 1 || (winner === undefined && unsettled === 0)) {
      tally.trial(Trial.of(`${label}: the issues ended with ${show(results)}`, unsettled));
      continue;
    }
    const found = await first.storage.find(code);
    const expected = winner === undefined ? Found.absent() : Found.unused(winner.granted);
    const problem = difference(found, ok(expected));
    tally.trial(Trial.of(problem === undefined ? undefined : `${label}: ${problem}`, unsettled));
  }
  tally.requireSettledTrial();
};

const raceOutcome = async <Granted, Spent>(
  { storage, token }: Connection<Granted, Spent>,
  binding: Binding<Granted, Spent>,
  code: AuthorizationCode,
  label: string,
  results: readonly Result<Settled<ExchangeRecord<Spent>, ReplayRecord, Refusal>, HostError>[],
  tokens: readonly TokenId[],
): Promise<Trial> => {
  const problems: string[] = [];
  const winners: Spent[] = [];
  const unsettled = results.filter((result) => result.kind === "err" && aborted(result.error)).length;
  const replayed = results.some((result) => result.kind === "ok" && result.value.kind === "revoked");
  // A request that gave up may have been the one that would have revoked the token.
  const mayStayActive = unsettled > 0 && !replayed;
  for (const [index, id] of tokens.entries()) {
    const result = results[index];
    const stored = await token(id);
    let expected: TokenSeen;
    if (result?.kind === "ok" && result.value.kind === "granted") {
      winners.push(result.value.record.spent);
      const active = TokenSeen.active(OWNER);
      expected = mayStayActive && same(stored, ok(active)) ? active : TokenSeen.revoked();
    } else if (result?.kind === "ok" && result.value.kind !== "granted" && result.value.refusal === "invalid_grant") {
      expected = TokenSeen.noToken();
    } else if (result?.kind === "err" && aborted(result.error)) {
      expected = TokenSeen.noToken();
    } else {
      problems.push(`request ${index} ended with ${show(result)}`);
      continue;
    }
    const problem = difference(stored, ok(expected));
    if (problem !== undefined) problems.push(`token ${index}: ${problem}`);
  }
  if (winners.length > 1 || (winners.length === 0 && unsettled === 0)) {
    problems.unshift(`${winners.length} requests succeeded`);
  } else if (unsettled > 0) {
    const [spent] = winners;
    const expected = spent === undefined ? Found.unused(grantedFor(binding, code)) : Found.used(spent);
    const problem = difference(await storage.find(code), ok(expected));
    if (problem !== undefined) problems.push(`code after ${winners.length} successes: ${problem}`);
  }
  return Trial.of(problems.length === 0 ? undefined : `${label}: ${problems.join("; ")}`, unsettled);
};

const issueShared = async <Granted, Spent>(
  { storage }: Connection<Granted, Spent>,
  binding: Binding<Granted, Spent>,
  code: AuthorizationCode,
): Promise<string | undefined> => {
  const issued = await storage.issue(IssueRecord.of(code, grantedFor(binding, code)));
  return same(issued, ok("saved")) ? undefined : `${code}: the code was not issued: ${show(issued)}`;
};

const interleavings: Check = async <Granted, Spent>(
  { connect, binding }: Subject<Granted, Spent>,
  tally: Tally,
) => {
  const connection = await connect();
  const now = timeOf(0);
  let choices: readonly number[] | undefined = [];
  let overlapped = false;
  for (let order = 0; choices !== undefined; order += 1) {
    if (order === ORDER_LIMIT) {
      tally.record(`more than ${ORDER_LIMIT} orders of operations, so not every order was run`);
      break;
    }
    const label = `interleaving-${order}`;
    const code = codeOf(`${label}-code`);
    const unissued = await issueShared(connection, binding, code);
    if (unissued !== undefined) {
      tally.record(unissued);
      break;
    }
    const tokens = [tokenOf(`${label}-token-0`), tokenOf(`${label}-token-1`)];
    const requests: {
      readonly port: Port<ExchangeRecord<Spent>, ReplayRecord, Refusal>;
      step: Step<ExchangeRecord<Spent>, ReplayRecord, Refusal>;
    }[] = tokens.map((token) => ({
      port: exchangePort(connection.storage, presentationOf(code, token), judgeExchange(now, binding)),
      step: Finding.start(LIMITS),
    }));
    const taken: number[] = [];
    const widths: number[] = [];
    const found = new Set<number>();
    let written = false;
    for (;;) {
      const pending = requests.flatMap((request, actor) =>
        request.step.kind === "done" ? [] : [{ request, actor, step: request.step }],
      );
      const choice = Math.min(choices[taken.length] ?? 0, pending.length - 1);
      const next = pending[choice];
      if (next === undefined) break;
      if (next.step.kind === "find" && !written) found.add(next.actor);
      if (next.step.kind === "write") {
        written = true;
        overlapped ||= found.size === requests.length;
      }
      next.request.step = await advance(next.request.port, next.step);
      taken.push(choice);
      widths.push(pending.length);
    }
    const results = requests.flatMap(({ step }) => (step.kind === "done" ? [step.result] : []));
    tally.trial(await raceOutcome(connection, binding, code, label, results, tokens));
    const last = taken.findLastIndex((choice, index) => choice + 1 < (widths[index] ?? 0));
    choices = last < 0 ? undefined : [...taken.slice(0, last), (taken[last] ?? 0) + 1];
  }
  if (!overlapped) tally.record("no order ran both lookups before the first write");
  tally.requireSettledTrial();
};

const sleep = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

const race = async <Granted, Spent>(
  pool: readonly Connection<Granted, Spent>[],
  first: Connection<Granted, Spent>,
  binding: Binding<Granted, Spent>,
  label: string,
  delays: readonly number[],
): Promise<Trial> => {
  const now = timeOf(0);
  const code = codeOf(`${label}-code`);
  const unissued = await issueShared(first, binding, code);
  if (unissued !== undefined) return Trial.of(unissued);
  const requests = pool.map(({ storage }, index) => ({
    storage,
    token: tokenOf(`${label}-token-${index}`),
    delay: delays[index] ?? 0,
  }));
  const results = await together(
    requests.map(async ({ storage, token, delay }) => {
      if (delay > 0) await sleep(delay);
      return exchange(storage, presentationOf(code, token), judgeExchange(now, binding));
    }),
  );
  return raceOutcome(
    first,
    binding,
    code,
    label,
    results,
    requests.map(({ token }) => token),
  );
};

const concurrentExchange: Check = async ({ connect, binding }, tally, options) => {
  const pool = await openPool(connect);
  const [first] = pool;
  for (let trial = 0; trial < (options.concurrentTrials ?? CONCURRENT_TRIALS); trial += 1) {
    tally.trial(await race(pool, first, binding, `concurrent-${trial}`, []));
  }
  tally.requireSettledTrial();
};

const replayDuringExchange: Check = async ({ connect, binding }, tally, options) => {
  const first = await connect();
  const pool = [first, await connect()];
  const random = Random.seeded(SEED);
  for (let trial = 0; trial < (options.replayTrials ?? REPLAY_TRIALS); trial += 1) {
    const late = random.below(REPLAY_DELAY_MILLISECONDS);
    const delays = trial % 2 === 0 ? [0, late] : [late, 0];
    tally.trial(await race(pool, first, binding, `replay-${trial}`, delays));
  }
  tally.requireSettledTrial();
};

const expiryAndReread: Check = async ({ connect, binding }, tally) => {
  const writer = await connect();
  const reader = await connect();
  const grants = EXPIRIES.flatMap((expiresAt) =>
    VERSIONS.flatMap((version) =>
      CHALLENGES.flatMap((challenge) => KINDS.map((kind) => ({ expiresAt, version, challenge, kind }))),
    ),
  );
  for (const [number, { expiresAt, version, challenge, kind }] of grants.entries()) {
    const key = codeOf(`expiry-${number}-code`);
    const held = tokenOf(`expiry-${number}-token`);
    const granted = binding.granted(issuanceOf(key, expiresAt, version, { challenge, kind }));
    tally.expect("issue", await writer.storage.issue(IssueRecord.of(key, granted)), ok("saved"));
    tally.expect("grant read by another connection", await reader.storage.find(key), ok(Found.unused(granted)));
    const verifier = challenge === "with_challenge" ? "verifier_matches" : "no_verifier";
    const presented = presentationOf(key, held, { verifier });
    const redeemable = checkVerifier(version, kind, challenge, verifier) === "verifier_allowed";
    const refusal = redeemable ? "invalid_grant" : "invalid_request";
    const exchangeAt = (at: number) => exchange(writer.storage, presented, judgeExchange(timeOf(at), binding));
    for (const late of [expiresAt, Math.min(expiresAt + 1, Number.MAX_SAFE_INTEGER)]) {
      tally.expect("exchange of an expired code", await exchangeAt(late), refused(refusal));
    }
    tally.expect("expired code", await reader.storage.find(key), ok(Found.unused(granted)));
    tally.expect("token of an expired code", await reader.token(held), ok(TokenSeen.noToken()));
    const result = await exchangeAt(expiresAt - 1);
    if (!redeemable) {
      tally.expect("exchange without the required PKCE", result, refused(refusal));
      continue;
    }
    const spent = binding.spent(key, granted, held);
    tally.expect(
      "exchange just before the expiry",
      result,
      ok(Settled.granted(ExchangeRecord.of(key, held, spent))),
    );
    tally.expect("spent code read by another connection", await reader.storage.find(key), ok(Found.used(spent)));
    tally.expect("token read by another connection", await reader.token(held), ok(TokenSeen.active(OWNER)));
  }
};

// It has both cases and both normalization forms, so every variation differs from the name it is made from.
const MARK = "Aa\u00e9e\u0301";

const variationsOf = (name: string): readonly (readonly [string, string])[] => {
  const variations: readonly (readonly [string, string])[] = [
    ["in lower case", name.toLowerCase()],
    ["in upper case", name.toUpperCase()],
    ["with a trailing space", `${name} `],
    ["in NFC", name.normalize("NFC")],
    ["in NFD", name.normalize("NFD")],
  ];
  return variations.filter(([, variation]) => variation !== name);
};

const identifiers: Check = async ({ connect, binding }, tally) => {
  const { storage, token } = await connect();
  const random = Random.seeded(SEED);
  const long = Array.from({ length: 5000 }, () => String.fromCharCode(97 + random.below(26))).join("");
  const now = timeOf(0);
  for (const [number, text] of ["\0", "a\0b", "é-日本-🔑", long].entries()) {
    const key = codeOf(`identifiers-${number}-code-${MARK}-${text}`);
    const neighbor = codeOf(`identifiers-${number}-code-${MARK}-${text}-other`);
    const owner = clientOf(`identifiers-client-${text}`);
    const held = tokenOf(`identifiers-${number}-token-${MARK}-${text}`);
    const granted = binding.granted(issuanceOf(key, FUTURE + 100, "oauth_2_0", { client: owner }));
    const presented = presentationOf(key, held, { client: owner });
    const present = () => exchange(storage, presented, judgeExchange(now, binding));
    tally.expect("unknown code", await storage.find(key), ok(Found.absent()));
    tally.expect("exchange of an unknown code", await present(), refused("invalid_grant"));
    tally.expect("issue", await storage.issue(IssueRecord.of(key, granted)), ok("saved"));
    tally.expect("issued code", await storage.find(key), ok(Found.unused(granted)));
    tally.expect("code with a longer name", await storage.find(neighbor), ok(Found.absent()));
    const spent = binding.spent(key, granted, held);
    tally.expect("exchange", await present(), ok(Settled.granted(ExchangeRecord.of(key, held, spent))));
    tally.expect("exchanged code", await storage.find(key), ok(Found.used(spent)));
    tally.expect("exchanged token", await token(held), ok(TokenSeen.active(owner)));
    const longer = tokenOf(`${held}-other`);
    tally.expect("token with a longer name", await token(longer), ok(TokenSeen.noToken()));
    for (const [variation, name] of variationsOf(key)) {
      tally.expect(`code ${variation}`, await storage.find(codeOf(name)), ok(Found.absent()));
    }
    for (const [variation, name] of variationsOf(held)) {
      tally.expect(`token ${variation}`, await token(tokenOf(name)), ok(TokenSeen.noToken()));
    }
    tally.expect("replay", await present(), ok(Settled.revoked(ReplayRecord.of(key, held), "invalid_grant")));
    tally.expect("revoked token", await token(held), ok(TokenSeen.revoked()));
  }
};

const CHECKS: readonly (readonly [string, Check])[] = [
  ["operations", operations],
  ["sequential", sequential],
  ["concurrent_issue", concurrentIssue],
  ["interleavings", interleavings],
  ["concurrent_exchange", concurrentExchange],
  ["replay_during_exchange", replayDuringExchange],
  ["expiry_and_reread", expiryAndReread],
  ["identifiers", identifiers],
];

export const passed = (report: Report): boolean =>
  report.items.length === CHECKS.length &&
  CHECKS.every(([name]) => report.items.filter((item) => item.name === name).length === 1) &&
  report.items.every((item) => item.runs >= 1 && item.violated === 0);

const OPTION_NAMES: readonly (keyof Options)[] = ["rounds", "issueTrials", "concurrentTrials", "replayTrials"];

const runCheck = async <Granted, Spent>(
  [name, check]: readonly [string, Check],
  subject: Subject<Granted, Spent>,
  options: Options,
): Promise<ReportItem> => {
  const tally = Tally.open(name);
  const opened: Connection<Granted, Spent>[] = [];
  const connect = async (): Promise<Connection<Granted, Spent>> => {
    const connection = await subject.connect();
    opened.push(connection);
    return connection;
  };
  try {
    await check({ connect, binding: subject.binding }, tally, options);
  } catch (thrown) {
    tally.thrown(`threw ${String(thrown)}`);
  } finally {
    for (const connection of opened) {
      try {
        await connection.close();
      } catch (thrown) {
        tally.thrown(`closing a connection threw ${String(thrown)}`);
      }
    }
  }
  return tally.item();
};

export const conform = async <Granted, Spent>(
  subject: Subject<Granted, Spent>,
  options: Options = {},
): Promise<Result<Report, InvalidOptions>> => {
  const invalid = OPTION_NAMES.filter((name) => {
    const value = options[name];
    return value !== undefined && !(Number.isSafeInteger(value) && value > 0);
  });
  if (invalid.length > 0) return err(InvalidOptions.of(invalid));
  const items: ReportItem[] = [];
  for (const check of CHECKS) items.push(await runCheck(check, subject, options));
  return ok({ items });
};
