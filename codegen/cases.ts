import { attemptCases } from "./attempt-cases.ts";
import { constantNamed, natural, PROBES, record, table, tagged, type Datum } from "./data.ts";
import {
  MATCHED_MEANINGS,
  type Declaration,
  type MatchedMeaning,
  type Program,
  type Table,
  type Type,
} from "./declarations.ts";
import { signatureOf } from "./proofs.ts";
import { product, sampler } from "./samples.ts";

type TableName = Pick<Table, "record" | "field">;

export type Case =
  | {
      readonly kind: "call";
      readonly name: string;
      readonly arguments: readonly Datum[];
      readonly identifier?: MatchedMeaning;
    }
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

// The generated code has a type for a kind only if the program uses it.
const usedMatched = (program: Program): readonly MatchedMeaning[] => {
  const types: readonly Type[] = program.declarations.flatMap((declaration) => {
    switch (declaration.kind) {
      case "type":
        return declaration.constructors.flatMap(({ argument }) => argument ?? []);
      case "record":
        return declaration.fields.map((field) => field.type);
      case "function":
        return [...declaration.parameters, declaration.result];
      default:
        return [];
    }
  });
  const used = new Set<string>([
    ...types.flatMap((type) => (type.kind === "number" ? [type.meaning] : [])),
    ...program.tables.map((table) => table.key),
  ]);
  return MATCHED_MEANINGS.filter((meaning) => used.has(meaning));
};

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

