import { constantNamed, natural, PROBES, record, table, tagged, type Datum } from "./data.ts";
import type { Declaration, Program, Table } from "./declarations.ts";
import { signatureOf } from "./proofs.ts";
import { product, sampler } from "./samples.ts";

type TableName = Pick<Table, "record" | "field">;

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

const OPERANDS = [0, 1, 2, 3, 4];
const UPDATE_KEYS = [0, 1, 2, 3];

const call = (name: string, ...values: readonly Datum[]): Case => ({
  kind: "call",
  name,
  arguments: values,
});

const naturals = (...values: readonly number[]): readonly Datum[] => values.map(natural);

const pairs = <Left, Right>(
  left: readonly Left[],
  right: readonly Right[],
): readonly (readonly [Left, Right])[] =>
  left.flatMap((first) => right.map((second) => [first, second] as const));

const updates = (
  name: TableName,
  base: Datum,
  keys: readonly number[],
  values: readonly Datum[],
): readonly Case[] =>
  pairs(pairs(keys, keys), values).map(([[key, at], value]) => ({
    kind: "update",
    table: name,
    base,
    key,
    value,
    at,
  }));

const subjectOf = ({ record, field }: TableName): string => `${record}.${field}`;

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
    return product(sets).map((row) => record(Object.fromEntries(row)));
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

  return { every, records, one, complete };
};

