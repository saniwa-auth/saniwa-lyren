# Limitations

English | [日本語](ja/limitations.md)

This document lists what the model does not cover and what the checks do not guarantee. It also lists the assumptions of the checks and the constraints of the tools.

## Outside the model

- The model in `spec/` does not describe concurrent execution. [Plugin verification](plugin-verification.md) covers concurrent requests with a separate model.
- To decide whether `code_challenge` is required, the rules check only whether the authorization request contained `nonce`. They do not check the precautions that RFC 9700 section 4.5.3.2 requires, such as the client's verification of the `nonce` in the ID token.
- The rules know the kind of the original client only. If a confidential client sends no credentials and presents an unknown code or a code of another client, the rules return `invalid_grant`. RFC 6749 section 5.2 describes `invalid_client` for a request without client authentication. The request changes nothing.
- The model does not handle an authorization request without `redirect_uri`. [`check_request`](rules.md#authorization-request) returns `redirect_refused` for such a request from a registered client.
- The host parses and compares URIs for the judgement of client registrations and authorization requests. The proofs do not cover this parsing and comparison.
- `check_issue` does not receive the PKCE policy of the registration. A confidential OAuth 2.0 client that is registered with `pkce_required` can send no `code_challenge`. In that case, `check_issue` allows the code if the request has a `nonce`. The host must reject such a request, as described in [Responsibilities of the host](rules.md#responsibilities-of-the-host).
- The rules for [ID Tokens](rules.md#id-tokens) do not decide `iss`. The host must set it to its own issuer identifier. No theorem covers this claim, or the conversion of the user, the time and the session to the values of `sub`, `auth_time` and `sid`. The rules for [Discovery](rules.md#discovery) do not return `issuer` either, so no theorem shows that the published `issuer` equals this claim.
- The function `rule` alone does not check the sign-in of a code. It accepts the exchange of a code without a binding, a code whose binding names another client, and a code whose session has ended or belongs to another user. The host must respond to an exchange only with the result of [`respond`](rules.md#id-tokens) or [`exchange_for_user`](rules.md#users-of-codes-and-tokens), which refuse these exchanges.
- The rules for ID Tokens do not record whether the authorization request used `max_age` or requested `auth_time`. They always return the time of the authentication.
- The rules for ID Tokens do not cover the signature, the algorithm and the keys. The host must sign each ID Token.
- The model does not handle refresh tokens.
- The rules take the expiry time of a code from the host and do not limit the lifetime.
- The rules do not record the values of `redirect_uri`, `code_challenge` and `code_challenge_method`. `rule` does not record the `nonce` either. The rules for ID Tokens record a number that represents the `nonce`. They also do not record whether the authorization request was an OpenID Connect request. The host must store these values and this fact with the code.
- `judge_access` alone does not compare the user of a token with the user of its session. The host must use `judge_bearer`.
- No rule connects an exchange with the recording of the terms of its token. If the host does not record the terms, `judge_access` refuses the token.
- `login_rule` does not limit the number of attempts with a wrong password. The separate [rules for the limit on sign-in attempts](rules.md#limit-on-sign-in-attempts) limit them. No rule connects `login_rule` with `attempt_rule`, so the host must call `attempt_rule` before it checks a password.
- The limit on sign-in attempts uses windows of a fixed length. Around the boundary of two consecutive windows, the rules can admit nearly twice the limit within a time shorter than one window.
- The limit on sign-in attempts has no count for a user alone. It therefore does not limit the total number of attempts for one user from many sources.
- The rules count only sign-in attempts of a source and of a pair. Limits that products in the environment of the host count, such as a limit on the total number of requests, are outside the rules.
- The rules do not verify the signature of `id_token_hint`, parse or compare URLs, or read client registrations. `choose_departure` takes the results from the host.
- The rules do not compare `sid` or `sub` of `id_token_hint` with the current session or user. `choose_departure` checks only that the hint has `sub`.
- `choose_departure` accepts an expired hint and does not check that the hint belongs to a recent session.
- The rules do not notify other relying parties of a sign-out. They cover neither front-channel logout nor back-channel logout.
- The rules do not handle the `state` parameter of a logout request. The host must return `state` to the client.
- No requirement of RP-Initiated Logout 1.0 is declared for the sign-out rules yet.
- The rules do not handle the deletion of session rows.
- Only `request_login` checks `max_age` and `prompt`. `answer_consent` does not check them again.
- A user may sign in again while the session of the Cookie is ongoing and within its deadlines. The rules then start a new session with the same number, and the consent disappears. The rules do not refuse the codes and tokens issued before because of this sign-in. After a deadline, the sign-in ends the previous session, so the rules refuse its codes and tokens.
- A sign-in does not end a session that another sign-in flow opened unless the Cookie of that session is verified in the browser. A consent answer ends only the session that its own sign-in flow opened earlier.
- The rules for [Discovery](rules.md#discovery) restrict the published values with types that have only the supported values. No theorem shows that the implementation of the host supports the published capabilities. No theorem shows that the list of claims matches the fields of an ID Token either.
- `metadata_of` handles only the methods `client_secret_basic` and `none`. The rules for client registrations also accept confidential clients with `client_key`, but `metadata_of` has no input for a method that uses a key, such as `private_key_jwt`. For a server that accepts only such a method, the function returns `metadata_rejected`. For a server that also accepts `client_secret_basic` or `none`, the document omits the method that uses a key. A server that authenticates clients with a key must not use `metadata_of`.
- The rules for [UserInfo](rules.md#userinfo) return no claim other than `sub`. They do not support a signed or encrypted UserInfo response. The rules do not record the scope of an access token, so they do not refuse a token without the scope `openid`. The host must check the scope before it uses `answer_userinfo`.

## Values supplied by the host

[Rules](rules.md#host) describes the host and the values that the host supplies. The project does not verify how the host determines the following values:

- the client that receives a code and the client that sends an exchange request
- the expiry time of a code
- the clock in the state
- the OAuth version of a code
- the client kind
- whether the authorization request contained `code_challenge`
- whether the authorization request contained `nonce`
- the result of client authentication
- whether the request contained `redirect_uri`
- the result of the `redirect_uri` comparison
- whether the request contained `code_verifier`
- the result of the `code_verifier` check
- the numbers of codes and tokens
- the session of an access token
- the status of each session, if the host does not use `judge_bearer`. With `judge_bearer`, the status follows from the state of sign-in
- the longest lifetime of an access token
- the value of each `nonce`
- the expiry time and the longest lifetime of an ID Token
- the result of the password check
- the session number in the Cookie and the result of the Cookie secret check, `session_proof`
- the numbers of sessions, sign-ins, browsers and logout requests
- the lifetimes of a session, of a sign-in in progress and of a sign-out confirmation
- the values of `prompt` and `max_age`
- the expected user
- the answer of the user on the consent page
- the results of the checks of `id_token_hint`, including its audience
- the client in `client_id`, the client `registered` and the result of the URI comparison
- the answer of the user on the sign-out confirmation page
- the number of the session that the answered sign-out confirmation page showed, `shown`
- the numbers of the source and of the pair of a sign-in attempt
- the window and the limits of sign-in attempts
- the end and the round of a returned attempt
- whether the server accepts `client_secret_basic` and whether it accepts the authentication method `none` of public clients, which are the two inputs of [`metadata_of`](rules.md#discovery). The host must pass values that match the methods that it actually accepts, and the rules do not check this match

The project also does not verify how the host determines the following values for a [client registration](rules.md#client-registration) and an [authorization request](rules.md#authorization-request):

- the application type, the PKCE policy and the authentication method of a client
- whether a client has a redirect URI to register
- whether a URI is absolute, the kinds of its scheme and host, and whether it contains a fragment or a wildcard
- whether `client_id` is missing, repeated, unknown or registered
- whether `redirect_uri` is missing, repeated or sent once
- the result of the comparison of `redirect_uri` with the registered URIs

The project also does not verify the string comparisons of the host.

The rules for sign-in and sign-out also assume that the host does the following:

- issues a new Cookie secret at every sign-in
- chooses numbers that cannot be guessed for sessions, sign-ins, browsers, codes and logout requests
- passes as `registered` the client whose registration it used to compare the URI of a logout request
- uses `logout_rule` to ask the user to confirm a sign-out
- includes in the confirmation page the session number that `confirmation_page` holds and passes it with the answer as `shown`, because the rules cannot check which session the answered page showed
- stores the state, and reads and changes it in one transaction. The theorems about the operations for [UserInfo](properties.md#userinfo) also assume this, because each operation applies to a state the result that it computed from that state
- passes as the expected user the user of a verified `id_token_hint`
- calls `read_prompt` and rejects `prompt_conflict`
- uses `respond` for an exchange request of OpenID Connect, and `exchange_for_user` for any other exchange request
- calls `sign_out` only after the user has confirmed the sign-out, because `sign_out` does not check the confirmation
- passes to `sign_out` only a session number that the user may end, because `sign_out` does not check the Cookie secret

The [threat model](threat-model.md) also assumes that the host does the following:

- chooses numbers that cannot be guessed for access tokens, and never uses a number twice
- takes the session number and the browser number from Cookies, and never from a form
- uses the `__Host-` prefix in the names of its Cookies, so that another subdomain cannot write them
- refuses `plain` as `code_challenge_method`, because the rules do not record the method
- issues a code with the `code_challenge` and the `nonce` of the authorization request for which `login_rule` allowed the code
- uses `judge_bearer` to accept an access token

We recommend that the lifetime of an access token is shorter than the idle time of a session. A sign-out after the expiry of a session does not end the session, and its tokens stay valid until their own expiry time.

The host must run `issue_code` only when `login_rule` allows a code. The host must use the same code number and the client recorded in the binding of the code. No rule connects `login_rule` with `issue_code`. `exchange_for_user` and `judge_bearer` refuse the exchange and the tokens of a code without a binding.

The rules for the limit on sign-in attempts assume that the host does the following:

- identifies the source and the user of a request, checks the password and chooses the form of the response
- deletes no record before its window ends. A deletion sets the count back to 0, so the properties of the limits no longer hold
- reserves an attempt before it checks the password, and makes the decision and stores the records in one transaction
- returns only an attempt whose password it did not check
- returns each reservation once. The rules do not separate the reservations of one window, so two returns of one reservation lower the count by 2
- passes the same limits at every operation and a window of at least 1, which the theorems about the number of admissions assume

## What the checks do not guarantee

[Verification](verification.md), [code generation](code-generation.md) and [TypeScript code generation](code-generation-typescript.md) describe the checks.

- The checks compare the functions generated from the rules, such as `rule`, `judge_access`, `grant_access`, `login_rule`, `logout_rule` and `attempt_rule`, with `spec/` only on representative inputs. The checks do not guarantee agreement on all inputs.
- The demo uses `respond` to determine the claims of its ID Tokens. Hand-written code builds the input of `respond`, converts the claims into JSON, sets `iss` and signs the ID Token. No check compares this code with `spec/`.
- The demo uses `attempt_rule` to limit its sign-in attempts. Hand-written code determines the source and the pair of an attempt, reads and writes the rows, and sets the limits and the window. No check compares this code with `spec/`.
- When the table of the counts is full, the demo does not meet one of the conditions listed above for the host. This condition is that the host deletes no record before its window ends. The demo stores the counts of sign-in attempts in the `throttle` table, which holds at most 10,000 rows. When the table is full and the demo writes a new row, `makeRoom` in `demo/worker/plugins/store.ts` deletes half of the rows of the site that holds the most rows at that time. `makeRoom` deletes the rows that expire first, including rows whose window has not ended. A site is one IPv4 address or one IPv6 /48, and a source is one IPv4 address or one IPv6 /64. One attempt writes at most two new rows, one for the source and one for the pair of the source and the username. If the table holds few other rows, attempts from about 5,000 /64 prefixes in one /48 therefore fill the table. The count of a pair that the demo was refusing then returns to 0, and the demo admits 5 more attempts of that pair in the same window. One deletion removes rows of only one site, so it does not change the counts of other sites. The demo keeps this behavior because of the alternative. If a full table refused new rows, one site could fill the table and stop other users from signing in.
- The only evidence for the generated code that matches identifiers and rounds, compares times and counts, adds a duration to a time, subtracts 1 from a count and updates tables is the comparison on combinations of small numbers.
- The checks cannot confirm that `codegen/lyren/representation.lyr` declares the correct kind for each numeric field, table key and numeric parameter. A person must review every new entry and the differences in `generated/program/exchange.json`.
- The generator rejects a single wrong kind only where the rules combine that value with a value of another kind.
- A mistake can be consistent between a field and the keys of a table, for example when both the field `session` and the table `sessions` are declared as `token_id`. Neither the proofs of the reading check nor the comparison of the run results detects such a mistake.
- The programs that compare the run results read the types and signatures from `generated/program/exchange.json` and create the inputs from them. These programs are therefore not independent of the generator as to the declared kinds.
- A kind is declared once for each field name. A field of a new record that has an existing name therefore gets that kind automatically. A number with another meaning needs another name.
- The automatic representative inputs contain every pair of the chosen argument values. They do not guarantee finding an error that appears only when three or more conditions hold together. If an entry of a table has two or more times, the inputs do not guarantee an entry for which only one of them has passed.
- `scripts/check-codegen.sh` and `scripts/check-codegen-rules.sh` check only inputs that match the declared types. The proofs do not cover what the generated TypeScript does with other values.
- The demo uses `check_request` to check `client_id` and `redirect_uri` of an authorization request. The code that extracts the facts from the request and the code that compares the URIs are hand-written. No check compares this code with `spec/`.
- The demo does not use `judge_client` or `judge_uri`, so it does not judge the registration of its client with the rules. The rules refuse an `http` redirect URI of a web application. Such a judgement would therefore make the development environment at `http://localhost` unusable.

The following documents describe the limitations of their own subjects:

- [Rust code generation](code-generation-rust.md#limitations): the generated Rust and its checks
- [Blood code generation](code-generation-blood.md#limitations): the generated Blood and its checks
- [Standards](standards.md#what-the-check-does-not-confirm): the points about the declarations of the standards that a person has to review
- [Plugin verification](plugin-verification.md#limitations): the model of storage methods
- [Demo](demo.md#scope-of-verification): the parts of the demo that no check compares with `spec/`
- [Client definitions](client-definitions.md#what-the-check-does-not-guarantee): the check of client definitions

## Assumptions of the checks

- `scripts/check-codegen.sh` trusts the generator in `codegen/lyren/` to read the export and to write the output, the rules written back into Lyren and the [declarations in JSON](code-generation.md#declarations-in-json). It also trusts the Lyren compiler for the full dialect, which builds the generator.
- No proof shows that the generator is correct. The checks examine its output with proofs about the rules written back into Lyren and proofs about the run results.
- `scripts/check-codegen.sh` and `scripts/check-codegen-rules.sh` trust the programs in `codegen/` that run the generated TypeScript and compare the results. The scripts also trust Node.js.
- The programs that compare the results take the types, signatures and tables from the JSON files that the generator writes. The scripts therefore trust that the JSON files declare them correctly. The comparison of the JSON files with the generator output does not detect an error of the generator.

## Constraints of the checker and the generator

### Lyren checker

- The Lyren checker has a limited capacity. Larger rules may need a different proof structure.

### Generator

- The generator restores a read of a table that the same expression has updated only when the expression has updated the table once. It rejects every other such read.
- The generated `within_age` adds the age limit to the sign-in time before it looks at its first argument, so it can report a time overflow in a case where the rules do not compute the sum.
- The generator supports two additions to a time: the number 1 and a duration. It also supports the addition of the number 1 to a count or a round. It rejects every other addition.
- The generated `rule` does not call `decide`. `rule` contains the same case analysis, so the checks compare `decide` and `rule` with `spec/` separately.
- The Lyren export identifies a record field by its position. The generator takes the names, order and types of the fields from the record definitions in the sources in `spec/`. To find each position, the generator has the Lyren checker export a function that reads the field.
- The Lyren export contains no parameter names or comments. The generator therefore creates parameter names itself.
- The Lyren export expands function calls. The generator restores only some of these calls, so the generated code can repeat the case analysis of a called function. For example, the generator cannot restore a call whose argument is a record that the caller builds in place, and `resent_sign_in` therefore repeats the case analysis of several functions.
