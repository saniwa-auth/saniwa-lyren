# Threat model

English | [日本語](ja/threat-model.md)

This document describes the design of a model of attackers and browsers around the rules in `spec/`. The model covers a user with several tabs and an attacker who can send requests in any order. The purpose is to prove which attacks the rules prevent, and to state which attacks they leave to the client or the host.

Most of the model is a plan. `proofs/` contains the sequences of requests and the theorems about [users in several tabs](#users-in-several-tabs), [old tabs after sign-out](#old-tabs-after-sign-out) and [old confirmation pages](#old-confirmation-pages).

## Scope

The model adds a sequence of requests and the knowledge of an attacker to the outside of the rules. It calls the functions in `spec/` and does not copy any rule.

The following table shows the result for each property under the current rules. "Planned" means that we expect the result and have not proved it. "Partly" means that only a part of the property is expected to hold.

| Property | Expected result | Proof |
| --- | --- | --- |
| [Theft of a code](#theft-of-a-code) | Partly | Planned |
| [Codes and tokens of another client](#codes-and-tokens-of-another-client) | Partly | Planned |
| [Consent](#consent) | Holds | Planned |
| [Code of the attacker in the browser of the user](#code-of-the-attacker-in-the-browser-of-the-user) | Partly | Planned |
| [Users in several tabs](#users-in-several-tabs) | Holds | Proved |
| [Old tabs after sign-out](#old-tabs-after-sign-out) | Partly | Proved for this part |
| [Old confirmation pages](#old-confirmation-pages) | Holds | Proved |

[Properties that do not hold](#properties-that-do-not-hold) describes the counterexamples and the decisions.

## Participants

- Authorization server: the rules in `spec/` and a host that fulfills the [duties of the host](#conditions-on-the-host)
- Honest client: a registered client that follows the standards. It creates a new `code_verifier` for each authorization request.
- Client of the attacker: a registered client that the attacker operates
- User: a person who has an account and answers only the pages that the browser shows
- Browser of the user: one store of Cookies and any number of tabs. All tabs share the Cookies. Each tab keeps the values of the page that it shows, even after the Cookies change.
- Browser of the attacker: a store of Cookies that the attacker can read and change freely

One person, the attacker, operates the client and the browser of the attacker, so a theorem covers attacks that combine them.

## Abilities of the attacker

Section 3 of [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html#section-3) defines the attackers A1 to A5. The model includes the web attacker (A1), the attacker who reads the authorization response (A3), the attacker who reads the authorization request (A4) and the attacker who acquires an access token (A5).

### Included

- Acquisition of authorization codes: the attacker can learn any issued code at any time.
- Acquisition of access tokens: the attacker can learn any issued token at any time. A token is a bearer token, so the model does not claim that a stolen token is useless.
- Reading of authorization requests: the attacker can learn `code_challenge`, `nonce` and `state`. Knowledge of an `S256` challenge does not give knowledge of `code_verifier`.
- Sign-in with the account of the attacker: the attacker has an account and its password.
- Links and forms that the user opens: the attacker can make the browser of the user send any request whose values the attacker knows. The model attaches the Cookies to every such request. This is stronger than a real attacker, because `SameSite=Lax` removes the Cookies from a cross-site POST.
- Repetition and reordering of requests: the attacker and the tabs can send any earlier request again, at any time.
- Requests without Cookies: such a request reaches the rules with `session_unproven`.
- Use of the `client_id` of a public client: the attacker can send a request with any `client_id`. The result of client authentication is `authenticated` only if the attacker knows the credentials.
- Malicious redirect URI: the attacker chooses the redirect URIs of the client of the attacker. For an honest client, the attacker can send any URI, and `check_request` refuses a URI that does not match the registration. An attacker on the device of the user can also receive the response to a public native client.

### Not included

- Guessing of secret values. [Secret values](#secret-values) states this as a condition.
- Attacks on the network (A2). The model assumes TLS.
- Writing of Cookies into the browser of the user. The model assumes the `__Host-` prefix of Cookie names, which prevents another subdomain from writing the Cookie. [Planted Cookies](#planted-cookies) describes what happens without this assumption.
- Reading of the Cookies and passwords of the user, the credentials of an honest client, or the `code_verifier` of a transaction of the user. This includes malware and cross-site scripting. The attacker does know the `code_verifier` of a transaction that the attacker started in a public client on a device of the attacker.
- Clickjacking. Section 4.16 of RFC 9700 requires the authorization server to prevent it. The host prevents it with response headers, and the rules do not see pages.
- Access to the storage or the signing key of the authorization server
- Attacks with several authorization servers (mix-up). The model has one authorization server. Section 4.4 of RFC 9700 requires the defense from clients that use more than one.
- Denial of service and the number of attempts with a wrong password

## Secret values

The rules represent codes, sessions and other values by numbers. They receive only the results of comparisons, such as `verifier_matches` and `session_proven`. The model therefore records which secrets the attacker knows, and derives the results of comparisons from this record.

The secrets are:

- authorization codes and access tokens
- the secret in the Cookie of a session
- the numbers of sign-ins, browsers and logout requests
- `code_verifier`
- passwords and client credentials

The attacker learns a secret only in one of the following ways:

- The attacker creates it.
- The authorization server returns it to the browser or the client of the attacker.
- The model leaks it. Only codes, access tokens and the contents of authorization requests leak.

The attacker can send a request only if the attacker knows every secret in it. This is the condition that secrets cannot be guessed, and every theorem that depends on it states it as a premise. Section 10.10 of [RFC 6749](https://www.rfc-editor.org/rfc/rfc6749.html#section-10.10) requires that the probability of guessing a token is at most 2^(-128). The model replaces this small probability with zero.

The model represents a challenge by the verifier that it was made from. Two different verifiers never have the same challenge. The model assumes `S256`, because a `plain` challenge is the verifier itself. The rules do not record the method, so the host must refuse `plain`.

## Concurrency

The rules process requests one at a time, in any order. A sequence of requests is a function from a natural number to a request, as in [`proofs/history.lyr`](../proofs/history.lyr). A theorem about all sequences therefore covers every order of requests from every tab and from the attacker.

- Several tabs: a request from an old page is a request with old form values and the current Cookies. The model puts no restriction on how old the values are.
- Delayed responses: a browser can send a request before it receives the Cookie of an earlier response. The model covers this because a request can carry an old Cookie or none.
- Races inside one transaction: this model does not cover them. [Plugin verification](plugin-verification.md) describes a separate model of the operations on the storage.

The time and the lifetimes may differ at each request in the theorems that do not need a clock. These theorems hold for more sequences than real ones, including those in which the clock goes back.

## Conditions on the host

The theorems depend on the following conditions. [Limitations](limitations.md#values-supplied-by-the-host) lists each of them together with the other duties of the host.

- The host uses a new number that the attacker cannot guess for each code, token, session, sign-in, browser and logout request.
- The host takes the session and the browser from Cookies, and never from a form.
- The host issues a new Cookie secret at every sign-in.
- The host uses the `__Host-` prefix in the names of its Cookies.
- The host refuses an authorization request with the `code_challenge_method` `plain`.
- The host runs the rules and the storage of their result in one transaction.
- The host issues a code with `issue_noted` only after `login_rule` allows it. It uses the same code number, the same client, and the `code_challenge` and `nonce` of the same authorization request.
- The host uses `respond` or `exchange_for_user` for an exchange, and `judge_bearer` for an access token.
- The host does not use the command `sign_out` of `login_rule` for requests from a browser, because it ends a session without a confirmation.

## Properties

Each property states the basis in the standards, the existing theorems and the part to prove.

### Theft of a code

An attacker who acquires a code of the user cannot use it if its `code_challenge` belongs to a transaction that the user started at an honest client.

- Basis: section 4.6 of [RFC 7636](https://www.rfc-editor.org/rfc/rfc7636.html#section-4.6) and sections 2.1.1 and 4.5 of RFC 9700
- Existing: `owner_wrong_verifier_changes_nothing` and `owner_missing_verifier_changes_nothing` cover one request.
- To prove, for every sequence and under this premise:
  - No request of the attacker exchanges the code.
  - The honest client does not exchange the code in a transaction of the attacker, because it sends the `code_verifier` of that transaction.
- Exception: a confidential client of OAuth 2.0 can omit `code_challenge` if it sends `nonce`. Client authentication then prevents a direct exchange by the attacker. Only the check of `nonce` in the client detects a code that the attacker gives to the client.
- Does not hold without the premise. The attacker can choose the `code_challenge`, as in [Requests in the name of a public client](#requests-in-the-name-of-a-public-client), or copy it from a transaction of the attacker, as in [Challenge of the attacker in the request of the user](#challenge-of-the-attacker-in-the-request-of-the-user).

### Codes and tokens of another client

A code that was issued to the client of the attacker cannot be used at another client.

- Basis: section 4.1.3 of RFC 6749, section 4.4.1.13 of [RFC 6819](https://www.rfc-editor.org/rfc/rfc6819.html#section-4.4.1.13) and section 3.1.3.7 of [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html#IDTokenValidation)
- Existing: `stranger_changes_nothing` covers one exchange request with the code of another client.
- To prove: in every sequence, each ID Token names the client that received the code in `aud`.
- Left to the client: the client must check `aud`. `judge_bearer` returns the user and not the client, so a client must not treat an access token as proof of a sign-in. Section 10.16 of RFC 6749 describes this misuse for the implicit flow.

### Consent

The rules allow a code of a user only for a client to which this user has given consent in the same session.

- Basis: section 10.12 of RFC 6749 and section 3.1.2.4 of OpenID Connect Core 1.0
- Existing: theorems such as `request_without_consent_allows_no_code` state the cases in which one command allows no code.
- To prove: in every sequence, a session records consent to a client only after an answer `consent_allowed` with the proven Cookie of this session, and every binding has such an answer. The attacker cannot send this answer for the session of another user.

### Code of the attacker in the browser of the user

The attacker signs in with the account of the attacker and sends the result to the browser of the user. This attack is also known as login CSRF. The property covers an attacker who has not read the authorization request of the user.

- Basis: section 10.12 of RFC 6749, section 4.4.1.8 of RFC 6819 and sections 4.5 and 4.7 of RFC 9700
- The authorization server prevents: a sign-in or consent answer for a sign-in of another browser. The rules return `stale_login`. It also refuses the exchange if the honest client sends the `code_verifier` of the transaction of the user, because the code of the attacker has another challenge.
- Left to the client: the client must bind the response to the browser with PKCE, `nonce` or `state`. A client that accepts any code at its redirect URI signs the user in with the account of the attacker.
- Does not hold for an attacker who has read the request. See [Challenge of the user in the request of the attacker](#challenge-of-the-user-in-the-request-of-the-attacker).
- To prove: the two parts that the authorization server prevents, for every sequence. The second part has the premise that the attacker has not read the request. A small model of an honest client with `code_verifier` shows the remaining step.

### Users in several tabs

Whatever the order of sign-ins, consent answers, sign-outs and changes of users in the tabs, an operation of one user is never connected to a session or a code of another user.

- Basis: this is a requirement of this project. Section 2 of OpenID Connect Core 1.0 defines `sub` as the identifier of the user that the ID Token is about.
- Existing: `consent_by_other_user_allows_no_code`, `other_user_session_is_closed` and `id_token_names_bound_user` cover one step.
- Proved, for every sequence:
  - `session_user_never_changes`: If a session is ongoing both before and after a sequence, its user is the same.
  - `code_binding_never_changes`: The binding of a code never changes.
  - `login_browser_and_client_never_change`: The browser and the client of a sign-in in progress never change.
  - `bound_user_is_session_user`: Take any sequence that starts from an empty state. If the session in the binding of a code is ongoing after the sequence, the user of the session is the user in the binding.
- The two theorems about the user of a session state nothing about the user of a finished session.
- [Properties](properties.md#users-of-sessions-and-codes) lists the theorems.

### Old tabs after sign-out

After a sign-out, a request from an old tab does not resume the session and does not make its codes usable.

- Basis: section 2 of [OpenID Connect RP-Initiated Logout 1.0](https://openid.net/specs/openid-connect-rpinitiated-1_0.html#RPLogout) requires the OP to log out the user who confirms the sign-out.
- Existing: `finished_session_stays_finished` and `finished_session_stays_finished_after_logout` cover one command of each rule.
- Proved: in every sequence that mixes both rules, a finished session stays finished, and the rules refuse the exchange of its codes and the use of its tokens. [Properties](properties.md#requests-after-the-end-of-a-session) lists the theorems. They use the binding of the code after the sequence. [Users in several tabs](#users-in-several-tabs) includes the proof that a binding never changes.
- Does not hold in a wider sense: an old tab can start a new session. The tab can start a new session if the sign-out did not end the session that the sign-in of the tab opened, for example because the session had expired. See [Repeated password after sign-out](#repeated-password-after-sign-out).

### Old confirmation pages

An answer on an old confirmation page does not end a session that the page did not show. An answer never ends a session that the provider has not shown to the browser of the answer.

- Basis: sections 2 and 6 of OpenID Connect RP-Initiated Logout 1.0, which require a confirmation from the user
- Existing: `only_the_shown_session_is_closed` covers the page. An answer carries the session of its page as `shown`, and it ends no other session.
- Proved: `answer_ends_only_a_session_shown_to_its_browser` covers the browser, for every sequence of logout commands. The theorem needs no assumption about the page, so it also covers forged answers. Its proof shows that a record of a logout request always names a session that the provider showed to the browser of this record.
- The state of sign-in may change in any way between two logout commands. This covers every command of `login_rule`, because these commands do not change the records of logout requests.

## Properties that do not hold

Each item describes the steps, the evidence and the decision. This design does not change the rules, except for the decision that is marked "implemented". The evidence is one of the following:

- Checked: an example passes the Lyren checker.
- Read: we read the rules or the existing theorems, and no check covers the case.

We have not confirmed any of these cases in a real browser. Each item also states whether we change the rule or accept the case. A change that is "decided, not implemented" goes into a separate pull request.

### Repeated password after sign-out

1. The user signs in, and a tab stays on the consent page.
2. The user signs out in another tab.
3. Before the sign-in in progress expires, the old tab sends the same password again.

The previous rules opened a new session with a new number at step 3. The current rules return `stale_login`, change no session and allow no code.

The rules refuse a consent answer in the same way. If the old tab allows consent after the sign-out, the rules return `stale_login` and keep the sign-in in progress as it is. The rules also refuse a repeated password after this answer.

The rules do not refuse the repetition if the sign-out of step 2 did not end the session that this sign-in opened. For example, a sign-out does not end a session that has already expired, as [Sign-out after the expiry of a session](#sign-out-after-the-expiry-of-a-session) describes. If the session expires before step 2, the repeated password of step 3 still opens a new session, and a code still needs consent.

- Evidence: checked for the refusal, and read for a session that the sign-out did not end. The theorems `sign_in_is_refused_once_its_session_is_over` and `consent_is_refused_once_its_session_is_over` in [`proofs/login_over.lyr`](../proofs/login_over.lyr) pass the Lyren checker and prove the refusal. They cover any state in which the session that the sign-in opened has finished or is not in the state. The tests of the demo in [`demo/test/logout.test.ts`](../demo/test/logout.test.ts) cover a repeated password after a sign-out in another tab. They also cover a repeated password after the old consent page allows or denies consent. The statement about a session that the sign-out did not end comes from reading the rules.
- Effect: if the sign-out did not end the session, on a shared device the next person may be able to sign in again with the function of the browser that sends a form again.
- Decision (implemented): we changed the rule. If the session that this sign-in opened has finished or is not in the state, the rules return `stale_login` for a repeated password and for a consent answer. If the session has only expired, the rules keep the previous behavior. The rules also refuse a repetition after a sign-in in another tab has ended the session, so the user has to start again from the client.

### Requests in the name of a public client

1. The user has given consent to a public native client, and the session continues.
2. The attacker makes the user open an authorization request with the `client_id` of this client and a `code_challenge` of the attacker.
3. The rules allow a code without showing a page.
4. An attacker who can receive the response on the device exchanges the code with the matching `code_verifier`.

- Basis: section 8.6 of [RFC 8252](https://www.rfc-editor.org/rfc/rfc8252.html#section-8.6) and section 10.2 of RFC 6749 state that the authorization server SHOULD NOT process such requests automatically if it cannot be sure of the identity of the client.
- Evidence: read. `request_login` does not receive the kind of the client.
- Decision (decided, not implemented): change the rule. For a public client whose identity cannot be assured, the rules show the consent page at every request, even if the session has recorded consent. With `prompt=none`, they return the error that consent is required. The pull request of this change decides the conditions for an assured identity from the text of the two standards.
- The client of the demo is confidential, so this case does not occur in the demo.

### Challenge of the attacker in the request of the user

1. The attacker starts a transaction at an honest client in the browser of the attacker, and reads the `code_challenge`, `nonce` and `state` of the authorization request.
2. The attacker makes the user open an authorization request of the same client with the same `code_challenge` and `nonce`.
3. The rules allow a code of the user if the user has given consent or gives it now.
4. The attacker acquires this code and gives it to the honest client in the transaction of step 1.
5. The client sends its own credentials and the `code_verifier` of step 1. Both are correct, so the rules accept the exchange. The client signs the attacker in with the account of the user.

This attack also works against a confidential client. In a public client on a device of the attacker, the attacker knows the `code_verifier` and can exchange the code directly.

- Basis: section 4.5.4 of [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.5.4) describes this limit of PKCE and `nonce`: "An attacker can circumvent the countermeasures described above if they can modify the `nonce` or `code_challenge` values that are used in the victim's authorization request."
- Evidence: read.
- Decision: accept. Each request is valid by itself, so the rules cannot detect the copy. The same section requires measures that prevent attackers from reading the authorization response. In this model, the exact comparison of redirect URIs is such a measure.

### Challenge of the user in the request of the attacker

1. The user starts a transaction at an honest client, and the attacker reads the authorization request.
2. The attacker sends a request with the same `code_challenge`, `nonce` and `state` from the browser of the attacker and signs in with the account of the attacker.
3. The attacker sends the resulting code and the `state` to the browser of the user.
4. The `state`, the `code_verifier` and the `nonce` all match the transaction of the user. The client signs the user in with the account of the attacker.

- Basis: section 4.7.1 of [RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html#section-4.7.1) describes a related attack, in which the attacker learns the `nonce` of the user from an ID Token and uses it in a new request. We apply the same steps to `code_challenge`.
- Evidence: read.
- Decision: accept. The rules cannot tell which browser the client created the challenge for. The protection is to keep the authorization request secret from the attacker.

### Sign-out after the expiry of a session

1. The idle time of a session passes, while an access token of the session is still valid.
2. The user signs out.

The rules reply `logout_complete` and end no session, because an expired session has no signed-in user. `judge_bearer` continues to accept the token until the token expires.

- Evidence: read. The result follows from `request_without_user_completes`, `idle_session_is_nobody` and `backed_bearer_is_accepted`. An example of the whole path exceeded the capacity of the checker.
- Decision: accept. A browser normally sends no Cookie after the session has expired, so a change of the rule would have little effect.
- Recommendation to the host: make the lifetime of an access token shorter than the idle time of a session. A token can still outlive its session if the host issues it shortly before the longest deadline of the session.

### Two sign-ins at the same time

1. Two tabs without a session send a password before either of them receives the Cookie of the other.
2. The rules open two sessions, and the browser keeps only the Cookie of the later response.
3. A sign-out ends only the session of this Cookie.

The other session continues after this sign-out. If the tab that opened the other session sends the same password again before the sign-in in progress expires, the browser receives the Cookie of the other session. If the tab first allows consent on the old page, the repeated password ends the other session and opens a new session.

- Evidence: checked for step 2. In the example, the second sign-in opens another session and ends none. [Limitations](limitations.md#outside-the-model) already describes this behavior. The tests of the demo in [`demo/test/logout.test.ts`](../demo/test/logout.test.ts) cover step 3 and a repeated password after step 3. These tests are neither theorems nor examples about the rules.
- Decision: accept. The rules cannot connect the two sessions without the Cookie. The other session ends at its own deadlines. The browser receives the Cookie of the other session again only if the tab that opened the other session sends the same password again.

### Planted Cookies

If an attacker can write Cookies into the browser of the user, the user can continue in a session of the attacker. The codes that the user then allows belong to the account of the attacker.

- Evidence: read. The rules receive only the result of the check of the Cookie secret, and the secret of the attacker is correct.
- Decision: accept, with the `__Host-` prefix as a condition on the host. After the other proofs, we add this ability to the model and prove that the attacker still does not obtain a session of the user.

## Previous projects

We read two earlier projects to decide the contents of this model.

- `saniwa-lean`: it has no rules of OAuth and no types for the knowledge of an attacker, browsers or tabs. Its proofs about all reachable states cover small test models.
- [`saniwa-archived`](https://github.com/saniwa-auth/saniwa-archived): it has a browser with two tabs, Cookies and two kinds of attackers. It checks the properties by model checking and random runs with a small number of values. We found no proof about all sequences.

`saniwa-archived` checked the following properties within finite ranges:

- The Cookies that the attacker knows never belong to a session of the user.
- The attacker never receives a code of the user in a response.
- A stolen code is useless unless the attacker chose the challenge.
- An honest client does not accept an injected code, except when both codes have the same challenge or neither has one.
- No tab stops at an error page.

This model differs in two points. One attacker has all abilities, because the earlier project did not check attacks that combine its two attackers. The theorems cover every sequence and every number of tabs.

## Structure of the proofs

### Two kinds of results

- Theorems about all sequences: they hold for any number of requests, tabs, users and clients. Only these results support the statement that the rules prevent an attack.
- Examples: they compute the result for specific values. We use them for counterexamples and to show that the premises of a theorem can be met.

Each theorem has at least one example that meets all its premises. The example shows that the premises do not contradict each other and that the theorem covers at least one case.

### Modules

One module cannot evaluate the rules of sign-in, sign-out and exchange together, because the Lyren checker has a limited capacity. We therefore divide the model in two:

- Sessions: the state `logout_state`, which contains the state of sign-in, with `login_rule` and `logout_rule`
- Codes: the state `identity_state`, with `rule` and `respond`

A theorem about one part lets the state of the other part be any state at each request. The bindings of codes connect the two parts.

The modules go into `proofs/`:

- `sequences.lyr`: the induction over a sequence, for any state and any kind of request
- `browser_requests.lyr`: a request to either rule of the sessions, and one step
- `browser_*.lyr`: one invariant per property. The step of each rule has its own module.
- `login_effects.lyr` and `login_*_effects.lyr`: what one command of the rules of sign-in writes
- `login_invariants.lyr` and `browser_invariant_*.lyr`: lemmas that apply several properties together to a sequence
- `attacker_knowledge.lyr`: the secrets, the knowledge and the requests that the attacker can send
- `attacker_*.lyr`: the theorems about codes
- `*_examples.lyr`: the examples

### Capacity of the checker

The first versions of the proof about [old tabs after sign-out](#old-tabs-after-sign-out) exceeded the capacity of the checker. The following forms passed, and the later proofs use them:

- The step of each rule is proved in its own module, with the existing theorems about one command.
- The case split over the two rules takes the steps as variables.
- The invariant is a type with a constructor, so that the checker does not compare two states by evaluating the rules.
- The proof about a sequence takes the step and the last state as variables. Only the last line names the real step.
- Each conclusion about codes, ID Tokens and access tokens has its own module.
- A value of a data type specifies the property, instead of a variable for a predicate.
- The case split for each property takes the next state as a variable.

### Checks

- `scripts/check.sh` checks every module in `proofs/`.
- For each property, a mutation in `mutations/spec/` breaks the rule that the property depends on. The script must report the failure of the expected lemma.
- The generator does not read the model.
- `standards/uncited.txt` lists the theorems until the standards cite them.

## Order of the pull requests

1. This design
2. Sequences of requests and [old tabs after sign-out](#old-tabs-after-sign-out)
3. [Old confirmation pages](#old-confirmation-pages)
4. [Users in several tabs](#users-in-several-tabs)
5. [Consent](#consent)
6. Knowledge of the attacker and [theft of a code](#theft-of-a-code)
7. [Codes and tokens of another client](#codes-and-tokens-of-another-client)
8. [Code of the attacker in the browser of the user](#code-of-the-attacker-in-the-browser-of-the-user)
9. [Planted Cookies](#planted-cookies)

The steps 2 to 4 need no knowledge of the attacker, because their theorems allow any request. A change of a rule from [Properties that do not hold](#properties-that-do-not-hold) goes into a separate pull request.