// These replace the cases made from the types, because they were chosen to reach particular branches.
const writtenCases = (program: Program): ReadonlyMap<string, readonly Case[]> => {
  const { every, records, one, complete } = vocabulary(program);
  const redemptions = every("redemption");

  const oauth20 = tagged("oauth_2_0");
  const oauth21 = tagged("oauth_2_1");
  complete("oauth_version", [oauth20, oauth21]);
  const sameRedirect = tagged("same_redirect_uri");
  const sentRedirects = [sameRedirect, tagged("different_redirect_uri")];
  const noRedirect = [tagged("no_redirect_uri")];
  complete("redirect_match", [...sentRedirects, ...noRedirect]);
  const wrongRedirects = [tagged("different_redirect_uri"), ...noRedirect];
  const authenticated = tagged("authenticated");
  const noCredentials = tagged("no_credentials");
  const unauthenticated = tagged("unauthenticated");
  complete("client_authentication", [authenticated, noCredentials, unauthenticated]);
  const confidential = tagged("confidential");
  const publicKind = tagged("public");
  complete("client_kind", [confidential, publicKind]);
  const withChallenge = tagged("with_challenge");
  const withoutChallenge = tagged("without_challenge");
  complete("code_challenge", [withChallenge, withoutChallenge]);
  const matches = tagged("verifier_matches");
  const differs = tagged("verifier_differs");
  const noVerifier = tagged("no_verifier");
  const verifiers = complete("verifier_match", [matches, differs, noVerifier]);
  const withNonce = tagged("with_nonce");
  const withoutNonce = tagged("without_nonce");
  complete("nonce_presence", [withNonce, withoutNonce]);

  const grantOf = (
    version: Datum,
    challenge: Datum = withChallenge,
    kind: Datum = confidential,
  ): Datum =>
    one("grant", {
      client: naturals(1),
      expires_at: naturals(2),
      version: [version],
      challenge: [challenge],
      kind: [kind],
    });
  const unusedOf = (granted: Datum): Datum => tagged("unused", granted);
  const usedOf = (granted: Datum): Datum =>
    tagged("used", one("spent", { granted: [granted], token: naturals(1) }));
  const grant = grantOf(oauth20);
  const codeStates = complete("code_state", [
    tagged("absent"),
    unusedOf(grant),
    usedOf(grantOf(oauth21)),
  ]);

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
  const stateWith = (clock: number, codes: Datum): Datum =>
    one("state", { clock: naturals(clock), codes: [codes], tokens: [tokens] });
  const stateAt = (clock: number, unused: Datum, used: Datum): Datum =>
    stateWith(clock, codesOf(unused, used));
  const pkce20 = grantOf(oauth20);
  const pkce21 = grantOf(oauth21);
  const state = stateAt(1, pkce20, pkce21);
  const swapped = stateAt(1, pkce21, pkce20);
  const versions = [state, stateAt(2, pkce21, pkce20)];
  const states = [...versions, stateAt(3, pkce20, pkce21)];
  const bothVersions = (challenge: Datum, kind: Datum): readonly Datum[] => [
    stateAt(1, grantOf(oauth20, challenge, kind), grantOf(oauth21, challenge, kind)),
    stateAt(1, grantOf(oauth21, challenge, kind), grantOf(oauth20, challenge, kind)),
  ];
  const publicStates = bothVersions(withChallenge, publicKind);
  const nonceStates = bothVersions(withoutChallenge, confidential);
  const bareStates = bothVersions(withoutChallenge, publicKind);
  const expiredStates = [
    stateAt(3, grantOf(oauth20, withChallenge, publicKind), pkce21),
    stateAt(3, grantOf(oauth20, withoutChallenge), pkce21),
  ];
  const nonceIssued = stateWith(
    1,
    table([
      [
        3,
        unusedOf(
          one("grant", {
            client: naturals(2),
            expires_at: naturals(3),
            version: [oauth20],
            challenge: [withoutChallenge],
            kind: [confidential],
          }),
        ),
      ],
    ]),
  );

  const presentationsOf = (
    codes: readonly number[],
    clients: readonly number[],
    chosen: readonly number[],
    redirect: readonly Datum[],
    authentication: readonly Datum[],
    verifier: readonly Datum[],
  ): readonly Datum[] =>
    records("presentation", {
      code: naturals(...codes),
      client: naturals(...clients),
      token: naturals(...chosen),
      authentication,
      redirect,
      verifier,
    });
  const answered = [authenticated, unauthenticated];
  const compared = [matches, differs];
  const owned = (
    redirect: readonly Datum[],
    authentication: readonly Datum[],
    verifier: readonly Datum[],
  ): readonly Datum[] => presentationsOf([1, 2], [1], [2], redirect, authentication, verifier);
  const exchanges = [
    ...pairs(
      states,
      presentationsOf([1, 2, 3], [1, 2], [1, 2], sentRedirects, answered, compared),
    ),
    ...pairs(
      [...states, swapped],
      presentationsOf([1, 2], [1, 2], [2], noRedirect, answered, compared),
    ),
    ...pairs(
      [swapped],
      [
        ...presentationsOf([1, 2], [1], [2], sentRedirects, answered, compared),
        ...presentationsOf([1], [1], [1], noRedirect, answered, compared),
      ],
    ),
    ...pairs(versions, owned([sameRedirect], [noCredentials], verifiers)),
    ...pairs(versions, owned([sameRedirect], answered, [noVerifier])),
    ...pairs(
      [state],
      [
        ...presentationsOf([3], [1], [2], [sameRedirect], [noCredentials], [matches]),
        ...presentationsOf([1, 2], [2], [2], [sameRedirect], [noCredentials], [matches]),
      ],
    ),
    ...pairs(publicStates, [
      ...owned([sameRedirect], [noCredentials], verifiers),
      ...owned([sameRedirect], answered, [matches]),
    ]),
    ...pairs(publicStates.slice(0, 1), [
      ...presentationsOf([1, 2], [2], [2], [sameRedirect], [noCredentials], [matches]),
      ...presentationsOf([1], [1], [1], [sameRedirect], [noCredentials], [matches]),
    ]),
    ...pairs(nonceStates, [
      ...owned([sameRedirect], [authenticated], verifiers),
      ...owned([sameRedirect], [noCredentials, unauthenticated], [noVerifier]),
    ]),
    ...pairs(bareStates, [
      ...owned([sameRedirect], [noCredentials], [matches, noVerifier]),
      ...owned([sameRedirect], [authenticated], [noVerifier]),
    ]),
    ...pairs(bareStates.slice(0, 1), owned([sameRedirect], [unauthenticated], [noVerifier])),
    ...pairs(
      expiredStates,
      presentationsOf(
        [1],
        [1],
        [2],
        [sameRedirect],
        [authenticated, noCredentials],
        [matches, noVerifier],
      ),
    ),
    ...pairs(
      [nonceIssued],
      presentationsOf(
        [3],
        [2],
        [2],
        [sameRedirect],
        [authenticated, noCredentials],
        [noVerifier],
      ),
    ),
    ...pairs(versions, owned(wrongRedirects, [authenticated], [noVerifier])),
    ...pairs([state], owned(wrongRedirects, [noCredentials], [differs, noVerifier])),
    ...pairs(publicStates, owned(wrongRedirects, [noCredentials], verifiers)),
    ...pairs(nonceStates, owned(wrongRedirects, [authenticated], [matches])),
    ...pairs(bareStates, owned(wrongRedirects, [noCredentials], [noVerifier])),
  ];
  const presentationWith = (
    token: number,
    authentication: Datum,
    verifier: Datum,
  ): Datum =>
    one("presentation", {
      code: naturals(2),
      client: naturals(1),
      token: naturals(token),
      authentication: [authentication],
      redirect: [sameRedirect],
      verifier: [verifier],
    });
  const presentation = presentationWith(2, authenticated, matches);
  const takenNumber = presentationWith(1, authenticated, matches);
  const withoutCredentials = presentationWith(2, noCredentials, matches);
  const withoutVerifier = presentationWith(2, authenticated, noVerifier);

  const issuanceOf = (
    code: number,
    version: Datum,
    challenge: Datum,
    kind: Datum,
    nonce: Datum,
  ): Datum =>
    one("issuance", {
      code: naturals(code),
      client: naturals(2),
      expires_at: naturals(3),
      version: [version],
      challenge: [challenge],
      kind: [kind],
      nonce: [nonce],
    });
  const issuances = [
    issuanceOf(1, oauth20, withChallenge, confidential, withNonce),
    issuanceOf(2, oauth21, withChallenge, publicKind, withoutNonce),
    issuanceOf(3, oauth20, withoutChallenge, confidential, withNonce),
    issuanceOf(3, oauth21, withChallenge, confidential, withNonce),
  ];
  const checkedIssuances = [
    ...records("issuance", { code: naturals(3), client: naturals(2), expires_at: naturals(3) }),
    issuanceOf(1, oauth20, withoutChallenge, publicKind, withNonce),
  ];

  const requests = [
    ...pairs(states, [
      ...issuances.map((value) => tagged("issue_code", value)),
      tagged("pass_time"),
    ]),
    ...checkedIssuances.map((value) => [state, tagged("issue_code", value)] as const),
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
    exchanged(3, pkce21, 1),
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

  const applications = every("application_type");
  const parts = records("uri_parts", {});
  const declaredUris = complete("declared_uri", [
    tagged("relative_uri"),
    ...parts.map((value) => tagged("absolute_uri", value)),
  ]);
  const comparisons = records("uri_comparison", {});
  const requestedClients = complete("requested_client", [
    tagged("no_client_id"),
    tagged("repeated_client_id"),
    tagged("unknown_client_id"),
    ...applications.map((application) => tagged("known_client_id", application)),
  ]);
  const requestedRedirects = complete("requested_redirect", [
    tagged("redirect_uri_absent"),
    tagged("redirect_uri_repeated"),
    ...comparisons.map((value) => tagged("redirect_uri_sent", value)),
  ]);

  const calls = (name: string, inputs: readonly (readonly Datum[])[]) =>
    [name, inputs.map((values) => call(name, ...values))] as const;

  return new Map([
    calls("rule", requests),
    [
      "apply",
      [
        ...pairs(states, events).map(([current, event]) => call("apply", current, event)),
        ...events.map((event) => call("apply", initial, event)),
      ],
    ],
    calls("exchange_with", [presentation, takenNumber].map((value) => [state, value, grant])),
    calls("replay_of", codeStates.map((value) => [presentation, value])),
    calls(
      "answer",
      pairs(redemptions, codeStates).map(([redemption, value]) => [
        redemption,
        state,
        presentation,
        grant,
        value,
      ]),
    ),
    calls("numbered_reply", outcomes.map((outcome) => [outcome])),
    calls("numbered", outcomes.map((outcome) => [outcome])),
    calls("reply_for", pairs(redemptions, outcomes)),
    calls(
      "ruled",
      pairs(redemptions, codeStates).map(([redemption, value]) => [
        redemption,
        state,
        presentation,
        grant,
        value,
      ]),
    ),
    calls("present_at", [
      ...pairs([presentation, withoutCredentials], codeStates).map(([presented, value]) => [
        state,
        presented,
        value,
      ]),
      [state, withoutVerifier, unusedOf(grantOf(oauth20, withoutChallenge))],
    ]),
    calls("issue_at", pairs(issuances, codeStates)),
    calls(
      "issue_checked",
      pairs(every("issue_check"), [
        one("verdict", { reply: [tagged("accepted")], outcome: outcomes.slice(1) }),
        one("verdict", { reply: [tagged("host_reused_number")], outcome: outcomes.slice(0, 1) }),
      ]),
    ),
    calls("revoke", slots.map((slot) => [slot])),
    calls("match_client", pairs(OPERANDS.map(natural), OPERANDS.map(natural))),
    calls("timeliness_at", pairs(OPERANDS.map(natural), OPERANDS.map(natural))),
    [
      "state.codes",
      updates({ record: "state", field: "codes" }, codesOf(pkce20, pkce21), UPDATE_KEYS, codeStates),
    ],
    ["state.tokens", updates({ record: "state", field: "tokens" }, tokens, UPDATE_KEYS, slots)],
    calls("check_parts", pairs(applications, parts)),
    calls("check_uri", pairs(applications, declaredUris)),
    calls("judge_client", records("client_declaration", {}).map((value) => [value])),
    calls(
      "judge_uri",
      pairs(pairs(every("severity"), applications), declaredUris).map(
        ([[severity, application], uri]) => [severity, application, uri],
      ),
    ),
    calls("check_comparison", pairs(applications, comparisons)),
    calls("check_requested_redirect", pairs(applications, requestedRedirects)),
    calls(
      "check_request",
      records("authorization_request", {
        client: requestedClients,
        redirect: requestedRedirects,
      }).map((value) => [value]),
    ),
  ]);
};

// To add inputs to the automatic ones, write an entry above that spreads `automaticCases(program)(name)`.
const automaticCases = (program: Program) => {
  const { samples, constructorsOf, parameters } = sampler(program);
  return (subject: string): readonly Case[] => {
    const declared = program.tables.find((table) => subjectOf(table) === subject);
    if (declared === undefined) {
      return parameters(signatureOf(program, subject).parameters).map((values) =>
        call(subject, ...values),
      );
    }
    const { record, field, value } = declared;
    const [base] = samples({ kind: "table", record, field });
    if (base === undefined || value.kind !== "sum") {
      throw new Error(`table "${subject}" has no sample value`);
    }
    const values = constructorsOf(value.name).flatMap((held) => held.slice(0, 1));
    return updates({ record, field }, base, PROBES, values);
  };
};

const subjectsOf = (program: Program): readonly string[] => [
  ...program.declarations.flatMap((declaration) =>
    declaration.kind === "type" ||
    declaration.kind === "record" ||
    (declaration.kind === "primitive" && declaration.operation.kind === "table_update")
      ? []
      : [declaration.name],
  ),
  ...program.tables.map(subjectOf),
];

export const casesFor = (program: Program): readonly Case[] => {
  const written = writtenCases(program);
  const subjects = subjectsOf(program);
  const stale = [...written.keys()].find((name) => !subjects.includes(name));
  if (stale !== undefined) {
    throw new Error(`cases are written for "${stale}", which the specification does not have`);
  }
  const automatic = automaticCases(program);
  return subjects.flatMap((subject) => written.get(subject) ?? automatic(subject));
};
