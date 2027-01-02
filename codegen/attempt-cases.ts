import type { Case } from "./cases.ts";
import { natural, table, tagged, type Datum } from "./data.ts";

type One = (name: string, samples: Readonly<Record<string, readonly Datum[]>>) => Datum;

type Entries = readonly (readonly [number, Datum])[];

const call = (name: string, ...values: readonly Datum[]): Case => ({
  kind: "call",
  name,
  arguments: values,
});

// The automatic values do not put a count next to its limit, or a return next to the record it names.
export const attemptCases = (
  one: One,
  automatic: (subject: string) => readonly Case[],
): readonly (readonly [string, readonly Case[]])[] => {
  const n = (value: number): readonly Datum[] => [natural(value)];

  const tally = (made: number, until: number, round: number): Datum =>
    one("attempt_tally", { made: n(made), until: n(until), round: n(round) });
  const absent = tagged("no_tally");
  const held = (made: number, until: number, round: number): Datum =>
    tagged("tally_held", tally(made, until, round));
  const attempts = (sources: Entries, pairs: Entries): Datum =>
    one("attempt_state", { sources: [table(sources)], pairs: [table(pairs)] });
  const limitsOf = (sourceLimit: number, pairLimit: number): Datum =>
    one("attempt_limits", { window: n(3), source_limit: n(sourceLimit), pair_limit: n(pairLimit) });
  const requestOf = (source: number, pair: number): Datum =>
    one("attempt_request", { source: n(source), pair: n(pair) });
  const returnOf = (pair: number, until: number, round: number): Datum =>
    one("attempt_return", { pair: n(pair), until: n(until), round: n(round) });
  const reserve = (source: number, pair: number): Datum =>
    tagged("reserve_attempt", requestOf(source, pair));
  const clear = (pair: number): Datum => tagged("clear_failures", natural(pair));
  const takeBack = (pair: number, until: number, round: number): Datum =>
    tagged("return_attempt", returnOf(pair, until, round));
  const now = 4;
  const clock = one("state", { clock: n(now), codes: [table([])], tokens: [table([])] });
  const ruled = (state: Datum, command: Datum, limits: Datum = limitsOf(2, 3)): Case =>
    call("attempt_rule", clock, state, limits, command);

  // Every number differs from the others, so that one field or table read for another is visible.
  const sourceTally = tally(1, 6, 1);
  const pairTally = tally(2, 7, 2);

  const rooms = ["room_left", "no_room"].map((name) => tagged(name));
  const timelinesses = ["in_time", "expired"].map((name) => tagged(name));
  const matches = ["numbers_match", "numbers_differ"].map((name) => tagged(name));

  const kept = timelinesses.flatMap((timeliness) =>
    rooms.flatMap((room) => [
      call("kept_tally", timeliness, room, sourceTally, pairTally),
      call("kept_tally", timeliness, room, pairTally, sourceTally),
    ]),
  );
  const slots = [
    absent,
    ...[0, 1].flatMap((made) => [3, 4, 5].map((until) => held(made, until, 2))),
  ];
  const running = slots.map((slot) => call("running_tally", natural(now), natural(3), slot));

  const requests = [requestOf(1, 2), requestOf(2, 1), requestOf(2, 2)];
  const admitted = requests.map((request) => call("admit_both", request, sourceTally, pairTally));
  const judgedPairRoom = rooms.flatMap((room) =>
    requests.map((request) => call("judge_pair_room", room, request, sourceTally, pairTally)),
  );
  const judgedRooms = rooms.flatMap((first) =>
    rooms.map((second) =>
      call("judge_rooms", first, second, requestOf(1, 2), sourceTally, pairTally),
    ),
  );
  const judged = [
    [2, 3],
    [0, 3],
    [2, 0],
    [0, 0],
  ].flatMap(([sourceLimit = 0, pairLimit = 0]) =>
    [0, 1, 2].flatMap((sourceMade) =>
      [1, 2, 3].map((pairMade) =>
        call(
          "judge_attempt",
          limitsOf(sourceLimit, pairLimit),
          requestOf(1, 2),
          tally(sourceMade, 6, 1),
          tally(pairMade, 7, 2),
        ),
      ),
    ),
  );

  const recordsToClear = [absent, held(1, 7, 2), held(0, 3, 0)];
  const clearedTallies = recordsToClear.map((slot) => call("cleared_tally", natural(now), slot));
  const clearedPairs = recordsToClear.map((slot) =>
    call("clear_pair", natural(now), natural(2), slot),
  );

  const returnedMatching = timelinesses.flatMap((timeliness) =>
    matches.flatMap((end) =>
      matches.flatMap((round) =>
        rooms.map((room) =>
          call("return_matching", timeliness, end, round, room, natural(2), pairTally),
        ),
      ),
    ),
  );
  const returnedTo = [0, 1, 2].flatMap((made) =>
    [3, 4, 5].flatMap((until) =>
      [until - 1, until, until + 1].flatMap((end) =>
        [2, 1].map((round) =>
          call("return_to", natural(now), returnOf(2, end, round), held(made, until, 2)),
        ),
      ),
    ),
  );

  const attempted = [1, 2].flatMap((sourceMade) =>
    [2, 3].map((pairMade) =>
      ruled(attempts([[1, held(sourceMade, 6, 1)]], [[2, held(pairMade, 7, 2)]]), reserve(1, 2)),
    ),
  );
  // Each request finds another record under the number of the other table.
  const crossed = [
    [1, 2],
    [2, 1],
    [1, 1],
    [2, 2],
  ].map(([source = 0, pair = 0]) =>
    ruled(
      attempts(
        [
          [1, held(1, 6, 1)],
          [2, held(2, 8, 3)],
        ],
        [
          [1, held(3, 9, 4)],
          [2, held(2, 7, 2)],
        ],
      ),
      reserve(source, pair),
    ),
  );
  const windows = [3, 4, 5].flatMap((until) =>
    [0, 2].map((made) =>
      ruled(attempts([[1, held(made, until, 1)]], [[2, held(made, until, 2)]]), reserve(1, 2)),
    ),
  );
  const unrecorded = [
    ruled(attempts([], []), reserve(1, 2)),
    ruled(attempts([], []), reserve(1, 2), limitsOf(0, 3)),
    ruled(attempts([], []), reserve(1, 2), limitsOf(2, 0)),
    ruled(attempts([[1, held(1, 6, 1)]], []), reserve(1, 2)),
    ruled(attempts([], [[2, held(2, 7, 2)]]), reserve(1, 2)),
  ];
  const recordsOfThePair: readonly Entries[] = [[[2, held(2, 7, 2)]], []];
  const clearedRule = recordsOfThePair.map((entries) =>
    ruled(attempts([[2, held(1, 6, 1)]], [...entries, [1, held(3, 9, 4)]]), clear(2)),
  );
  const returnedRule = [0, 1, 2].flatMap((made) =>
    [
      [7, 2],
      [6, 2],
      [7, 1],
    ].map(([until = 0, round = 0]) =>
      ruled(attempts([[2, held(2, 6, 1)]], [[2, held(made, 7, 2)]]), takeBack(2, until, round)),
    ),
  );

  const recorded = attempts(
    [
      [1, held(1, 6, 1)],
      [2, held(2, 8, 3)],
    ],
    [
      [1, held(3, 9, 4)],
      [2, held(2, 7, 2)],
    ],
  );
  const sourceStored = (source: number): Datum =>
    tagged("source_stored", one("stored_source", { source: n(source), record: [tally(3, 5, 6)] }));
  const pairStored = (pair: number): Datum =>
    tagged("pair_stored", one("stored_pair", { pair: n(pair), record: [tally(4, 8, 7)] }));
  const sourceUnchanged = tagged("source_unchanged");
  const pairUnchanged = tagged("pair_unchanged");
  const sourceChanges = [sourceUnchanged, sourceStored(1), sourceStored(2), sourceStored(4)];
  const pairChanges = [pairUnchanged, pairStored(1), pairStored(2), pairStored(4)];
  const verdictOf = (fromSource: Datum, fromPair: Datum): Datum =>
    one("attempt_verdict", {
      reply: [tagged("attempt_admitted")],
      from_source: [fromSource],
      from_pair: [fromPair],
    });
  const empty = attempts([], []);
  const applied = [
    [sourceUnchanged, pairUnchanged],
    [sourceStored(1), pairUnchanged],
    [sourceUnchanged, pairStored(1)],
    [sourceStored(2), pairStored(2)],
    [sourceStored(1), pairStored(2)],
    [sourceStored(4), pairStored(4)],
  ].flatMap(([fromSource = sourceUnchanged, fromPair = pairUnchanged]) =>
    [recorded, empty].map((state) =>
      call("apply_attempt", state, verdictOf(fromSource, fromPair)),
    ),
  );

  const added = (name: string, cases: readonly Case[]): readonly [string, readonly Case[]] => [
    name,
    [...automatic(name), ...cases],
  ];
  // Every automatic case of these holds whole records, and the observer for Blood has to stay small.
  return [
    ["kept_tally", kept],
    added("running_tally", running),
    ["admit_both", admitted],
    ["judge_pair_room", judgedPairRoom],
    ["judge_rooms", judgedRooms],
    ["judge_attempt", judged],
    added("cleared_tally", clearedTallies),
    added("clear_pair", clearedPairs),
    added("return_matching", returnedMatching),
    added("return_to", returnedTo),
    [
      "attempt_rule",
      [...attempted, ...crossed, ...windows, ...unrecorded, ...clearedRule, ...returnedRule],
    ],
    [
      "store_source",
      [recorded, empty].flatMap((state) =>
        sourceChanges.map((change) => call("store_source", state, change)),
      ),
    ],
    [
      "store_pair",
      [recorded, empty].flatMap((state) =>
        pairChanges.map((change) => call("store_pair", state, change)),
      ),
    ],
    ["apply_attempt", applied],
  ];
};