// The automatic values do not put a difference in one time, number or owner into a whole state.
const sessionCases = (program: Program): readonly (readonly [string, readonly Case[]])[] => {
  const { one } = vocabulary(program);
  const n = (value: number): readonly Datum[] => [natural(value)];

  const proven = tagged("session_proven");
  const unproven = tagged("session_unproven");
  const consented = tagged("consented");
  const notConsented = tagged("not_consented");
  const none = tagged("no_session");
  const finished = tagged("session_finished");
  const noneOpened = tagged("none_opened");
  const openedAs = (number: number): Datum => tagged("opened_as", natural(number));
  const anyone = tagged("anyone");
  const awaitingUser = tagged("awaiting_user");
  const awaitingConsent = (user: number): Datum =>
    tagged("awaiting_consent", one("sign_in_mark", { user: n(user), at: n(1) }));

  type Entries = readonly (readonly [number, Datum])[];
  const session = (
    user: number,
    idleUntil: number,
    expiresAt: number,
    consents: Entries = [],
  ): Datum =>
    one("session_record", {
      user: n(user),
      signed_in_at: n(1),
      idle_until: n(idleUntil),
      expires_at: n(expiresAt),
      consents: [table(consents)],
    });
  const running = (record: Datum): Datum => tagged("session_running", record);
  const login = (
    progress: Datum,
    opened: Datum = noneOpened,
    expected: Datum = anyone,
  ): Datum =>
    tagged(
      "login_of",
      one("login_record", {
        browser: n(1),
        client: n(1),
        expires_at: n(9),
        expected: [expected],
        opened: [opened],
        progress: [progress],
      }),
    );
  const loginState = (sessions: Entries, held?: Datum, bindings: Entries = []): Datum =>
    one("login_state", {
      sessions: [table(sessions)],
      logins: [table(held === undefined ? [] : [[1, held]])],
      bindings: [table(bindings)],
    });
  const stateAt = (clock: number, codes: Entries = [], tokens: Entries = []): Datum =>
    one("state", { clock: n(clock), codes: [table(codes)], tokens: [table(tokens)] });
  const limits = one("session_limits", { idle: n(2), longest: n(5), login_lifetime: n(3) });

  const requestLogin = (prompt: string = "silent", proof: Datum = proven): Datum =>
    tagged(
      "request_login",
      one("login_request", {
        session: n(1),
        proof: [proof],
        client: n(1),
        prompt: [tagged(prompt)],
        age: [tagged("any_age")],
        expected: [anyone],
        login: n(1),
        browser: n(1),
        code: n(1),
      }),
    );
  const signIn = (proof: Datum = proven): Datum =>
    tagged(
      "sign_in",
      one("sign_in_request", {
        login: n(1),
        browser: n(1),
        password: [tagged("password_of", natural(1))],
        session: n(1),
        proof: [proof],
        candidate: n(2),
        spare: n(3),
      }),
    );
  const answer = (decision: string = "consent_allowed"): Datum =>
    tagged(
      "answer_consent",
      one("consent_request", {
        login: n(1),
        browser: n(1),
        decision: [tagged(decision)],
        session: n(1),
        proof: [proven],
        code: n(1),
      }),
    );
  const loginRule = (clock: number, held: Datum, command: Datum): Case =>
    call("login_rule", stateAt(clock), held, limits, command);

  const deadlines = [
    { idleUntil: 3, expiresAt: 9 },
    { idleUntil: 9, expiresAt: 3 },
  ].flatMap((deadline) => [2, 3, 4].map((now) => ({ ...deadline, now })));
  const standing = deadlines.map(({ now, idleUntil, expiresAt }) =>
    call("session_standing", natural(now), session(1, idleUntil, expiresAt)),
  );
  const presence = deadlines.map(({ now, idleUntil, expiresAt }) =>
    call("presence_at", natural(now), proven, running(session(1, idleUntil, expiresAt))),
  );
  const atDeadlines = deadlines.flatMap(({ now, idleUntil, expiresAt }) => {
    const agreed = running(session(1, idleUntil, expiresAt, [[1, consented]]));
    const unagreed = running(session(1, idleUntil, expiresAt));
    return [
      loginRule(now, loginState([[1, agreed]]), requestLogin()),
      loginRule(now, loginState([[1, agreed]], login(awaitingUser)), signIn()),
      loginRule(now, loginState([[4, agreed]], login(awaitingConsent(1), openedAs(4))), signIn()),
      loginRule(now, loginState([[1, agreed]], login(awaitingConsent(1), openedAs(4))), signIn()),
      loginRule(now, loginState([[1, unagreed]], login(awaitingConsent(1))), answer()),
    ];
  });

  const live = running(session(1, 9, 9));
  const expired = running(session(1, 3, 3));
  const others = running(session(2, 9, 9));

  const resent = [1, 2, 3, 4].flatMap((earlier) =>
    [live, expired].flatMap((kept) =>
      (earlier === 1 ? [null] : [none, others, finished, live]).flatMap((cookie) => {
        const sessions: Entries =
          cookie === null ? [[1, kept]] : [[1, cookie], [earlier, kept]];
        const held = loginState(sessions, login(awaitingConsent(1), openedAs(earlier)));
        return [loginRule(4, held, signIn()), loginRule(4, held, signIn(unproven))];
      }),
    ),
  );

  // The sessions of the cookie and of the first response decide which path asks for a new number.
  const numbers = [none, others, finished];
  const earliers: readonly (readonly [Datum, Datum | null])[] = [
    [noneOpened, null],
    [openedAs(4), null],
    [openedAs(4), finished],
    [openedAs(4), others],
    [openedAs(4), expired],
    [openedAs(4), live],
  ];
  const taken = [none, others, finished, expired, live].flatMap((cookie) =>
    (cookie === live ? [none] : numbers).flatMap((candidate) =>
      (cookie === live ? [none] : numbers).flatMap((spare) => {
        const sessions: Entries = [
          [1, cookie],
          [2, candidate],
          [3, spare],
        ];
        return [
          loginRule(4, loginState(sessions, login(awaitingUser)), signIn()),
          ...earliers.map(([opened, first]) => {
            const held = loginState(
              first === null ? sessions : [...sessions, [4, first]],
              login(awaitingConsent(1), opened),
            );
            return loginRule(4, held, signIn());
          }),
        ];
      }),
    ),
  );

  const both: Entries = [
    [1, others],
    [4, others],
  ];
  const closingBoth = [
    loginRule(4, loginState(both, login(awaitingUser, openedAs(4))), signIn()),
    loginRule(
      4,
      loginState(both, login(awaitingUser, openedAs(4), tagged("only_user", natural(2)))),
      signIn(),
    ),
    loginRule(
      4,
      loginState([[1, others], [4, expired]], login(awaitingConsent(1), openedAs(4))),
      signIn(),
    ),
    ...["consent_allowed", "consent_denied"].map((decision) =>
      loginRule(
        4,
        loginState([[1, live], [4, others]], login(awaitingConsent(1), openedAs(4))),
        answer(decision),
      ),
    ),
  ];

  const afterOpening = [null, finished, expired, live].flatMap((first) => {
    const sessions: Entries = first === null ? [[1, live]] : [[1, live], [4, first]];
    return [
      loginRule(4, loginState(sessions, login(awaitingUser, openedAs(4))), signIn()),
      ...[signIn(), answer("consent_allowed"), answer("consent_denied")].map((command) =>
        loginRule(4, loginState(sessions, login(awaitingConsent(1), openedAs(4))), command),
      ),
    ];
  });

  const consents: readonly Entries[] = [
    [],
    [[2, consented]],
    [[1, notConsented]],
    [[1, consented]],
  ];
  const agreement = consents.flatMap((entries) =>
    ["silent", "ask_nothing", "ask_consent", "ask_sign_in"].map((prompt) =>
      loginRule(4, loginState([[1, running(session(1, 9, 9, entries))]]), requestLogin(prompt)),
    ),
  );

  const stored = (number: number): Datum =>
    tagged("closes_session", natural(number));
  const applied = [1, 4].map((closed) =>
    call(
      "apply_login",
      loginState(
        [
          [1, live],
          [4, others],
        ],
        login(awaitingUser),
      ),
      one("login_effect", {
        session: [
          tagged(
            "session_stored",
            one("stored_session", { session: n(2), record: [session(1, 9, 9, [[1, consented]])] }),
          ),
        ],
        first: [stored(closed)],
        second: [stored(5 - closed)],
        login: [tagged("login_unchanged")],
        binding: [tagged("code_unbound")],
      }),
    ),
  );

  const granted = one("grant", {
    client: n(1),
    expires_at: n(9),
    version: [tagged("oauth_2_0")],
    challenge: [tagged("with_challenge")],
    kind: [tagged("confidential")],
  });
  const presentation = one("presentation", {
    code: n(1),
    client: n(1),
    token: n(1),
    authentication: [tagged("authenticated")],
    redirect: [tagged("same_redirect_uri")],
    verifier: [tagged("verifier_matches")],
  });
  const binding = (client: number, user: number, number: number): Entries => [
    [
      1,
      tagged(
        "bound_to",
        one("code_binding", {
          client: n(client),
          user: n(user),
          session: n(number),
          signed_in_at: n(1),
        }),
      ),
    ],
  ];
  const owners: Entries = [
    [1, live],
    [2, others],
    [3, finished],
  ];
  const exchanged = [
    binding(1, 1, 1),
    binding(2, 1, 1),
    binding(1, 2, 1),
    binding(1, 1, 2),
    binding(1, 1, 3),
    binding(1, 1, 4),
  ].map((bindings) =>
    call(
      "exchange_for_user",
      stateAt(1, [[1, tagged("unused", granted)]]),
      loginState(owners, undefined, bindings),
      presentation,
    ),
  );
  const issued = stateAt(
    1,
    [],
    [
      [
        1,
        tagged(
          "token_of",
          one("issued_token", { code: n(1), client: n(1), status: [tagged("active")] }),
        ),
      ],
    ],
  );
  const termsOf = (number: number): Datum =>
    tagged("terms_of", one("token_terms", { token: n(1), session: n(number), expires_at: n(9) }));
  const bearers = [
    { bindings: binding(1, 1, 1), terms: 1 },
    { bindings: binding(2, 1, 1), terms: 1 },
    { bindings: binding(1, 2, 1), terms: 1 },
    { bindings: binding(1, 1, 2), terms: 1 },
    { bindings: binding(1, 1, 1), terms: 2 },
  ].map(({ bindings, terms }) => {
    const access = one("access_state", {
      terms: [table([[1, termsOf(terms)]])],
      sessions: [table([])],
    });
    const held = loginState(
      [
        [1, live],
        [2, live],
      ],
      undefined,
      bindings,
    );
    return { access, held, terms: termsOf(terms) };
  });

  const hinted = (signature: string): Datum =>
    tagged(
      "readable_hint",
      one("hint_claims", {
        signature: [tagged(signature)],
        algorithm: [tagged("expected_algorithm")],
        key: [tagged("own_key")],
        issuer: [tagged("own_issuer")],
        subject: [tagged("with_subject")],
        audience: [tagged("single_audience", natural(1))],
      }),
    );
  const verified = hinted("signature_verified");
  const logoutRecord = (progress: string, target: number): Datum =>
    one("logout_record", {
      browser: n(1),
      target: n(target),
      leaving: [tagged("returns_to", natural(1))],
      expires_at: n(3),
      progress: [tagged(progress)],
    });
  const logoutOf = (progress: string, target: number): Datum =>
    tagged("logout_of", logoutRecord(progress, target));
  const logoutState = (sessions: Entries, held?: Datum): Datum =>
    one("logout_state", {
      login: [loginState(sessions)],
      logouts: [table(held === undefined ? [] : [[1, held]])],
    });
  const requestLogout = (hint: Datum, registered: number, proof: Datum): Datum =>
    tagged(
      "request_logout",
      one("logout_request", {
        departure: [
          one("departure_request", {
            hint: [hint],
            asked: [tagged("client_omitted")],
            registered: n(registered),
            uri: [tagged("return_uri_registered")],
          }),
        ],
        session: n(1),
        proof: [proof],
        logout: n(1),
        browser: n(1),
      }),
    );
  const answerLogout = (
    decision: string,
    { cookie = 1, shown = 1, browser = 1, proof = proven } = {},
  ): Datum =>
    tagged(
      "answer_logout",
      one("logout_answer", {
        logout: n(1),
        browser: n(browser),
        shown: n(shown),
        decision: [tagged(decision)],
        session: n(cookie),
        proof: [proof],
      }),
    );
  const logoutRule = (clock: number, held: Datum, command: Datum): Case =>
    call("logout_rule", stateAt(clock), held, natural(2), command);

  const running12: Entries = [
    [1, live],
    [2, others],
  ];
  const confirmed = "logout_confirmed";
  const departures = [
    [verified, 1],
    [verified, 2],
    [hinted("signature_unverified"), 1],
    [tagged("no_hint"), 1],
  ] as const;
  const requests = departures.flatMap(([hint, registered]) =>
    [proven, unproven].map((proof) =>
      logoutRule(1, logoutState(running12), requestLogout(hint, registered, proof)),
    ),
  );
  const answers = ["awaiting_answer", "logout_done", "kept_signed_in"].flatMap((progress) =>
    [confirmed, "logout_canceled"].flatMap((decision) =>
      [{}, { cookie: 2 }, { proof: unproven }].map((cookie) =>
        logoutRule(2, logoutState(running12, logoutOf(progress, 1)), answerLogout(decision, cookie)),
      ),
    ),
  );
  const waiting = logoutOf("awaiting_answer", 1);
  // After the target moved to session 2, a page that showed session 1 is an old one.
  const oldPages = [{ cookie: 2 }, { cookie: 2, shown: 2 }, { proof: unproven }].map((sent) =>
    logoutRule(
      2,
      logoutState(running12, logoutOf("awaiting_answer", 2)),
      answerLogout(confirmed, sent),
    ),
  );
  const targets = [none, finished, expired].map((target) =>
    logoutRule(2, logoutState([[1, target]], waiting), answerLogout(confirmed)),
  );
  const guarded = [
    logoutRule(3, logoutState(running12, waiting), answerLogout(confirmed)),
    logoutRule(2, logoutState(running12, waiting), answerLogout(confirmed, { browser: 2 })),
    logoutRule(2, logoutState(running12), answerLogout(confirmed)),
    logoutRule(2, logoutState(running12, waiting), requestLogout(verified, 1, proven)),
  ];
  const recorded = [
    logoutRule(2, logoutState([[1, live]], waiting), answerLogout(confirmed, { cookie: 2 })),
    logoutRule(
      2,
      logoutState(
        [
          [1, live],
          [2, finished],
        ],
        waiting,
      ),
      answerLogout(confirmed, { cookie: 2 }),
    ),
    logoutRule(
      2,
      logoutState(
        [
          [1, finished],
          [2, others],
        ],
        waiting,
      ),
      answerLogout(confirmed, { cookie: 2, proof: unproven }),
    ),
  ];
  const signedOut = [
    tagged("logout_unchanged"),
    tagged(
      "logout_stored",
      one("stored_logout", { logout: n(1), record: [logoutRecord("logout_done", 1)] }),
    ),
  ].flatMap((change) =>
    [1, 2].map((closed) =>
      call(
        "apply_logout",
        logoutState(running12, waiting),
        one("logout_verdict", {
          reply: [tagged("logout_complete", tagged("stays"))],
          closing: [stored(closed)],
          change: [change],
        }),
      ),
    ),
  );

  const automatic = automaticCases(program);
  const added = (name: string, cases: readonly Case[]): readonly [string, readonly Case[]] => [
    name,
    [...automatic(name), ...cases],
  ];
  return [
    added("session_standing", standing),
    added("presence_at", presence),
    added("login_rule", [...atDeadlines, ...resent, ...taken, ...closingBoth, ...afterOpening, ...agreement]),
    added("apply_login", applied),
    added("apply_logout", signedOut),
    added("logout_rule", [
      ...requests,
      ...answers,
      ...oldPages,
      ...targets,
      ...guarded,
      ...recorded,
    ]),
    added("exchange_for_user", exchanged),
    added(
      "judge_bearer",
      bearers.map(({ access, held }) => call("judge_bearer", issued, access, held, natural(1))),
    ),
    added(
      "answer_userinfo",
      bearers.map(({ access, held }) => call("answer_userinfo", issued, access, held, natural(1))),
    ),
    added(
      "judge_recorded",
      bearers.map(({ access, held, terms }) =>
        call("judge_recorded", terms, issued, access, held, natural(1)),
      ),
    ),
  ];
};

