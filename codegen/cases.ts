import { constantNamed, natural, record, table, tagged, type Datum } from "./data.ts";
import type { Declaration, Program } from "./ir.ts";

export type TableName = "codes" | "tokens";

export type Case =
  | { readonly kind: "call"; readonly name: string; readonly arguments: readonly Datum[] }
  | {
      readonly kind: "update";
      readonly table: TableName;
      readonly base: Datum;
      readonly key: number;
      readonly value: Datum;
      readonly at: number;
    };

export const PROBES: readonly number[] = [1, 2, 3, 4];

const OPERANDS = [0, 1, 2, 3, 4];

const call = (name: string, ...values: readonly Datum[]): Case => ({
  kind: "call",
  name,
  arguments: values,
});

const product = <Left, Right>(
  left: readonly Left[],
  right: readonly Right[],
): readonly (readonly [Left, Right])[] =>
  left.flatMap((first) => right.map((second) => [first, second] as const));

const combinations = <Value>(
  sets: readonly (readonly Value[])[],
): readonly (readonly Value[])[] =>
  sets.reduce<readonly (readonly Value[])[]>(
    (rows, set) => rows.flatMap((row) => set.map((value) => [...row, value])),
    [[]],
  );

const naturals = (...values: readonly number[]): readonly Datum[] => values.map(natural);

const vocabulary = (program: Program) => {
  const find = <K extends "type" | "record" | "function">(kind: K, name: string) => {
    const found = program.declarations.find(
      (declaration): declaration is Extract<Declaration, { readonly kind: K }> =>
        declaration.kind === kind && declaration.name === name,
    );
    if (found === undefined) throw new Error(`no ${kind} "${name}" in the specification`);
    return found;
  };

  const every = (type: string): readonly Datum[] =>
    find("type", type).constructors.map(({ name, argument }) => {
      if (argument !== null) throw new Error(`the cases need sample values of "${type}"`);
      return tagged(name);
    });

  const records = (
    name: string,
    samples: Readonly<Record<string, readonly Datum[]>>,
  ): readonly Datum[] => {
    const { fields } = find("record", name);
    const stale = Object.keys(samples).find((key) => !fields.some((field) => field.name === key));
    if (stale !== undefined) throw new Error(`record "${name}" has no field "${stale}"`);
    const valuesOf = (field: (typeof fields)[number]): readonly Datum[] => {
      const given = samples[field.name];
      if (given !== undefined) return given;
      if (field.type.kind === "sum") return every(field.type.name);
      throw new Error(`the cases give no value for "${field.name}" of record "${name}"`);
    };
    const sets = fields.map((field) =>
      valuesOf(field).map((value) => [field.name, value] as const),
    );
    return combinations(sets).map((row) => record(Object.fromEntries(row)));
  };

  const one = (name: string, samples: Readonly<Record<string, readonly Datum[]>>): Datum => {
    const [first] = records(name, samples);
    if (first === undefined) throw new Error(`record "${name}" has no sample value`);
    return first;
  };

  const complete = (type: string, values: readonly Datum[]): readonly Datum[] => {
    const missing = find("type", type).constructors.find(
      ({ name }) => !values.some((value) => value.kind === "constructor" && value.name === name),
    );
    if (missing !== undefined) {
      throw new Error(`the cases have no "${missing.name}" value of "${type}"`);
    }
    return values;
  };

  const inputs = (name: string): readonly (readonly Datum[])[] =>
    combinations(
      find("function", name).parameters.map((type) => {
        if (type.kind !== "sum") throw new Error(`"${name}" takes more than enumerations`);
        return every(type.name);
      }),
    );

  return { every, records, one, complete, inputs };
};

