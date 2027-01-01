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

  const authentications: readonly Exchange.ClientAuthentication[] = [
    "authenticated",
    "unauthenticated",
  ];
  const matches: readonly Exchange.ClientMatch[] = ["same_client", "different_client"];
  const statuses: readonly Exchange.CodeStatus[] = ["code_unused", "code_redeemed"];
  const sentRedirects: readonly Exchange.RedirectMatch[] = [
    "same_redirect_uri",
    "different_redirect_uri",
  ];
  const redirects: readonly Exchange.RedirectMatch[] = [...sentRedirects, "no_redirect_uri"];
  const redirectChecks: readonly Exchange.RedirectCheck[] = [
    "redirect_allowed",
    "redirect_mismatch",
    "redirect_missing",
  ];
  const versions: readonly Exchange.OauthVersion[] = ["oauth_2_0", "oauth_2_1"];
  const verifiers: readonly Exchange.VerifierMatch[] = ["verifier_matches", "verifier_differs"];
  const timelinesses: readonly Exchange.Timeliness[] = ["in_time", "expired"];
  const redemptions: readonly Exchange.Redemption[] = [
    "redeem",
    "report_replay",
    "reject_client",
    "reject_grant",
    "reject_request",
  ];

  const grantOf = (version: Exchange.OauthVersion): Exchange.Grant => ({
    client: client(1),
    expiresAt: time(2),
    version,
  });
  const unusedOf = (version: Exchange.OauthVersion): Exchange.CodeState => ({
    kind: "unused",
    value: grantOf(version),
  });
  const usedOf = (version: Exchange.OauthVersion): Exchange.CodeState => ({
    kind: "used",
    value: { granted: grantOf(version), token: token(1) },
  });
  const grant = grantOf("oauth_2_0");
  const absent: Exchange.CodeState = { kind: "absent" };
  const codeStates = [absent, unusedOf("oauth_2_0"), usedOf("oauth_2_1")];

  const noToken: Exchange.TokenSlot = { kind: "no_token" };
  const issued = (status: Exchange.TokenStatus): Exchange.TokenSlot => ({
    kind: "token_of",
    value: { code: code(2), client: client(1), status },
  });
  const slots = [noToken, issued("active"), issued("revoked")];

  const stateAt = (
    clock: number,
    unused: Exchange.OauthVersion,
    used: Exchange.OauthVersion,
  ): Exchange.State => ({
    clock: time(clock),
    codes: new Map<Exchange.AuthorizationCode, Exchange.CodeState>([
      [code(1), unusedOf(unused)],
      [code(2), usedOf(used)],
    ]),
    tokens: new Map<Exchange.TokenId, Exchange.TokenSlot>([
      [token(1), issued("active")],
      [token(3), issued("revoked")],
    ]),
  });
  const state = stateAt(1, "oauth_2_0", "oauth_2_1");
  const states = [
    state,
    stateAt(2, "oauth_2_1", "oauth_2_0"),
    stateAt(3, "oauth_2_0", "oauth_2_1"),
  ];
  const swapped = stateAt(1, "oauth_2_1", "oauth_2_0");

  const presentationsOf = (
    codes: readonly number[],
    presenters: readonly number[],
    tokens: readonly number[],
    sent: readonly Exchange.RedirectMatch[],
  ): readonly Exchange.Presentation[] =>
    codes.flatMap((presented) =>
      presenters.flatMap((presenter) =>
        tokens.flatMap((chosen) =>
          product(product(authentications, sent), verifiers).map(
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
  const exchanges = [
    ...product(states, presentationsOf([1, 2, 3], [1, 2], [1, 2], sentRedirects)),
    ...product([...states, swapped], presentationsOf([1, 2], [1, 2], [2], ["no_redirect_uri"])),
    ...product(
      [swapped],
      [
        ...presentationsOf([1, 2], [1], [2], sentRedirects),
        ...presentationsOf([1], [1], [1], ["no_redirect_uri"]),
      ],
    ),
  ];
  const presentation: Exchange.Presentation = {
    code: code(2),
    client: client(1),
    token: token(2),
    authentication: "authenticated",
    redirect: "same_redirect_uri",
    verifier: "verifier_matches",
  };
  const takenNumber: Exchange.Presentation = { ...presentation, token: token(1) };

  const issuanceOf = (number: number, version: Exchange.OauthVersion): Exchange.Issuance => ({
    code: code(number),
    client: client(2),
    expiresAt: time(3),
    version,
  });
  const issuances = [
    issuanceOf(1, "oauth_2_0"),
    issuanceOf(2, "oauth_2_1"),
    issuanceOf(3, "oauth_2_0"),
    issuanceOf(3, "oauth_2_1"),
  ];

  const commands: readonly Exchange.Command[] = [
    ...issuances.map((value): Exchange.Command => ({ kind: "issue_code", value })),
    { kind: "pass_time" },
  ];

  const events: readonly Exchange.Event[] = [
    ...issuances.map((value): Exchange.Event => ({ kind: "code_issued", value })),
    { kind: "code_exchanged", value: { code: code(1), granted: grant, token: token(2) } },
    {
      kind: "code_exchanged",
      value: { code: code(3), granted: grantOf("oauth_2_1"), token: token(1) },
    },
    { kind: "replay_detected", value: { code: code(2), token: token(1) } },
    { kind: "replay_detected", value: { code: code(2), token: token(2) } },
    { kind: "replay_detected", value: { code: code(2), token: token(3) } },
    { kind: "time_passed" },
  ];

  const outcomes: readonly Exchange.Outcome[] = [
    { kind: "no_event" },
    { kind: "happened", value: { kind: "time_passed" } },
  ];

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
    constant("initial", generated.initial),

    ...product(states, commands).map(([current, command]) =>
      call("rule", generated.rule, current, command),
    ),
    ...exchanges.map(([current, value]) =>
      call("rule", generated.rule, current, { kind: "exchange_code", value }),
    ),
    ...product(states, events).map(([current, event]) =>
      call("apply", generated.apply, current, event),
    ),
    ...events.map((event) => call("apply", generated.apply, generated.initial, event)),

    ...authentications.flatMap((authentication) =>
      product(product(matches, statuses), product(redirectChecks, verifiers)).flatMap(
        ([[match, status], [redirect, verifier]]) =>
          timelinesses.map((timeliness) =>
            call(
              "decide",
              generated.decide,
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

    ...product(versions, redirects).map(([version, redirect]) =>
      call("check_redirect", generated.checkRedirect, version, redirect),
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
    ...codeStates.map((value) =>
      call("present_at", generated.presentAt, state, presentation, value),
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
