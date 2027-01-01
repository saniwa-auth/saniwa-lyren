import type * as Exchange from "../generated/typescript/exchange.ts";

export type Generated = typeof Exchange;

export type TableName = "codes" | "tokens";

export type Case =
  | {
      readonly kind: "call";
      readonly name: string;
      readonly arguments: readonly unknown[];
      readonly run: () => unknown;
    }
  | {
      readonly kind: "update";
      readonly table: TableName;
      readonly base: () => ReadonlyMap<string, unknown>;
      readonly key: number;
      readonly value: unknown;
      readonly at: number;
      readonly run: () => unknown;
    };

const DIGITS = [5, 9, 1, 7, 3, 8, 0, 6, 2, 4];

export const PROBES = [1, 2, 3, 4];

const OPERANDS = [0, 1, 2, 3, 4];

export const identifier = (number: number): string => {
  const digit = DIGITS[number];
  if (digit === undefined) throw new Error(`no identifier for ${number}`);
  return `id-${digit}`;
};

export const numberOf = (text: string): number => {
  const number = DIGITS.findIndex((digit) => `id-${digit}` === text);
  if (number < 0) throw new Error(`"${text}" is not an identifier made by the cases`);
  return number;
};

const accept = <Value>(parsed: Exchange.Parsed<Value>): Value => {
  if (parsed.kind !== "ok") throw new Error("a case value was rejected");
  return parsed.value;
};

const call = <Arguments extends readonly unknown[]>(
  name: string,
  run: (...values: Arguments) => unknown,
  ...values: Arguments
): Case => ({ kind: "call", name, arguments: values, run: () => run(...values) });

const constant = (name: string, value: unknown): Case => ({
  kind: "call",
  name,
  arguments: [],
  run: () => value,
});

const product = <Left, Right>(
  left: readonly Left[],
  right: readonly Right[],
): readonly (readonly [Left, Right])[] =>
  left.flatMap((first) => right.map((second) => [first, second] as const));

