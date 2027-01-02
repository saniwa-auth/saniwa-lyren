# Demo

English | [日本語](ja/demo.md)

## Overview

The demo in `demo/` consists of an OpenID Provider that runs on Cloudflare Workers and a demo client that connects to the provider. The demo is for evaluation. You cannot use it for production authentication.

The provider combines TypeScript that is generated from `spec/` with hand-written Lyren and hand-written TypeScript. The generated TypeScript judges authorization requests, sign-in, consent, sign-out, the limit on sign-in attempts, the issue and the exchange of authorization codes and the acceptance of access tokens. It also determines the capabilities that the server metadata of Discovery publishes. The hand-written code checks the syntax of requests, checks passwords and builds screens. The build compiles the hand-written Lyren in `demo/lyren/` to Wasm.

## Scope of verification

The demo uses the following functions of `generated/typescript/exchange.ts`:

- `checkRequest`: judges whether the provider may redirect to the `redirect_uri` of an authorization request
- `readPrompt`: reads the values of `prompt`
- `loginRule` and `applyLogin`: judge an authorization request, a consent answer and a sign-in with the commands `request_login`, `answer_consent` and `sign_in`, and update the state
- `standingOf`: judges whether the session that a sign-in opened has ended or does not exist, to decide whether `Login.gate` accepts the sign-in
- `logoutRule`: judges a sign-out request and an answer to the confirmation page with the commands `request_logout` and `answer_logout`. It also determines the session to end and the sign-out to store
- `attemptRule` and `applyAttempt`: judge with the commands `reserve_attempt`, `clear_failures` and `return_attempt` whether to admit an attempt to sign in, and update the counts
- `issueNoted` and `applyNoted`: judge the issue of an authorization code and update the state, which includes the `nonce` of the code
- `respond` and `applyResponse`: judge the exchange of a code, determine the claims of the ID Token and update the state. They also judge the revocation of a token when a client presents a used code again
- `presenceAt`: judges whether the Cookie proves an ongoing session, to decide whether a refused answer to the confirmation page gets a link to `/logout`
- `answerUserinfo`: determines the reply of UserInfo. It judges the access token with the judgement of `judgeBearer`
- `metadataOf`: determines the capabilities that the server metadata of Discovery publishes

`loginRule` also determines the sessions to store or end and the binding of a code. A binding records the client, the user, the session and the sign-in time of a code.

`respond` uses the judgement of `exchangeForUser`. `exchangeForUser` makes the same judgement as `rule`. It then accepts an exchange only when all of the following are true:

- The code has a binding, and the client matches the binding.
- The session of the binding is ongoing and belongs to the user of the binding.

`respond` determines the claims `sub`, `aud`, `nonce`, `iat`, `exp`, `auth_time` and `sid`. The demo passes the expiry time of the access token as the expiry time of the ID Token, and the lifetime of a token as the longest lifetime. Hand-written code sets `iss` and signs the ID Token.

`answerUserinfo` returns the user of an access token only when `judgeBearer` accepts the token. `judgeBearer` accepts an access token only when all of the following are true:

- The token is not revoked, and the current time is before the expiry time of the token.
- The token row records a code and a session, and the code has a binding.
- The client and the session of the token match the binding.
- The session is ongoing and belongs to the user of the binding.

The demo does not use `grantAccess` or `applyGrant`. Hand-written code computes the expiry time of a token and writes the token row. The demo does not use the command `sign_out` of `loginRule`. The demo does not use `applyLogout` either. Instead, `demo/worker/app/provider/domain/logout.ts` converts the result of `logoutRule` into rows. The demo does not use the generated Rust.

The following processing is also hand-written:

- the syntax checks of a request
- the parsing of forms and Cookies
- the signature verification of `id_token_hint`, the parsing of the token and the comparison of its issuer, key and algorithm. `logoutRule` judges whether to trust the token at `/logout`. Hand-written Lyren still judges the `id_token_hint` of an authorization request with `read` in `demo/lyren/hint.lyr`
- client authentication
- the password check
- the building of screens and headers
- the claim `iss`, the JSON and the signature of the ID Token
- the determination of the two inputs of `metadataOf`
- the conversion of the result of `metadataOf` into JSON values, and the addition of `issuer`, the URLs and other values to the response of Discovery

