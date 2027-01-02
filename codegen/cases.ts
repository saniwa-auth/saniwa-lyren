import { constantNamed, natural, record, table, tagged, type Datum } from "./data.ts";
import type { Declaration, Program } from "./declarations.ts";

export type TableName = {
  readonly record: "state" | "access_state";
  readonly field: "codes" | "tokens" | "terms" | "sessions";
};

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
    ...product(
      states,
      presentationsOf([1, 2, 3], [1, 2], [1, 2], sentRedirects, answered, compared),
    ),
    ...product(
      [...states, swapped],
      presentationsOf([1, 2], [1, 2], [2], noRedirect, answered, compared),
    ),
    ...product(
      [swapped],
      [
        ...presentationsOf([1, 2], [1], [2], sentRedirects, answered, compared),
        ...presentationsOf([1], [1], [1], noRedirect, answered, compared),
      ],
    ),
    ...product(versions, owned([sameRedirect], [noCredentials], verifiers)),
    ...product(versions, owned([sameRedirect], answered, [noVerifier])),
    ...product(
      [state],
      [
        ...presentationsOf([3], [1], [2], [sameRedirect], [noCredentials], [matches]),
        ...presentationsOf([1, 2], [2], [2], [sameRedirect], [noCredentials], [matches]),
      ],
    ),
    ...product(publicStates, [
      ...owned([sameRedirect], [noCredentials], verifiers),
      ...owned([sameRedirect], answered, [matches]),
    ]),
    ...product(publicStates.slice(0, 1), [
      ...presentationsOf([1, 2], [2], [2], [sameRedirect], [noCredentials], [matches]),
      ...presentationsOf([1], [1], [1], [sameRedirect], [noCredentials], [matches]),
    ]),
    ...product(nonceStates, [
      ...owned([sameRedirect], [authenticated], verifiers),
      ...owned([sameRedirect], [noCredentials, unauthenticated], [noVerifier]),
    ]),
    ...product(bareStates, [
      ...owned([sameRedirect], [noCredentials], [matches, noVerifier]),
      ...owned([sameRedirect], [authenticated], [noVerifier]),
    ]),
    ...product(bareStates.slice(0, 1), owned([sameRedirect], [unauthenticated], [noVerifier])),
    ...product(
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
    ...product(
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
    ...product(versions, owned(wrongRedirects, [authenticated], [noVerifier])),
    ...product([state], owned(wrongRedirects, [noCredentials], [differs, noVerifier])),
    ...product(publicStates, owned(wrongRedirects, [noCredentials], verifiers)),
    ...product(nonceStates, owned(wrongRedirects, [authenticated], [matches])),
    ...product(bareStates, owned(wrongRedirects, [noCredentials], [noVerifier])),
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
    ...product(states, [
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

  const sessionStatuses = every("session_status");
  const termsWith = (token: number, session: number, expiresAt: number): Datum =>
    one("token_terms", {
      token: naturals(token),
      session: naturals(session),
      expires_at: naturals(expiresAt),
    });
  const termsSlots = complete("terms_slot", [
    tagged("no_terms"),
    ...product([1, 2, 3], [2, 3]).map(([session, expiresAt]) =>
      tagged("terms_of", termsWith(1, session, expiresAt)),
    ),
  ]);
  const sessions = table([
    [1, tagged("session_ongoing")],
    [2, tagged("session_ended")],
  ]);
  const accessWith = (terms: Datum): Datum =>
    one("access_state", { terms: [terms], sessions: [sessions] });
  // Token 2 was never issued and token 3 is revoked, so only token 1 can be accepted.
  const terms = table(
    [1, 2, 3].map((token) => [token, tagged("terms_of", termsWith(token, 1, 3))] as const),
  );
  const access = accessWith(terms);
  const accesses = [
    access,
    accessWith(table([])),
    ...[2, 3].map((session) =>
      accessWith(table([[1, tagged("terms_of", termsWith(1, session, 3))]])),
    ),
  ];
  const initialAccess = constantNamed("initial_access");

  const grantsOf = (
    tokensGiven: readonly number[],
    sessionsGiven: readonly number[],
    expiries: readonly number[],
    longest: readonly number[],
  ): readonly Datum[] =>
    records("access_grant", {
      token: naturals(...tokensGiven),
      session: naturals(...sessionsGiven),
      expires_at: naturals(...expiries),
      longest: naturals(...longest),
    });
  const lifetimeChecks = every("lifetime_check");
  const grantOutcomes = complete("grant_outcome", [
    tagged("nothing_granted"),
    ...[1, 2, 4].map((token) => tagged("access_granted", termsWith(token, 2, 4))),
  ]);
  const [accessGrant] = grantsOf([4], [1], [3], [2]);
  if (accessGrant === undefined) throw new Error("no sample grant of an access token");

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

    ...[
      "check_redirect",
      "check_client",
      "check_absent_pair",
      "check_verifier",
      "decide",
      "check_issue",
    ].flatMap((name) => inputs(name).map((values) => call(name, ...values))),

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
    ...product([presentation, withoutCredentials], codeStates).map(([presented, value]) =>
      call("present_at", state, presented, value),
    ),
    call("present_at", state, withoutVerifier, unusedOf(grantOf(oauth20, withoutChallenge))),
    ...product(issuances, codeStates).map(([issuance, value]) =>
      call("issue_at", issuance, value),
    ),
    ...product(every("issue_check"), [
      one("verdict", { reply: [tagged("accepted")], outcome: outcomes.slice(1) }),
      one("verdict", { reply: [tagged("host_reused_number")], outcome: outcomes.slice(0, 1) }),
    ]).map(([check, verdict]) => call("issue_checked", check, verdict)),
    ...slots.map((slot) => call("revoke", slot)),

    ...product(OPERANDS, OPERANDS).map(([left, right]) =>
      call("match_client", natural(left), natural(right)),
    ),
    ...product(OPERANDS, OPERANDS).map(([now, limit]) =>
      call("timeliness_at", natural(now), natural(limit)),
    ),
    ...updates({ record: "state", field: "codes" }, codesOf(pkce20, pkce21), codeStates),
    ...updates({ record: "state", field: "tokens" }, tokens, slots),

    call("initial_access"),
    ...product(product(states, accesses), [1, 2, 3, 4]).map(([[current, held], token]) =>
      call("judge_access", current, held, natural(token)),
    ),
    call("judge_access", initial, initialAccess, natural(1)),
    ...product(states, [
      ...grantsOf([4], [1, 2, 3], [1, 2, 3, 4], [0, 1, 2]),
      ...grantsOf([1], [1], [3, 4], [2]),
    ]).map(([current, value]) => call("grant_access", current, access, value)),
    ...product([access, initialAccess], grantOutcomes).map(([held, outcome]) =>
      call("apply_grant", held, outcome),
    ),
    ...["lifetime_within", "decide_access"].flatMap((name) =>
      inputs(name).map((values) => call(name, ...values)),
    ),
    ...product(product([0, 1, 2], [0, 1, 2, 3, 4]), [0, 1, 2]).map(([[now, limit], longest]) =>
      call("check_lifetime", natural(now), natural(limit), natural(longest)),
    ),
    ...lifetimeChecks.map((check) => call("grant_checked", accessGrant, check)),
    ...product(sessionStatuses, lifetimeChecks).map(([status, check]) =>
      call("grant_for", accessGrant, status, check),
    ),
    ...product(termsSlots, lifetimeChecks).map(([slot, check]) =>
      call("grant_at", accessGrant, tagged("session_ongoing"), check, slot),
    ),
    ...product(every("token_status"), termsSlots).map(([status, slot]) =>
      call("judge_terms", state, access, status, slot),
    ),
    ...product(termsSlots, slots).map(([held, slot]) =>
      call("judge_token", state, access, held, slot),
    ),
    ...updates({ record: "access_state", field: "terms" }, terms, termsSlots.slice(0, 2)),
    ...updates({ record: "access_state", field: "sessions" }, sessions, sessionStatuses),

    ...[
      "check_http",
      "check_host",
      "check_scheme",
      "check_pkce",
      "check_credentials_holder",
      "check_method",
      "uri_severity",
      "pkce_severity",
      "method_severity",
      "count_severity",
      "worse",
      "check_port",
    ].flatMap((name) => inputs(name).map((values) => call(name, ...values))),
    ...product(applications, parts).map(([application, value]) =>
      call("check_parts", application, value),
    ),
    ...product(applications, declaredUris).map(([application, uri]) =>
      call("check_uri", application, uri),
    ),
    ...records("client_declaration", {}).map((value) => call("judge_client", value)),
    ...product(product(every("severity"), applications), declaredUris).map(
      ([[severity, application], uri]) => call("judge_uri", severity, application, uri),
    ),
    ...product(applications, comparisons).map(([application, value]) =>
      call("check_comparison", application, value),
    ),
    ...product(applications, requestedRedirects).map(([application, redirect]) =>
      call("check_requested_redirect", application, redirect),
    ),
    ...records("authorization_request", {
      client: requestedClients,
      redirect: requestedRedirects,
    }).map((value) => call("check_request", value)),
  ];
};