export const cases = (generated: Generated): readonly Case[] => {
  const code = (number: number) => accept(generated.authorizationCode(identifier(number)));
  const client = (number: number) => accept(generated.clientId(identifier(number)));
  const token = (number: number) => accept(generated.tokenId(identifier(number)));
  const time = (number: number) => accept(generated.time(number));

  const choices: readonly Exchange.ReplayByOtherClient[] = ["reject_only", "revoke_tokens"];
  const settings = choices.map((value): Exchange.Settings => ({ kind: "settings_of", value }));
  const authentications: readonly Exchange.ClientAuthentication[] = [
    "authenticated",
    "unauthenticated",
  ];
  const matches: readonly Exchange.ClientMatch[] = ["same_client", "different_client"];
  const statuses: readonly Exchange.CodeStatus[] = ["code_unused", "code_redeemed"];
  const redirects: readonly Exchange.RedirectMatch[] = [
    "same_redirect_uri",
    "different_redirect_uri",
  ];
  const verifiers: readonly Exchange.VerifierMatch[] = ["verifier_matches", "verifier_differs"];
  const timelinesses: readonly Exchange.Timeliness[] = ["in_time", "expired"];
  const redemptions: readonly Exchange.Redemption[] = [
    "redeem",
    "report_replay",
    "reject_client",
    "reject_grant",
  ];

  const grant: Exchange.Grant = { client: client(1), expiresAt: time(2) };
  const absent: Exchange.CodeState = { kind: "absent" };
  const unused: Exchange.CodeState = { kind: "unused", value: grant };
  const used: Exchange.CodeState = { kind: "used", value: { granted: grant, token: token(1) } };
  const codeStates = [absent, unused, used];

  const noToken: Exchange.TokenSlot = { kind: "no_token" };
  const issued = (status: Exchange.TokenStatus): Exchange.TokenSlot => ({
    kind: "token_of",
    value: { code: code(2), client: client(1), status },
  });
  const slots = [noToken, issued("active"), issued("revoked")];

  const stateAt = (clock: number): Exchange.State => ({
    clock: time(clock),
    codes: new Map<Exchange.AuthorizationCode, Exchange.CodeState>([
      [code(1), unused],
      [code(2), used],
    ]),
    tokens: new Map<Exchange.TokenId, Exchange.TokenSlot>([
      [token(1), issued("active")],
      [token(3), issued("revoked")],
    ]),
  });
  const states = [1, 2, 3].map(stateAt);

  const presentations: readonly Exchange.Presentation[] = [1, 2, 3].flatMap((presented) =>
    [1, 2].flatMap((presenter) =>
      [1, 2].flatMap((chosen) =>
        product(product(authentications, redirects), verifiers).map(
          ([[authentication, redirect], verifier]) => ({
            code: code(presented),
            client: client(presenter),
            token: token(chosen),
            authentication,
            redirect,
            verifier,
          }),
        ),
      ),
    ),
  );
  const presentation: Exchange.Presentation = {
    code: code(2),
    client: client(1),
    token: token(2),
    authentication: "authenticated",
    redirect: "same_redirect_uri",
    verifier: "verifier_matches",
  };
  const takenNumber: Exchange.Presentation = { ...presentation, token: token(1) };

  const issuances: readonly Exchange.Issuance[] = [1, 2, 3].map((number) => ({
    code: code(number),
    client: client(2),
    expiresAt: time(3),
  }));

  const commands: readonly Exchange.Command[] = [
    ...presentations.map((value): Exchange.Command => ({ kind: "exchange_code", value })),
    ...issuances.map((value): Exchange.Command => ({ kind: "issue_code", value })),
    { kind: "pass_time" },
  ];

  const events: readonly Exchange.Event[] = [
    ...issuances.map((value): Exchange.Event => ({ kind: "code_issued", value })),
    { kind: "code_exchanged", value: { code: code(1), granted: grant, token: token(2) } },
    { kind: "code_exchanged", value: { code: code(3), granted: grant, token: token(1) } },
    { kind: "replay_detected", value: { code: code(2), token: token(1) } },
    { kind: "replay_detected", value: { code: code(2), token: token(2) } },
    { kind: "replay_detected", value: { code: code(2), token: token(3) } },
    { kind: "time_passed" },
  ];

  const outcomes: readonly Exchange.Outcome[] = [
    { kind: "no_event" },
    { kind: "happened", value: { kind: "time_passed" } },
  ];

  const state = stateAt(1);

  const updates = (
    table: TableName,
    base: () => ReadonlyMap<string, unknown>,
    values: readonly unknown[],
    run: (key: number, value: number, at: number) => unknown,
  ): readonly Case[] =>
    product(product([0, 1, 2, 3], [0, 1, 2, 3]), [...values.keys()]).map(
      ([[key, at], value]): Case => ({
        kind: "update",
        table,
        base,
        key,
        value: values[value],
        at,
        run: () => run(key, value, at),
      }),
    );

  const codeAfter = (key: number, value: number, at: number): unknown => {
    const table = generated.put(state.codes, code(key), codeStates[value] ?? absent);
    return generated.stateCodesAt(table, code(at));
  };
  const tokenAfter = (key: number, value: number, at: number): unknown => {
    const table = generated.put(state.tokens, token(key), slots[value] ?? noToken);
    return generated.stateTokensAt(table, token(at));
  };

  return [
    constant("default_settings", generated.defaultSettings),
    constant("initial", generated.initial),
    ...settings.map((value) => call("on_other_client_replay", generated.onOtherClientReplay, value)),

    ...product(settings, states).flatMap(([setting, current]) =>
      commands.map((command) => call("rule", generated.rule, setting, current, command)),
    ),
    ...product(states, events).map(([current, event]) =>
      call("apply", generated.apply, current, event),
    ),
    ...events.map((event) => call("apply", generated.apply, generated.initial, event)),

    ...product(settings, authentications).flatMap(([setting, authentication]) =>
      product(product(matches, statuses), product(redirects, verifiers)).flatMap(
        ([[match, status], [redirect, verifier]]) =>
          timelinesses.map((timeliness) =>
            call(
              "decide",
              generated.decide,
              setting,
              authentication,
              match,
              status,
              redirect,
              verifier,
              timeliness,
            ),
          ),
      ),
    ),

    ...[presentation, takenNumber].map((value) =>
      call("exchange_with", generated.exchangeWith, state, value, grant),
    ),
    ...codeStates.map((value) => call("replay_of", generated.replayOf, presentation, value)),
    ...product(redemptions, codeStates).map(([redemption, value]) =>
      call("answer", generated.answer, redemption, state, presentation, grant, value),
    ),
    ...outcomes.map((outcome) => call("numbered_reply", generated.numberedReply, outcome)),
    ...outcomes.map((outcome) => call("numbered", generated.numbered, outcome)),
    ...product(redemptions, outcomes).map(([redemption, outcome]) =>
      call("reply_for", generated.replyFor, redemption, outcome),
    ),
    ...product(redemptions, codeStates).map(([redemption, value]) =>
      call("ruled", generated.ruled, redemption, state, presentation, grant, value),
    ),
    ...authentications.map((value) =>
      call("unknown_code_reply", generated.unknownCodeReply, value),
    ),
    ...product(settings, codeStates).map(([setting, value]) =>
      call("present_at", generated.presentAt, setting, state, presentation, value),
    ),
    ...product(issuances, codeStates).map(([issuance, value]) =>
      call("issue_at", generated.issueAt, issuance, value),
    ),
    ...slots.map((slot) => call("revoke", generated.revoke, slot)),

    ...product(OPERANDS, OPERANDS).map(([left, right]) =>
      call("match_client", generated.matchClient, client(left), client(right)),
    ),
    ...product(OPERANDS, OPERANDS).map(([now, limit]) =>
      call("timeliness_at", generated.timelinessAt, time(now), time(limit)),
    ),
    ...updates("codes", () => state.codes, codeStates, codeAfter),
    ...updates("tokens", () => state.tokens, slots, tokenAfter),
  ];
};
