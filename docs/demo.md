# Demo

English | [日本語](ja/demo.md)

## Overview

The demo in `demo/` consists of an OpenID Provider that runs on Cloudflare Workers and a demo client that connects to the provider. The demo is for evaluation. You cannot use it for production authentication. The rules of the provider are hand-written Lyren in `demo/lyren/`. The build compiles these files to Wasm. For the issue and the exchange of an authorization code, the provider uses TypeScript that is generated from `spec/` to judge the request and to update the state. The provider also uses this TypeScript to revoke a token when a client presents a used code again. At the userinfo endpoint, the provider uses this TypeScript to judge whether to accept an access token. For an authorization request, the provider uses this TypeScript to check `client_id` and `redirect_uri`.

## Scope of verification

For the issue and the exchange of an authorization code, the demo uses `rule` and `apply` of `generated/typescript/exchange.ts` to judge the request and to update the state. These two functions also judge the revocation of a token when a client presents a used code again. The Wasm module does not contain the exchange rules. For an exchange, the Wasm module checks the form of the token request, judges the client authentication and checks the sign-in session of the code. The Wasm module also builds the response from the reply of `rule`. The demo does not use the generated Rust.

For an authorization request, the demo uses `checkRequest` of `generated/typescript/exchange.ts` to judge whether the provider may redirect to the requested `redirect_uri`. The Wasm module reports `client_id` and `redirect_uri` of the request, and hand-written TypeScript compares them with the registered values as strings. The rules do not allow the port of a web application to differ, so the demo never passes `only_port_differs`. The demo does not use `judge_client` or `judge_uri`, so the rules do not judge the registration of the demo client. The reason is that the rules refuse an `http` redirect URI of a web application. Such a judgement would make the development environment at `http://localhost` unusable.

At the userinfo endpoint, the demo uses `judgeAccess` of `generated/typescript/exchange.ts` to judge whether to accept an access token. `judgeAccess` accepts a token only when the token is not revoked, the current time is before the expiry time of the token and the session of the token is ongoing. The rules in `spec/` do not handle users. The Wasm module therefore compares the user of the token with the user of the session in hand-written Lyren. The demo does not use `grantAccess` or `applyGrant`. Hand-written code still computes the expiry time of a token and writes the token row.

Checks confirm that the generated TypeScript agrees with `spec/`. See [Code generation](code-generation.md) for these checks. The checks compare the state transitions `rule` and `apply` and the function `judgeAccess` with `spec/` only on representative inputs. The checks therefore do not guarantee agreement on all inputs. For `checkRequest`, `codegen/cases.ts` lists all inputs, and `scripts/check-codegen-rules.sh` compares the function with `spec/` on these inputs. See [Limitations](limitations.md).

A test in `codegen/exchange.test.ts`, which `pnpm test` runs, compares `rule` for an exchange with the composition of `checkClient`, `checkRedirect`, `checkVerifier` and `decide`. The test compares the reply and the kind of the event. It uses all 1728 combinations of values such as the OAuth version and whether the code is used. `scripts/check-codegen.sh` compares these four functions with `spec/` on all inputs. The test does not compare the state that `apply` returns and does not cover an unknown code.

No check compares the rules that remain in Wasm with the proofs about `spec/`. These rules cover the rest of the authorization request, login, consent, sessions, the ID token, logout and other processing. Paths that start with `app/` or `plugins/` are relative to `demo/worker/`. No check compares the following hand-written code, which runs before and after the generated functions, with `spec/`:

- passing the code, the time and the new token to the generated functions, and applying the writes: `app/provider/provider.ts`, `app/provider/authorization-code.ts` and `plugins/authorization-code.ts`
- building the inputs of `rule`: `app/provider/domain/issuance.ts`, `app/provider/domain/redemption.ts`, `app/provider/domain/code.ts` and `app/provider/domain/token.ts`
- comparing `redirect_uri` and `code_verifier`: `app/provider/domain/redemption.ts`
- restoring a code or a token from a row and converting it to a row: `app/provider/domain/code.ts`, `app/provider/domain/token.ts`, `app/provider/code-storage.ts` and `plugins/authorization-code.ts`
- extracting `client_id` and `redirect_uri` of an authorization request as facts: `demo/lyren/main.lyr`
- comparing these facts with the registered values and converting them into the input of `checkRequest`: `app/provider/authorization-request.ts` and `app/provider/domain/authorization-request.ts`
- passing the result of `checkRequest` to `decide` and branching on the result: `app/provider/provider.ts` and `demo/lyren/authorize.lyr`
- the application type, the OAuth version, the client kind and the lifetimes of a code and a token that are registered for the demo client: `app/provider/domain/registration.ts`
- the identifier and the `redirect_uri` of the demo client, which are recorded in two places: `demo/lyren/registry.lyr` and `app/provider/domain/registration.ts`
- judging the client authentication: `demo/lyren/main.lyr`
- the condition that rejects a code whose session has ended: `demo/lyren/main.lyr` and `app/provider/domain/redemption.ts`
- passing the rows and the time of a userinfo request to the function that calls `judgeAccess`: `app/provider/provider.ts` and `app/provider/access-token.ts`
- converting the rows of an access token and a session into the state of the rules: `app/provider/domain/access.ts` and `app/provider/domain/token.ts`
- comparing the user of an access token with the user of its session: `demo/lyren/session.lyr` and `demo/lyren/grant.lyr`