// The automatic values do not put a recorded nonce, or an expiry time next to a limit, into a whole response.
const identityCases = (program: Program): readonly (readonly [string, readonly Case[]])[] => {
  const { one } = vocabulary(program);
  const nonceOf = (value: number): Datum => tagged("nonce_of", natural(value));
  const terms = {
    version: [tagged("oauth_2_0")],
    challenge: [tagged("with_challenge")],
    kind: [tagged("confidential")],
  };
  const grantTo = (client: number): Datum =>
    one("grant", { client: naturals(client), expires_at: naturals(9), ...terms });
  const spent = one("spent", { granted: [grantTo(1)], token: naturals(1) });
  const clock = 3;
  const held = one("identity_state", {
    current: [
      one("state", {
        clock: naturals(clock),
        codes: [
          table([
            [1, tagged("unused", grantTo(1))],
            [2, tagged("unused", grantTo(2))],
            [3, tagged("used", spent)],
          ]),
        ],
        tokens: [table([])],
      }),
    ],
    nonces: [
      table([
        [1, nonceOf(2)],
        [3, nonceOf(1)],
      ]),
    ],
  });
  // The values of a binding differ from each other, so that taking one for another is visible.
  const sessionOf = (user: number): Datum =>
    tagged(
      "session_running",
      one("session_record", {
        user: naturals(user),
        signed_in_at: naturals(0),
        idle_until: naturals(9),
        expires_at: naturals(9),
        consents: [table([])],
      }),
    );
  const boundTo = (client: number, user: number, session: number, signedInAt: number): Datum =>
    tagged(
      "bound_to",
      one("code_binding", {
        client: naturals(client),
        user: naturals(user),
        session: naturals(session),
        signed_in_at: naturals(signedInAt),
      }),
    );
  const loginOf = (first: Datum, session: Datum = sessionOf(2)): Datum =>
    one("login_state", {
      sessions: [
        table([
          [3, session],
          [1, sessionOf(3)],
        ]),
      ],
      logins: [table([])],
      bindings: [
        table([
          [1, first],
          [2, boundTo(2, 3, 1, 2)],
          [3, boundTo(1, 2, 3, 1)],
        ]),
      ],
    });
  const signed = loginOf(boundTo(1, 2, 3, 1));
  const unbacked = [
    loginOf(tagged("no_binding")),
    loginOf(boundTo(2, 2, 3, 1)),
    loginOf(boundTo(1, 2, 3, 1), sessionOf(1)),
    loginOf(boundTo(1, 2, 3, 1), tagged("session_finished")),
    loginOf(boundTo(1, 2, 3, 1), tagged("no_session")),
  ];
  const requested = (code: number, client: number, expiresAt: number): Datum =>
    one("identity_request", {
      presentation: [
        one("presentation", {
          code: naturals(code),
          client: naturals(client),
          token: naturals(2),
          authentication: [tagged("authenticated")],
          redirect: [tagged("same_redirect_uri")],
          verifier: [tagged("verifier_matches")],
        }),
      ],
      expires_at: naturals(expiresAt),
      longest: naturals(2),
    });
  const exchanges = [
    [1, 1],
    [2, 2],
    [1, 2],
    [3, 1],
  ] as const;
  const responses = exchanges.flatMap(([code, client]) =>
    [clock, clock + 1, clock + 2, clock + 3].map((expiresAt) =>
      call("respond", held, signed, requested(code, client, expiresAt)),
    ),
  );
  const refused = unbacked.flatMap((login) =>
    [clock, clock + 1].map((expiresAt) =>
      call("respond", held, login, requested(1, 1, expiresAt)),
    ),
  );

  const issuance = one("issuance", {
    code: naturals(2),
    client: naturals(1),
    expires_at: naturals(9),
    ...terms,
    nonce: [tagged("with_nonce")],
  });
  const exchange = one("exchange_record", {
    code: naturals(1),
    granted: [grantTo(1)],
    token: naturals(2),
  });
  const applied = [tagged("code_issued", issuance), tagged("code_exchanged", exchange)].map(
    (event) =>
      call(
        "apply_response",
        held,
        tagged(
          "response_issued",
          one("issued_response", {
            verdict: [
              one("verdict", {
                reply: [tagged("accepted")],
                outcome: [tagged("happened", event)],
              }),
            ],
            claims: [
              one("identity_claims", {
                subject: naturals(2),
                audience: naturals(1),
                nonce: [nonceOf(2)],
                issued_at: naturals(clock),
                expires_at: naturals(clock + 1),
                authenticated_at: naturals(1),
                session: naturals(3),
              }),
            ],
          }),
        ),
      ),
  );

  const automatic = automaticCases(program);
  return [
    ["respond", [...automatic("respond"), ...responses, ...refused]],
    ["apply_response", [...automatic("apply_response"), ...applied]],
  ];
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
    [
      "match_number",
      usedMatched(program).flatMap((identifier) =>
        pairs(naturals(1, 2, 3), naturals(1, 2, 3)).map(
          (operands): Case => ({ kind: "call", name: "match_number", identifier, arguments: operands }),
        ),
      ),
    ],
    calls("timeliness_at", pairs(OPERANDS.map(natural), OPERANDS.map(natural))),
    calls("room_under", pairs(OPERANDS.map(natural), OPERANDS.map(natural))),
    calls("one_fewer", OPERANDS.map((made) => [natural(made)])),
    [
      "state.codes",
      updates({ record: "state", field: "codes" }, codesOf(pkce20, pkce21), UPDATE_KEYS, codeStates),
    ],
    ["state.tokens", updates({ record: "state", field: "tokens" }, tokens, UPDATE_KEYS, slots)],
    calls("check_parts", pairs(applications, parts)),
    calls("check_uri", pairs(applications, declaredUris)),
    calls("check_post_logout_parts", pairs(applications, parts)),
    calls("check_post_logout_uri", pairs(applications, declaredUris)),
    calls("judge_client", records("client_declaration", {}).map((value) => [value])),
    calls(
      "judge_uri",
      pairs(pairs(every("severity"), applications), declaredUris).map(
        ([[severity, application], uri]) => [severity, application, uri],
      ),
    ),
    calls(
      "judge_post_logout_uri",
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
    ...sessionCases(program),
    ...identityCases(program),
    ...attemptCases(one, automaticCases(program)),
  ]);
};

// To add inputs to the automatic ones, write an entry above that spreads `automaticCases(program)(name)`.
const automaticCases = (program: Program) => {
  const { samples, constructorsOf, parameters } = sampler(program);
  return (subject: string): readonly Case[] => {
    const declared = program.tables.find((table) => subjectOf(table) === subject);
    if (declared === undefined) {
      const signature = signatureOf(program, subject);
      return parameters(signature.parameters, signature.result).map((values) =>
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