For an authorization request, the demo uses `checkRequest` of `generated/typescript/exchange.ts` to judge whether the provider may redirect to the requested `redirect_uri`. The Wasm module reports `client_id` and `redirect_uri` of the request, and hand-written TypeScript compares them with the registered values as strings. The rules do not allow the port of a web application to differ, so the demo never passes `only_port_differs`. The demo does not use `judge_client` or `judge_uri`, so the rules do not judge the registration of the demo client. The reason is that the rules refuse an `http` redirect URI of a web application. Such a judgement would make the development environment at `http://localhost` unusable.

Checks confirm that the generated TypeScript agrees with `spec/`. See [Code generation](code-generation.md) for these checks. The checks compare `loginRule`, `applyLogin`, `standingOf`, `logoutRule`, `attemptRule`, `applyAttempt`, `presenceAt`, `issueNoted`, `applyNoted`, `respond`, `applyResponse`, `judgeBearer` and `answerUserinfo` with `spec/` only on representative inputs. The checks therefore do not guarantee agreement on all inputs. For `checkRequest`, `codegen/cases.ts` lists all inputs, and `scripts/check-codegen-rules.sh` compares the function with `spec/` on these inputs. Each of the four arguments of `readPrompt` has two values, and this script compares the function on all 16 inputs. Each of the two arguments of `metadataOf` also has two values, and this script compares the function on all 4 inputs. See [Limitations](limitations.md).

A test in `codegen/exchange.test.ts`, which `pnpm test` runs, compares `rule` for an exchange with the composition of `checkClient`, `checkRedirect`, `checkVerifier` and `decide`. The test compares the reply and the kind of the event. It uses all 1728 combinations of values such as the OAuth version and whether the code is used. `scripts/check-codegen.sh` compares these four functions with `spec/` on all inputs. The test does not compare the state that `apply` returns and does not cover an unknown code.

No check compares the hand-written Lyren with the proofs about `spec/`. Paths that start with `app/` or `plugins/` are relative to `demo/worker/`. No check compares the following hand-written code, which runs before and after the generated functions, with `spec/`:

- passing the code, the time and the new token to the generated functions, and applying the writes: `app/provider/provider.ts`, `app/provider/authorization-code.ts` and `plugins/authorization-code.ts`
- building the inputs of `issueNoted` and `respond`: `app/provider/domain/issuance.ts`, `app/provider/domain/redemption.ts`, `app/provider/domain/code.ts`, `app/provider/domain/token.ts`, `app/provider/domain/session.ts` and `app/provider/domain/login-rule.ts`
- comparing `redirect_uri` and `code_verifier`: `app/provider/domain/redemption.ts`
- converting the claims that `respond` returns into the claims of the ID Token: `app/provider/domain/id-token.ts`, `app/provider/authorization-code.ts`, `demo/lyren/main.lyr` and `demo/lyren/rows.lyr`
- restoring a code or a token from a row and converting it to a row: `app/provider/domain/code.ts`, `app/provider/domain/token.ts`, `app/provider/code-storage.ts` and `plugins/authorization-code.ts`
- extracting `client_id` and `redirect_uri` of an authorization request as facts: `demo/lyren/main.lyr`
- comparing these facts with the registered values and converting them into the input of `checkRequest`: `app/provider/authorization-request.ts` and `app/provider/domain/authorization-request.ts`
- passing the result of `checkRequest` to `decide` and branching on the result: `app/provider/provider.ts` and `demo/lyren/authorize.lyr`
- the application type, the OAuth version, the client kind and the lifetimes of a code and a token that are registered for the demo client: `app/provider/domain/registration.ts`
- the identifier and the `redirect_uri` of the demo client, which are recorded in two places: `demo/lyren/registry.lyr` and `app/provider/domain/registration.ts`
- judging the client authentication: `demo/lyren/main.lyr`
- extracting the facts for `readPrompt` and `loginRule` from a request: `demo/lyren/authorize.lyr` and `demo/lyren/signin.lyr`
- comparing the password and determining the user who signs in: `demo/lyren/signin.lyr`
- checking before the password hash whether the sign-in screen is still open: `app/provider/domain/login.ts`, `app/provider/domain/sign-in.ts`, `app/provider/domain/login-rule.ts` and `app/provider/login-flow.ts`
- determining the strings that identify a source and a pair of a source and a username: `demo/lyren/signin.lyr`
- the limits and the window of the sign-in attempts, and the conversion between the rows and the input and the result of `attemptRule`: `app/provider/domain/attempts.ts`
- reading the rows of the counts, and building the response with status 429: `app/provider/login-flow.ts`, `app/provider/provider.ts` and `demo/lyren/signin.lyr`
- the lifetimes of a session and of a sign-in in progress: `app/provider/domain/session.ts`
- reading the rows, choosing the numbers and building the inputs of `loginRule`: `app/provider/login-flow.ts`, `app/provider/domain/authorize.ts`, `app/provider/domain/consent.ts`, `app/provider/domain/sign-in.ts` and `app/provider/domain/login-rule.ts`
- restoring a session or a sign-in in progress from a row and checking the Cookie secret: `app/provider/domain/session.ts` and `app/provider/domain/login.ts`
- converting the result of `loginRule` into rows and Cookie values: `app/provider/domain/login-rule.ts`, `app/provider/domain/authorize.ts`, `app/provider/domain/consent.ts`, `app/provider/domain/sign-in.ts`, `app/provider/domain/session.ts`, `app/provider/domain/session-cookie.ts` and `app/provider/domain/login.ts`
- building the response from the reply of `loginRule`: `demo/lyren/authorize.lyr` and `demo/lyren/signin.lyr`
- passing the rows and the time of a userinfo request to the function that calls `answerUserinfo`: `app/provider/provider.ts` and `app/provider/access-token.ts`
- converting the rows of an access token, a session and a code into the state of the rules: `app/provider/domain/access.ts`, `app/provider/domain/token.ts`, `app/provider/domain/session.ts`, `app/provider/domain/code.ts` and `app/provider/domain/login-rule.ts`
- extracting the facts about a sign-out request and an answer from a request: `demo/lyren/logout.lyr` and `demo/lyren/hint.lyr`
- comparing the values of `id_token_hint` and the post-logout redirect URI, and building the input of `logoutRule`: `app/provider/domain/logout.ts`, `app/provider/domain/session.ts` and `app/provider/domain/login-rule.ts`
- converting a sign-out row, and converting the result of `logoutRule` into rows: `app/provider/domain/logout.ts` and `app/provider/domain/session.ts`
- reading the rows and choosing the numbers for sign-out: `app/provider/logout-flow.ts`
- the lifetime of a sign-out confirmation: `app/provider/domain/logout.ts`
- including the session number `shown` in the confirmation page and receiving it with the answer: `demo/lyren/page.lyr` and `demo/lyren/main.lyr`
- building the response from the reply of `logoutRule`: `demo/lyren/logout.lyr`
- determining the two inputs of `metadataOf`: `app/provider/domain/metadata.ts`
- converting the result of `metadataOf` into JSON values, and adding `issuer`, the URLs and other values to the response of Discovery: `app/provider/metadata.ts` and `demo/lyren/main.lyr`