export const casesFor = (program: Program): readonly Case[] => {
  const { every, records, one, complete, inputs } = vocabulary(program);
  const authentications = every("client_authentication");
  const redemptions = every("redemption");

  const oauth20 = tagged("oauth_2_0");
  const oauth21 = tagged("oauth_2_1");
  complete("oauth_version", [oauth20, oauth21]);
  const sentRedirects = [tagged("same_redirect_uri"), tagged("different_redirect_uri")];
  const noRedirect = [tagged("no_redirect_uri")];
  complete("redirect_match", [...sentRedirects, ...noRedirect]);

  const grantOf = (version: Datum): Datum =>
    one("grant", { client: naturals(1), expires_at: naturals(2), version: [version] });
  const unusedOf = (version: Datum): Datum => tagged("unused", grantOf(version));
  const usedOf = (version: Datum): Datum =>
    tagged("used", one("spent", { granted: [grantOf(version)], token: naturals(1) }));
  const grant = grantOf(oauth20);
  const codeStates = complete("code_state", [tagged("absent"), unusedOf(oauth20), usedOf(oauth21)]);

  const issued = (status: Datum): Datum =>
    tagged(
      "token_of",
      one("issued_token", { code: naturals(2), client: naturals(1), status: [status] }),
    );
  const noToken = tagged("no_token");
  const slots = complete("token_slot", [noToken, ...every("token_status").map(issued)]);

  const codesOf = (unused: Datum, used: Datum): Datum =>
    table([
      [1, unusedOf(unused)],
      [2, usedOf(used)],
    ]);
  const tokens = table([
    [1, issued(tagged("active"))],
    [3, issued(tagged("revoked"))],
  ]);
  const stateAt = (clock: number, unused: Datum, used: Datum): Datum =>
    one("state", { clock: naturals(clock), codes: [codesOf(unused, used)], tokens: [tokens] });
  const state = stateAt(1, oauth20, oauth21);
  const states = [state, stateAt(2, oauth21, oauth20), stateAt(3, oauth20, oauth21)];
  const swapped = stateAt(1, oauth21, oauth20);

  const presentationsOf = (
    codes: readonly number[],
    clients: readonly number[],
    chosen: readonly number[],
    redirect: readonly Datum[],
  ): readonly Datum[] =>
    records("presentation", {
      code: naturals(...codes),
      client: naturals(...clients),
      token: naturals(...chosen),
      redirect,
    });
  const exchanges = [
    ...product(states, presentationsOf([1, 2, 3], [1, 2], [1, 2], sentRedirects)),
    ...product([...states, swapped], presentationsOf([1, 2], [1, 2], [2], noRedirect)),
    ...product(
      [swapped],
      [
        ...presentationsOf([1, 2], [1], [2], sentRedirects),
        ...presentationsOf([1], [1], [1], noRedirect),
      ],
    ),
  ];
  const valid = (token: number): Datum =>
    one("presentation", {
      code: naturals(2),
      client: naturals(1),
      token: naturals(token),
      authentication: [tagged("authenticated")],
      redirect: [tagged("same_redirect_uri")],
      verifier: [tagged("verifier_matches")],
    });
  const presentation = valid(2);
  const takenNumber = valid(1);

  const issuanceOf = (code: number, version: Datum): Datum =>
    one("issuance", {
      code: naturals(code),
      client: naturals(2),
      expires_at: naturals(3),
      version: [version],
    });
  const issuances = [
    issuanceOf(1, oauth20),
    issuanceOf(2, oauth21),
    issuanceOf(3, oauth20),
    issuanceOf(3, oauth21),
  ];

  const requests = [
    ...product(states, [
      ...issuances.map((value) => tagged("issue_code", value)),
      tagged("pass_time"),
    ]),
    ...exchanges.map(([current, value]) => [current, tagged("exchange_code", value)] as const),
  ];
  complete("command", requests.map(([, command]) => command));

  const exchanged = (code: number, granted: Datum, token: number): Datum =>
    tagged(
      "code_exchanged",
      one("exchange_record", { code: naturals(code), granted: [granted], token: naturals(token) }),
    );
  const replayed = (token: number): Datum =>
    tagged(
      "replay_detected",
      one("replay_record", { code: naturals(2), token: naturals(token) }),
    );
  const events = complete("event", [
    ...issuances.map((value) => tagged("code_issued", value)),
    exchanged(1, grant, 2),
    exchanged(3, grantOf(oauth21), 1),
    replayed(1),
    replayed(2),
    replayed(3),
    tagged("time_passed"),
  ]);

  const outcomes = complete("outcome", [
    tagged("no_event"),
    tagged("happened", tagged("time_passed")),
  ]);

  const initial = constantNamed("initial");

  const updates = (name: TableName, base: Datum, values: readonly Datum[]): readonly Case[] =>
    product(product([0, 1, 2, 3], [0, 1, 2, 3]), values).map(([[key, at], value]) => ({
      kind: "update",
      table: name,
      base,
      key,
      value,
      at,
    }));

  return [
    call("initial"),

    ...requests.map(([current, command]) => call("rule", current, command)),
    ...product(states, events).map(([current, event]) => call("apply", current, event)),
    ...events.map((event) => call("apply", initial, event)),

    ...inputs("decide").map((values) => call("decide", ...values)),
    ...inputs("check_redirect").map((values) => call("check_redirect", ...values)),

    ...[presentation, takenNumber].map((value) => call("exchange_with", state, value, grant)),
    ...codeStates.map((value) => call("replay_of", presentation, value)),
    ...product(redemptions, codeStates).map(([redemption, value]) =>
      call("answer", redemption, state, presentation, grant, value),
    ),
    ...outcomes.map((outcome) => call("numbered_reply", outcome)),
    ...outcomes.map((outcome) => call("numbered", outcome)),
    ...product(redemptions, outcomes).map(([redemption, outcome]) =>
      call("reply_for", redemption, outcome),
    ),
    ...product(redemptions, codeStates).map(([redemption, value]) =>
      call("ruled", redemption, state, presentation, grant, value),
    ),
    ...authentications.map((value) => call("unknown_code_reply", value)),
    ...codeStates.map((value) => call("present_at", state, presentation, value)),
    ...product(issuances, codeStates).map(([issuance, value]) =>
      call("issue_at", issuance, value),
    ),
    ...slots.map((slot) => call("revoke", slot)),

    ...product(OPERANDS, OPERANDS).map(([left, right]) =>
      call("match_client", natural(left), natural(right)),
    ),
    ...product(OPERANDS, OPERANDS).map(([now, limit]) =>
      call("timeliness_at", natural(now), natural(limit)),
    ),
    ...updates("codes", codesOf(oauth20, oauth21), codeStates),
    ...updates("tokens", tokens, slots),
  ];
};
