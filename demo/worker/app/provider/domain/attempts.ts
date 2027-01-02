import { err, ok, type Result } from "../../result.ts";
import {
  atLeastZero,
  attemptPairOf,
  attemptSourceOf,
  countOf,
  durationOf,
  roundOf,
  Seconds,
  timeAfter,
  timeOf,
} from "./brand.ts";
import { Code } from "./code.ts";
import {
  applyAttempt,
  attemptRule,
  initial,
  initialAttempts,
  put,
  type AttemptCommand,
  type AttemptLimits,
  type AttemptPair,
  type AttemptReturn,
  type AttemptSource,
  type AttemptState,
  type AttemptTally,
  type AttemptVerdict,
  type Count,
  type Duration,
  type Round,
  type TallySlot,
  type Time,
} from "./rules.ts";
import type { SignedIn } from "./sign-in.ts";

const lasting = (lifetime: Seconds): Duration => {
  const duration = durationOf(lifetime);
  if (duration === undefined) throw new Error("the window of attempts is not a duration");
  return duration;
};

const limitOf = (value: unknown): Count => {
  const limit = countOf(value);
  if (limit === undefined) throw new Error("a limit of attempts is not a count");
  return limit;
};

export const attemptLimits: AttemptLimits = {
  window: lasting(Seconds(900)),
  // A source is limited with its successes too, since the passwords of the demo are public.
  sourceLimit: limitOf(100),
  // No limit is on a user alone, so nobody can keep others from signing in.
  pairLimit: limitOf(5),
};

// Where plan in signin.lyr puts the row and the digest of each count.
export const places = { source: { row: 1, digest: 2 }, pair: { row: 2, digest: 3 } } as const;

export type AttemptKeys = Readonly<{ source: AttemptSource; pair: AttemptPair }>;

export const AttemptKeys = {
  parse: (digests: readonly unknown[]): Result<AttemptKeys, "malformed_request"> => {
    const source = attemptSourceOf(digests[places.source.digest]);
    const pair = attemptPairOf(digests[places.pair.digest]);
    return source === undefined || pair === undefined ? err("malformed_request") : ok({ source, pair });
  },
} as const;

type TallyRow = Readonly<{ attempts: Count; until: Time; round: Round }>;

export type TallyWrite = Readonly<{
  table: "throttle";
  key: AttemptSource | AttemptPair;
  value: TallyRow;
  expires_at: Time;
}>;

export type Reservation =
  | Readonly<{ kind: "admitted"; counted: AttemptReturn; writes: readonly TallyWrite[] }>
  | Readonly<{ kind: "limited"; ruled: Readonly<{ retry_after: Seconds }> }>;

type Stored = Readonly<Record<keyof TallyRow, unknown>>;

// The bound of instant_at in clock.lyr, which keeps the same ends readable.
const endOf = (value: unknown): Time | undefined => {
  const end = timeOf(value);
  return end !== undefined && end > 0 && end < 100_000_000_000 ? end : undefined;
};

const Tally = {
  restore: (row: unknown): AttemptTally | null => {
    if (typeof row !== "object" || row === null) return null;
    const fields = row as Stored;
    const made = countOf(atLeastZero(fields.attempts));
    const until = endOf(fields.until);
    const round = roundOf(atLeastZero(fields.round));
    return made === undefined || until === undefined || round === undefined ? null : { made, until, round };
  },

  slot: (tally: AttemptTally | null): TallySlot =>
    tally === null ? { kind: "no_tally" } : { kind: "tally_held", value: tally },

  write: (key: AttemptSource | AttemptPair, slot: TallySlot | undefined): TallyWrite => {
    if (slot?.kind !== "tally_held") throw new Error("a stored record is not in the state");
    const { made, until, round } = slot.value;
    return { table: "throttle", key, value: { attempts: made, until, round }, expires_at: until };
  },
} as const;

const Counts = {
  ofPair: (pair: AttemptPair, row: unknown): AttemptState => ({
    sources: initialAttempts.sources,
    pairs: put(initialAttempts.pairs, pair, Tally.slot(Tally.restore(row))),
  }),

  ofBoth: (keys: AttemptKeys, rows: Readonly<{ source: unknown; pair: unknown }>): AttemptState => ({
    sources: put(initialAttempts.sources, keys.source, Tally.slot(Tally.restore(rows.source))),
    pairs: Counts.ofPair(keys.pair, rows.pair).pairs,
  }),
} as const;

type Decided = Readonly<{ verdict: AttemptVerdict; next: AttemptState }>;

const decide = (command: AttemptCommand, before: AttemptState, now: Time): Decided => {
  const verdict = attemptRule(Code.stateAt(null, initial.tokens, now), before, attemptLimits, command);
  return { verdict, next: applyAttempt(before, verdict) };
};

const writesOf = ({ verdict: { fromSource, fromPair }, next }: Decided): readonly TallyWrite[] => [
  ...(fromSource.kind === "source_stored"
    ? [Tally.write(fromSource.value.source, next.sources.get(fromSource.value.source))]
    : []),
  ...(fromPair.kind === "pair_stored"
    ? [Tally.write(fromPair.value.pair, next.pairs.get(fromPair.value.pair))]
    : []),
];

export const Attempts = {
  reserve: (
    keys: AttemptKeys,
    rows: Readonly<{ source: unknown; pair: unknown }>,
    now: Time,
  ): Result<Reservation, "expiry_out_of_range" | "unexpected_reply"> => {
    if (endOf(timeAfter(now, attemptLimits.window)) === undefined) return err("expiry_out_of_range");
    const decided = decide({ kind: "reserve_attempt", value: keys }, Counts.ofBoth(keys, rows), now);
    const { reply } = decided.verdict;
    switch (reply.kind) {
      case "attempt_limited":
        return ok({ kind: "limited", ruled: { retry_after: Seconds(reply.value - now) } });
      case "attempt_admitted": {
        const held = decided.next.pairs.get(keys.pair);
        if (held?.kind !== "tally_held") return err("unexpected_reply");
        const { until, round } = held.value;
        return ok({ kind: "admitted", counted: { pair: keys.pair, until, round }, writes: writesOf(decided) });
      }
      case "failures_cleared":
      case "attempt_returned":
      case "nothing_returned":
        return err("unexpected_reply");
      default:
        return reply satisfies never;
    }
  },

  // The source keeps the attempt, since its hash was asked for.
  returned: (counted: AttemptReturn, row: unknown, now: Time): readonly TallyWrite[] =>
    writesOf(decide({ kind: "return_attempt", value: counted }, Counts.ofPair(counted.pair, row), now)),

  forgiven: (
    reply: SignedIn["ruled"]["reply"],
    pair: AttemptPair,
    row: unknown,
    now: Time,
  ): readonly TallyWrite[] => {
    switch (reply) {
      case "consent_page":
      case "login_required":
        return writesOf(decide({ kind: "clear_failures", value: pair }, Counts.ofPair(pair, row), now));
      case "wrong_password":
      case "stale_login":
        return [];
      default:
        return reply satisfies never;
    }
  },
} as const;