The [conformance tests](plugin-verification.md#conformance-tests) of the TypeScript contract test the storage of authorization codes against the generated rules on selected inputs. These tests do not compare the storage with `spec/`.

## Sessions, codes and tokens

The provider behaves as follows:

- A sign-in ends the session that it replaces. If the new session has another number and the Cookie secret matches, the provider ends the ongoing session of the Cookie. The provider also ends a session with another number that the same sign-in opened earlier.
- A sign-in does not take over the number of a session past a deadline.
- If the same user signs in again within the deadlines of the session of the Cookie, the new session keeps the number. The new session has no consent. This sign-in does not make the provider refuse the earlier codes and tokens.
- When the provider answers a consent answer with a code or `access_denied`, it ends a session with another number that the same sign-in opened earlier. The provider does this only if the Cookie secret matches and the session of the Cookie is ongoing.
- The provider refuses the exchange of a code that records no session with `invalid_grant`.
- The provider refuses an access token whose row records no code with status 401.
- The provider does not overwrite a row whose number is in use. If the rules find no free number, the provider returns status 500.
- If the session of the Cookie is ongoing and within its deadlines and the Cookie secret matches, the provider shows a confirmation page for every sign-out request that it does not refuse.
- If the session of the Cookie is past a deadline, the provider does not show a confirmation page. The provider completes every sign-out request that it does not refuse and ends no session.
- The confirmation page holds the number of the session that it shows in the hidden field `shown`.
- If an answer confirms the sign-out but the session that the page showed differs from the recorded session, the provider ends no session and asks for confirmation again. The provider does the same if the Cookie proves an ongoing session other than the recorded one.
- If the user cancels the sign-out, the provider does not send the user back to the client.
- If the provider refuses an answer to the confirmation page, for example an expired one, it returns status 400. The page has a link to `/logout` only if the Cookie proves an ongoing session. Opening the link ends no session, because the provider asks for confirmation again. Without such a session, `/logout` has no session to ask about.
- When a sign-out completes and the provider does not send the user back to the client, the page depends on the result of `logoutRule`. If the sign-out ended a session, the page shows that the user is signed out. Otherwise, the page shows that this browser has no signed-in session.
- The provider also shows the page without a signed-in session in two other cases. In the first case, the session ended while the confirmation page was open. In the second case, the user sends the same confirmation again after the sign-out.
- The page without a signed-in session does not show whether a session remains elsewhere.
- If the number of a sign-out is in use, the provider returns status 500.

## Running the demo

The demo requires Node.js 24 or later and pnpm. The build also requires Lyren, which you install as shown in [Check the proofs](../README.md#check-the-proofs). The build uses `lyr` if it is on `PATH`. Otherwise, it runs Lyren in Docker and reads the directory of Lyren from `LYREN_DIST`.

Run the following commands in `demo/`:

```sh
pnpm install --frozen-lockfile
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" pnpm build
pnpm dev
```

`pnpm dev` starts the provider and the demo client at `http://localhost:8787`.

`pnpm build` runs the [verification of the storage plugin](plugin-verification.md#verification-record) as its last step. The verification writes a record for the current sources. If you change a file of the plugin, the contract or the authorization code domain, run `pnpm verify:plugin` again. `node scripts/verify-plugin.ts inputs` lists every file that the record covers. While the record is stale, `pnpm dev` does not answer requests and a deployment fails. A running `pnpm dev` answers requests again after `pnpm verify:plugin` writes a new record. Run wrangler in `demo/`, because the path in `build.command` of `worker/wrangler.jsonc` is relative to the current directory.

After the build, the following commands check the demo:

- `pnpm typecheck`: the type check
- `pnpm test`: the tests on Node.js
- `pnpm test:workerd`: the test on workerd
- `pnpm check:deploy`: the check of the deployment settings. It does not deploy the demo

## Layout of `demo/worker/`

The demo has generated code in two places: `demo/worker/generated/` and `generated/typescript/` at the repository root.

```
demo/worker/
├── generated/                        build output
├── plugins/                          hand-written TypeScript for storage and cryptography
├── app/                              the rest of the hand-written TypeScript
│   ├── index.ts                      entry point
│   ├── provider/                     calls to Wasm, authorization requests, consent, sign-in, sign-out, codes, userinfo, Discovery
│   │   ├── access-token.ts           judgement of access tokens
│   │   ├── authorization-code.ts     judgements passed to the storage contract
│   │   ├── authorization-request.ts  check of client_id and redirect_uri
│   │   ├── code-storage.ts           conversion between codes and rows
│   │   ├── login-flow.ts             reading of rows for authorization requests, consent and sign-in
│   │   ├── logout-flow.ts            reading of rows for sign-out
│   │   ├── metadata.ts               conversion of the server metadata into JSON values
│   │   └── domain/                   judgements with the generated rules, update of the state
│   └── client/                       demo client
├── public/                           static files
├── cloudflare.d.ts                   type declarations
└── wrangler.jsonc                    Cloudflare Workers settings
```

### Generated code

`demo/worker/generated/` contains the build output. `demo/build.sh` creates `idp.wasm` and `idp.abi.json` in this directory from `demo/lyren/*.lyr`. `demo/scripts/verify-plugin.ts` writes the verification record `code-storage.verification.json` in the same directory. Git does not track these files. Do not edit them by hand. To change the hand-written Lyren, edit `demo/lyren/` and run `pnpm build` in `demo/`.

`generated/typescript/` at the repository root contains `exchange.ts`, which is TypeScript generated from `spec/`. Git tracks this file. Do not edit it by hand. [TypeScript code generation](code-generation-typescript.md) explains how to regenerate it.

### `plugins/`

The Wasm module has no imports. The module therefore cannot store data, generate random values, perform cryptography or read the current time by itself. The hand-written TypeScript in `plugins/` performs the work that relates to storage and cryptography. `app/` passes the current time to the module.

- `store.ts`: reading and writing of rows, limits on the number of rows, deletion of expired rows, and deletion of rows to make room in a full table
- `crypto.ts`: random values, hashes, signing and signature verification
- `keys.ts`: creation and storage of the signing key and the secret values
- `password.ts`: password hashing
- `durable-object.ts`: storage in the SQLite database of a Durable Object, and the Durable Object that hashes passwords
- `authorization-code.ts`: the storage plugin for authorization codes and tokens

The conformance tests of the [TypeScript contract](plugin-verification.md#typescript-contract) test the storage of authorization codes in `authorization-code.ts`. These tests do not cover other storage, such as logins and sessions, or cryptography. No check confirms that the code in `plugins/` corresponds to the Lyren model in [Plugin verification](plugin-verification.md).

### `app/`

`app/` contains the hand-written TypeScript that is not in `plugins/`.

- `index.ts`: the entry point, which connects the Wasm in `demo/worker/generated/` and the plugins. It connects the storage plugin for authorization codes with the verification record
- `provider/`: calls Wasm and passes work to the plugins
- `provider/access-token.ts`: passes the rows of an access token, its session and its code to `domain/access.ts` and returns the user of the token. It returns no user for a token that the rules refuse
- `provider/authorization-code.ts`: passes the judgements of the issue and the exchange to the storage contract. The judgement of an issue uses the request that `domain/login-rule.ts` builds. The judgement of an exchange reads the rows of the tokens and of the session
- `provider/authorization-request.ts`: passes the facts that `plan` returns as `authorization` and the issuer to `domain/authorization-request.ts` and returns the result of `checkRequest`. It throws an error for facts that cannot be read
- `provider/code-storage.ts`: converts between codes or tokens and rows, and creates the storage plugin from `plugins/authorization-code.ts`
- `provider/login-flow.ts`: reads the rows and passes them with the facts to `domain/authorize.ts`, `domain/consent.ts` or `domain/sign-in.ts`. For the check before the password hash, it also reads the row of the session that the sign-in opened and passes that row to `gateSignIn` in `domain/sign-in.ts`. It passes the rows of the counts to `domain/attempts.ts` to reserve or return an attempt.
- `provider/logout-flow.ts`: reads the rows and passes them with the facts to `domain/logout.ts`
- `provider/metadata.ts`: converts the result of `metadataOf` into JSON values with the standard names. It throws an error for a setting that accepts neither authentication method
- `provider/domain/`: judges requests with the generated rules and updates the state
  - `rules.ts`: re-exports the generated TypeScript
  - `authorization-request.ts`: reads the facts about an authorization request. It compares `client_id` and `redirect_uri` with the registered values and calls `checkRequest`
  - `session.ts`: defines a session and its lifetimes, restores a session from a row, checks the Cookie secret and converts a session to a row
  - `session-cookie.ts`: reads the facts about the session Cookie and determines the value and the lifetime of the Cookie
  - `login.ts`: restores a sign-in in progress from a row, converts it to a row and defines `Login.gate` and the login Cookie
  - `login-rule.ts`: builds the state of sign-in, calls `loginRule`, `applyLogin` and `standingOf`, and converts the result into rows, a request to issue a code and Cookie values
  - `authorize.ts`: calls `readPrompt` and judges an authorization request with `request_login`
  - `consent.ts`: judges a consent answer with `answer_consent`
  - `sign-in.ts`: judges a sign-in with `sign_in`. `gateSignIn` in this file passes the result of `standingOf` to `Login.gate`
  - `attempts.ts`: defines the limits and the window of the sign-in attempts, calls `attemptRule` and `applyAttempt`, and converts the result into rows
  - `logout.ts`: judges a sign-out request and an answer with `logoutRule` and converts the result into rows
  - `issuance.ts`: builds a request to issue a code from a binding and calls `issueNoted` and `applyNoted`
  - `redemption.ts`: checks the facts about an exchange, compares `redirect_uri` and `code_verifier`, and calls `respond` and `applyResponse`
  - `id-token.ts`: converts a `nonce` to and from the form of the rules, and converts the claims that `respond` returns into the claims of the ID Token
  - `access.ts`: converts the rows of an access token, a session and a code into the state of the rules and calls `answerUserinfo`
  - `metadata.ts`: determines the two inputs of `metadataOf` and calls it
  - `registration.ts`: defines the identifier, the application type, the redirect URI, the OAuth version and the client kind of the demo client and the lifetimes of a code and a token. The post-logout redirect URI that the provider registers is defined only in this file
  - `code.ts`: restores a code from a row, builds the state that `issueNoted` and `respond` receive and the binding of the code, and converts a code to a row
  - `token.ts`: restores a token from a row, adds it to the state that `respond` and `answerUserinfo` receive and converts a token to a row
  - `brand.ts`: defines the types of the values and the functions that check them
- `client/`: the demo client, which runs on the server and not in the browser
- other files: shared processing such as screens, cookies and languages

### `public/` and other files

`public/` contains static files such as CSS and images. `cloudflare.d.ts` declares the types of Cloudflare Workers and of the files in `demo/worker/generated/`. `wrangler.jsonc` contains the Cloudflare Workers settings.

### `demo/verification/` and `demo/scripts/`

These directories are outside `demo/worker/` and contain the code for the verification of the storage plugin.

- `verification/worker.ts`: the Worker that runs the conformance tests inside a Durable Object
- `verification/subject.ts`: the connection between the conformance tests and the plugin
- `verification/wrangler.jsonc`: the settings of this Worker
- `scripts/verify-plugin.ts`: writes the verification record and compares the record with the sources
- `scripts/check-plugin-mutations.sh`: confirms that the conformance tests detect the errors that patches introduce
- `scripts/conform-on-node.ts`: runs the conformance tests on `node:sqlite`

## How the provider handles a request

1. `app/index.ts` receives the request. `enter` in `app/entry.ts` applies the rate limit and uses the path to choose between the client and the provider. For the provider, the `Provider` Durable Object in `app/index.ts` calls `handle` in `app/provider/provider.ts`.
2. `app/provider/provider.ts` calls `plan` of the Wasm module. `plan` returns the strings to hash and the rows to read. When needed, `plan` also returns a token whose signature must be verified and the data for password verification. For an authorization request, `plan` also returns facts about `client_id` and `redirect_uri` as `authorization`. Each fact says that the parameter is missing or repeated, or it holds the sent value. A parameter that is sent once with an empty value counts as missing. `app/provider/provider.ts` passes `authorization` to `app/provider/authorization-request.ts`, which returns the result of `checkRequest`.
3. `app/provider/provider.ts` uses `plugins/crypto.ts` to compute the hashes, generate random values and verify the signature.
4. In one transaction, `app/provider/provider.ts` reads the rows with `plugins/store.ts` and calls `decide` of the Wasm module. This first call of `decide` checks the syntax of the request. It returns either a result with writes or the facts for a judgement. For facts, TypeScript judges with the generated rules, and a second call of `decide` receives the judgement as `ruled` and builds the response. Without facts, `app/provider/provider.ts` applies the writes of the first call. For an authorization request, `decide` receives the result of `checkRequest` as `request_check`. `demo/lyren/authorize.lyr` returns a refusal page for `client_refused` and `redirect_refused`, and continues the processing for `may_redirect`. It returns status 500 if `request_check` is missing or unknown. Every call of `decide` also receives `metadata`, which is a JSON string of the [Discovery](#discovery) values that come from the rules.
5. If the result requires a signature, `app/provider/provider.ts` creates the signature with `plugins/crypto.ts` and passes it to `complete` of the Wasm module. `complete` builds the response. Otherwise, the result of `decide` is the response.

### Authorization requests, consent and sign-in

For an authorization request, a consent answer or a sign-in, the first call of `decide` returns the facts as `authorize`, `consent` or `sign_in`. The processing then takes the following steps in the same transaction:

1. `app/provider/provider.ts` passes the facts to `app/provider/login-flow.ts`. That file reads the rows that the judgement needs and calls `app/provider/domain/authorize.ts`, `consent.ts` or `sign-in.ts`.
2. The domain calls `loginRule` and `applyLogin`. For an authorization request, it calls `readPrompt` first. It returns the judgement, the rows to write and, if the rules allow a code, a request to issue the code.
3. The second call of `decide` receives the judgement as `ruled` and builds the response.
4. If the rules allow a code, `app/provider/provider.ts` passes the request to `app/provider/authorization-code.ts`. That file calls `issue` of the storage contract. The contract reads the code with the plugin and passes the result to the judgement. The judgement uses `app/provider/domain/issuance.ts` to call `issueNoted` and `applyNoted`. The contract then saves the code row with the plugin. The row contains the `nonce`.
5. `app/provider/provider.ts` applies the rows that the domain returned and the writes of the second call of `decide`.

If `prompt` has conflicting values, the provider returns `invalid_request` to the client and writes no rows. `app/provider/provider.ts` rolls back the whole transaction and returns status 500 if the response cannot be built, if the rules find no free number or if `issueNoted` refuses the issue. The transaction then writes no rows. If a table has no room for a row, the status is 503.

### Password check

For a sign-in with a password, `app/provider/provider.ts` uses two transactions. It computes the password hash between them, outside any transaction.

1. In the first transaction, `app/provider/provider.ts` calls `Login.gate` through `app/provider/login-flow.ts` and passes the result to `decide` as `login_gate`. `app/provider/login-flow.ts` reads the row of the session that the sign-in opened and passes that row to `gateSignIn` in `app/provider/domain/sign-in.ts`. `gateSignIn` judges the session with `standingOf` and passes the judgement to `Login.gate`. `Login.gate` accepts only a sign-in that is not complete, belongs to the browser and has not expired. The session that the sign-in opened must also exist and must not have ended. A sign-in that has opened no session yet meets this condition. `Login.gate` does not refuse a sign-in only because that session is past a deadline.
2. If `Login.gate` refuses the sign-in, `decide` returns the page for a stale screen. In this case, the provider does not count the attempt and does not compute the password hash. Otherwise, `decide` returns `attempt`, and `app/provider/domain/attempts.ts` judges the attempt with `reserve_attempt`. If the rules admit the attempt, `app/provider/provider.ts` stores the counts of the source and of the pair of the source and the username. If the rules refuse the attempt, a second call of `decide` receives the time to wait as `ruled` and returns status 429. The counts then do not change.
3. `app/provider/provider.ts` asks the Durable Object in `plugins/durable-object.ts` to compute the hash with `plugins/password.ts`.
4. In the second transaction, the first call of `decide` receives whether the password matched and returns the facts as `sign_in`. The processing continues with the steps in [Authorization requests, consent and sign-in](#authorization-requests-consent-and-sign-in). If the password is correct, the same transaction also sets the count of the pair to 0 with `clear_failures`. The count of the source does not change.

If the hash computation fails, `app/provider/provider.ts` returns the attempt with `return_attempt` in another transaction. The return lowers only the count of the pair. It has no effect after the window has ended or after a correct password for the pair.

The `throttle` table, which stores the counts, holds at most 10,000 rows. When the table is full and the provider writes a new row, `plugins/store.ts` deletes half of the rows of the site that holds the most rows, starting with those that expire first. A site is one IPv4 address or one IPv6 /48. The deletion includes rows whose window has not ended, so the count of a pair that the provider is refusing can return to 0. The demo does not refuse the new row instead, because one site could then fill the table and stop other users from signing in. [Limitations](limitations.md#what-the-checks-do-not-guarantee) describes the effect of this deletion.

### Sign-out

Before a sign-out request to `/logout` or an answer to `/logout/confirm` is judged, hand-written Lyren checks it:

- Lyren refuses a request or an answer that repeats a parameter.
- If a POST to `/logout` carries no session Cookie, Lyren redirects the browser to a GET of `/logout` with the same parameters.
- For an answer, Lyren requires `request`, `binding`, `shown`, `decision` and the Cookie that `binding` names. Lyren also checks that `binding` matches `request`.

For an answer that fails these checks, the first call of `decide` returns the session Cookie as `logout_refusal`. `app/provider/logout-flow.ts` reads the session, `app/provider/domain/logout.ts` calls `presenceAt`, and the second call of `decide` builds the error page.

For a request or an answer that passes these checks, the first call of `decide` returns the facts as `logout` or `logout_answer`. The processing then takes the following steps in the same transaction:

1. `app/provider/provider.ts` passes the facts to `app/provider/logout-flow.ts`. That file reads the rows that the judgement needs and calls `app/provider/domain/logout.ts`.
2. The domain calls `logoutRule`. It returns the judgement and the rows to write.
3. The second call of `decide` receives the judgement as `ruled` and builds the response.
4. `app/provider/provider.ts` applies the rows that the domain returned and the writes of the second call of `decide`.

### Exchange of an authorization code

When the provider exchanges an authorization code, `app/provider/provider.ts` calls the `decide` function of Wasm twice. If the token request has a wrong form or no client credentials, the first call returns an error response and the processing ends. Otherwise, the processing takes the following steps in one transaction:

1. The first call of `decide` returns the facts that the judgement needs as `exchange`. The facts are the client ID, the result of the client authentication, `redirect_uri` and the hash of `code_verifier`.
2. `app/provider/provider.ts` passes the facts to `app/provider/authorization-code.ts`. That file calls `exchange` of the storage contract. The contract reads the code with the plugin and passes the result to the judgement. The judgement reads the rows of the tokens and of the session and uses `app/provider/domain/redemption.ts` to call `respond` and `applyResponse`.
3. The contract writes the result of the judgement with the plugin. For an accepted exchange, the plugin writes the rows of the code and the token. For a refusal that revokes a token, the plugin writes the revocation. The demo commits this revocation even if the Lyren module cannot create the response, and then returns status 500.
4. `app/provider/authorization-code.ts` returns the reply and the expiry of the token as `ruled`. For an accepted exchange, `ruled` also contains the claims of the ID Token. The second call of `decide` receives `ruled`, adds `iss` to the claims and builds the response.

If any other error occurs within this transaction, `app/provider/provider.ts` rolls back the whole transaction. The code then remains unused if it was unused before. A successful response needs a signature, which `app/provider/provider.ts` creates after the transaction commits. A failure of the signature therefore leaves the code used.

### Userinfo endpoint

When the userinfo endpoint receives a request without a Bearer token, the first call of `decide` returns status 401 and the processing ends. Otherwise, `app/provider/provider.ts` calls the `decide` function of Wasm twice, and the processing takes the following steps in one transaction:

1. The first call of `decide` returns `access` as the result, which asks the host for the judgement.
2. `app/provider/provider.ts` passes the rows of the token, the session and the code, the hash of the token and the current time to `accessTokenReply` in `app/provider/access-token.ts`. `accessTokenReply` passes them to `bearerOf` in `app/provider/domain/access.ts`. `bearerOf` converts the rows into the state of the rules and calls `answerUserinfo`.
3. The second call of `decide` receives the judgement as `ruled` and builds the response.

The response has status 200 and contains the user identifier as `sub` only when `answerUserinfo` returns the user. `answerUserinfo` returns the user only when `judgeBearer` accepts the token. Otherwise, the response has status 401.

### Discovery

`app/provider/provider.ts` builds the values of the server metadata that come from the rules once, when the module loads. `publishedMetadata` in `app/provider/domain/metadata.ts` determines the two inputs of `metadataOf` and calls it. A hand-written constant states that the provider accepts Basic authentication. The kind of the registered client determines whether the provider accepts public clients. `metadataDocument` in `app/provider/metadata.ts` converts the result into JSON values with the standard names. `metadataDocument` throws an error for a setting that accepts neither authentication method.

`app/provider/provider.ts` passes these values to `decide` as `metadata`. For a request to `/.well-known/openid-configuration`, `demo/lyren/main.lyr` adds `issuer`, the URLs of the endpoints, `end_session_endpoint`, `authorization_response_iss_parameter_supported`, `ui_locales_supported` and `prompt_values_supported` to these values and returns the response.

The rules do not check that the inputs of `metadataOf` match the methods that the token endpoint actually accepts. `demo/test/flow.test.ts` confirms that requests with published values succeed and that representative values which are not published are refused. In one flow, the same file also confirms the following:

- `claims_supported` matches the claims of the ID Token.
- `issuer` of Discovery equals `iss` of the ID Token.
- `sub` of UserInfo equals `sub` of the ID Token.

## Dependency direction

Imports in the code of `demo/worker/` follow four rules:

- Only `app/index.ts` imports `demo/worker/generated/`.
- Only `app/provider/domain/rules.ts` imports `generated/typescript/` at the repository root.
- `plugins/` imports nothing from `app/` or from either directory of generated code.
- No file imports `plugins/typescript/contract/development.ts` at the repository root.

`demo/check-layout.sh` checks these rules during the build. The build fails if the code breaks any of these rules.

`plugins/authorization-code.ts` and files in `app/` import the storage contract from `plugins/typescript/contract/` at the repository root.