The [conformance tests](plugin-verification.md#conformance-tests) of the TypeScript contract test the storage of authorization codes against the generated rules on selected inputs. These tests do not compare the storage with `spec/`.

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
│   ├── provider/                     calls to Wasm, authorization requests, issue and exchange of codes, userinfo
│   │   ├── access-token.ts           judgement of access tokens
│   │   ├── authorization-code.ts     judgements passed to the storage contract
│   │   ├── authorization-request.ts  check of client_id and redirect_uri
│   │   ├── code-storage.ts           conversion between codes and rows
│   │   └── domain/                   judgement of authorization requests, issue, exchange and access, update of the state
│   └── client/                       demo client
├── public/                           static files
├── cloudflare.d.ts                   type declarations
└── wrangler.jsonc                    Cloudflare Workers settings
```

### Generated code

`demo/worker/generated/` contains the build output. `demo/build.sh` creates `idp.wasm` and `idp.abi.json` in this directory from `demo/lyren/*.lyr`. `demo/scripts/verify-plugin.ts` writes the verification record `code-storage.verification.json` in the same directory. Git does not track these files. Do not edit them by hand. To change the rules, edit `demo/lyren/` and run `pnpm build` in `demo/`.

`generated/typescript/` at the repository root contains `exchange.ts`, which is TypeScript generated from `spec/`. Git tracks this file. Do not edit it by hand. [TypeScript code generation](code-generation-typescript.md) explains how to regenerate it.

### `plugins/`

The Wasm module has no imports. The module therefore cannot store data, generate random values, perform cryptography or read the current time by itself. The hand-written TypeScript in `plugins/` performs the work that relates to storage and cryptography. `app/` passes the current time to the module.

- `store.ts`: reading and writing of rows, limits on the number of rows, deletion of old rows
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
- `provider/access-token.ts`: passes the rows of an access token and its session to `domain/access.ts` and returns the reply. It returns `invalid_token` for a token row that cannot be read
- `provider/authorization-code.ts`: passes the judgements of the issue and the exchange to the storage contract. The judgement of an issue uses the `issue` value that Wasm returns. The judgement of an exchange reads the rows of the tokens
- `provider/authorization-request.ts`: passes the facts that `plan` returns as `authorization` and the issuer to `domain/authorization-request.ts` and returns the result of `checkRequest`. It throws an error for facts that cannot be read
- `provider/code-storage.ts`: converts between codes or tokens and rows, and creates the storage plugin from `plugins/authorization-code.ts`
- `provider/domain/`: checks `client_id` and `redirect_uri` of an authorization request, judges the issue and the exchange of a code, updates the state and judges whether to accept an access token
  - `rules.ts`: re-exports the generated TypeScript
  - `authorization-request.ts`: reads the facts about an authorization request, compares them with the registered values and calls `checkRequest`
  - `access.ts`: converts the rows of an access token and a session into the state of the rules and calls `judgeAccess`
  - `issuance.ts`: checks the values in `issue` and calls `rule` and `apply`
  - `redemption.ts`: checks the facts about an exchange, compares `redirect_uri` and `code_verifier`, calls `rule` and `apply`, and rejects a code whose session has ended
  - `registration.ts`: defines the identifier, the application type, the redirect URI, the OAuth version and the client kind of the demo client and the lifetimes of a code and a token
  - `code.ts`: restores a code from a row, builds the state that `rule` receives and converts a code to a row
  - `token.ts`: restores a token from a row, adds it to the state that `rule` and `judgeAccess` receive and converts a token to a row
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
4. In one transaction, `app/provider/provider.ts` reads the rows with `plugins/store.ts` and calls `decide` of the Wasm module. `decide` determines the writes and the result. `app/provider/provider.ts` applies the writes with `plugins/store.ts` in the same transaction. For an exchange of an authorization code, TypeScript determines the writes instead, as described below. For the userinfo endpoint, TypeScript judges whether to accept the access token, as described below. For an authorization request, `decide` receives the result of `checkRequest` as `request_check`. `demo/lyren/authorize.lyr` returns a refusal page for `client_refused` and `redirect_refused`, and continues the processing for `may_redirect`. It returns status 500 if `request_check` is missing or unknown.
5. If the result requires a signature, `app/provider/provider.ts` creates the signature with `plugins/crypto.ts` and passes it to `complete` of the Wasm module. `complete` builds the response. Otherwise, the result of `decide` is the response.

When the provider issues a code, the `decide` function of Wasm returns the values that the issue needs as `issue`. In the same transaction, `app/provider/provider.ts` passes `issue` to `app/provider/authorization-code.ts`. That file calls `issue` of the storage contract. The contract reads the code with the plugin and passes the result to the judgement. The judgement uses `app/provider/domain/issuance.ts` to call `rule` and `apply` of the generated code. The contract then saves the code row with the plugin. The plugin writes the code row before `app/provider/provider.ts` applies the writes of `decide`.

If `rule` refuses the issue or `issue` cannot be read, `app/provider/provider.ts` rolls back the whole transaction and returns status 500.

When the provider exchanges an authorization code, `app/provider/provider.ts` calls the `decide` function of Wasm twice. If the token request has a wrong form or no client credentials, the first call returns an error response and the processing ends. Otherwise, the processing takes the following steps in one transaction:

1. The first call of `decide` returns the facts that the judgement needs as `exchange`. The facts are the client ID, the result of the client authentication, `redirect_uri`, the hash of `code_verifier` and whether the sign-in session of the code is still valid.
2. `app/provider/provider.ts` passes the facts to `app/provider/authorization-code.ts`. That file calls `exchange` of the storage contract. The contract reads the code with the plugin and passes the result to the judgement. The judgement reads the rows of the tokens and uses `app/provider/domain/redemption.ts` to call `rule` and `apply`.
3. The contract writes the result of the judgement with the plugin. For an accepted exchange, the plugin writes the rows of the code and the token. For a refusal that revokes a token, the plugin writes the revocation. The demo commits this revocation even if the Lyren module cannot create the response, and then returns status 500.
4. `app/provider/authorization-code.ts` returns the reply and the expiry of the token as `ruled`. The second call of `decide` receives `ruled` and builds the response.

If any other error occurs within this transaction, `app/provider/provider.ts` rolls back the whole transaction. The code then remains unused if it was unused before. A successful response needs a signature, which `app/provider/provider.ts` creates after the transaction commits. A failure of the signature therefore leaves the code used.

When the userinfo endpoint receives a request without a Bearer token, the first call of `decide` returns status 401 and the processing ends. Otherwise, `app/provider/provider.ts` calls the `decide` function of Wasm twice, and the processing takes the following steps in one transaction:

1. The first call of `decide` returns `access` as the result, which asks the host for the judgement.
2. `app/provider/provider.ts` passes the row of the token, the row of the session and the current time to `accessTokenReply` in `app/provider/access-token.ts`. `accessTokenReply` passes them to `acceptToken` in `app/provider/domain/access.ts`. `acceptToken` converts the rows into the state of the rules and calls `judgeAccess`.
3. The second call of `decide` receives the judgement as `ruled`. Wasm compares the user of the token with the user of the session and builds the response.

The response has status 200 and contains the user identifier as `sub` only when `judgeAccess` accepts the token and the two users match. Otherwise, the response has status 401. The provider also returns status 401 for a token row that records no session, because the rules require a session. Only two kinds of rows lack a session: a row saved by a version of the demo that did not record sessions, and a row created by exchanging an authorization code that such a version saved.

For a sign-in with a password, `app/provider/provider.ts` can call `decide` twice. The first call counts the attempt and asks for the password hash. `app/provider/provider.ts` asks the Durable Object in `plugins/durable-object.ts` to compute the hash with `plugins/password.ts`. The second call of `decide` receives whether the password matched. If the hash computation fails, `app/provider/provider.ts` calls `decide` to undo the count for the pair of the username and the sender.

## Dependency direction

Imports in the code of `demo/worker/` follow four rules:

- Only `app/index.ts` imports `demo/worker/generated/`.
- Only `app/provider/domain/rules.ts` imports `generated/typescript/` at the repository root.
- `plugins/` imports nothing from `app/` or from either directory of generated code.
- No file imports `plugins/typescript/contract/development.ts` at the repository root.

`demo/check-layout.sh` checks these rules during the build. The build fails if the code breaks any of these rules.

`plugins/authorization-code.ts` and files in `app/` import the storage contract from `plugins/typescript/contract/` at the repository root.
