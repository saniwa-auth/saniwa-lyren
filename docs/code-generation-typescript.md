# TypeScript code generation

English | [日本語](ja/code-generation-typescript.md)

This document explains what the generated TypeScript contains, how it is checked and how to regenerate it. See [Code generation](code-generation.md) for the parts that all languages share.

## Generated file

The generated file `generated/typescript/exchange.ts` contains the types of the rules and the following definitions:

- `decide`: the decision function
- `checkRedirect`: the function that checks `redirect_uri` for the OAuth version of the code. The rules name this function `check_redirect`
- `checkClient`: the function that checks client authentication for the kind of the client of the code. The rules name this function `check_client`
- `checkVerifier`: the function that checks `code_verifier` against the `code_challenge` of the code. The rules name this function `check_verifier`
- `checkIssue`: the function that checks whether an authorization code can be issued without `code_challenge`. The rules name this function `check_issue`
- `rule`: the function that returns a reply and at most one event
- `apply`: the function that applies an event to a state
- `initial`: the initial state
- `judgeAccess`: the function that decides whether to accept an access token
- `grantAccess` and `applyGrant`: the functions that limit the lifetime of an access token and record its terms
- `initialAccess`: the initial state of the terms and the sessions
- `judgeClient`, `judgeUri` and `judgePostLogoutUri`: the functions that judge a client registration. The rules name these functions `judge_client`, `judge_uri` and `judge_post_logout_uri`
- `checkRequest`: the function that decides whether the host may redirect to the requested `redirect_uri`. The rules name this function `check_request`
- `loginRule`, `applyLogin` and `initialLogin`: the decision of the rules for sign-in and consent, the application of its effect and the initial state
- `exchangeForUser` and `judgeBearer`: the functions that refuse a code or a token whose user does not match its session
- `answerUserinfo`: the function that decides the reply of UserInfo
- `metadataOf`: the function that decides the metadata to publish
- `issueNoted` and `applyNoted`: the decision on the issuance of a code with its nonce and the application of the result
- `respond` and `applyResponse`: the function that decides the claims of an ID Token for an exchange and the application of the result
- `initialIdentity`: the initial state with no nonces
- `identityStateNoncesAt`: the function that reads one entry from the table of nonces
- `attemptRule`, `applyAttempt` and `initialAttempts`: the decision of the rules for the limit on sign-in attempts, the application of its verdict and the initial state
- `attemptStateSourcesAt` and `attemptStatePairsAt`: the functions that read one entry from the tables of sign-in attempts
- `matchNumber`: the function that tests whether two identifiers of one kind, or two rounds, match
- `authorizationCode`, `clientId`, `tokenId`, `nonceValue`, `sessionId`, `userId`, `loginId`, `browserId`, `attemptSource` and `attemptPair`: the functions that create identifiers
- `time`, `duration`, `count` and `round`: the functions that create a time, a duration, a count and a round
- `stateCodesAt`: the function that reads one entry from the table of authorization codes
- `stateTokensAt`: the function that reads one entry from the table of tokens
- `accessStateTermsAt`: the function that reads one entry from the table of token terms
- `accessStateSessionsAt`: the function that reads one entry from the table of sessions
- `loginStateSessionsAt`, `loginStateLoginsAt` and `loginStateBindingsAt`: the functions that read one entry from the tables of the sign-in state
- `sessionRecordConsentsAt`: the function that reads one consent of a session

The file also exports the functions that these functions use and the implementations of the primitives.

## Branded types and integer times

The generated TypeScript uses branded types for identifiers, times, durations, counts and rounds:

- `AuthorizationCode`, `ClientId`, `TokenId`, `NonceValue`, `SessionId`, `UserId`, `LoginId`, `LogoutId`, `BrowserId`, `AttemptSource` and `AttemptPair`: separate branded string types
- `Time`, `Duration`, `Count` and `Round`: separate branded integer types

A creation function validates a value and returns a result of type `Parsed`. The result is `{ kind: "ok", value }` for an accepted value and `{ kind: "rejected" }` for a rejected one. The functions reject the following values:

- an empty string as an identifier
- a time, a duration, a count or a round that is not a safe integer of 0 or more

`attemptRule` throws a `RangeError` when the end of a window, a count or a round would not be a safe integer.

`matchNumber` has one overload for each kind of identifier and one for `Round`, so a call with two kinds, with a time, with a duration or with a count is a type error. `pnpm typecheck` also checks that mixing up identifiers, or a time and a duration, is a type error. `codegen/identifiers.types.ts` contains this check.

## Output check

Two scripts run the generated TypeScript, and the Lyren checker compares the results with `spec/`:

- `scripts/check-codegen.sh`: compares `checkRedirect`, `checkClient`, `checkVerifier`, `checkIssue` and `decide` on all inputs
- `scripts/check-codegen-rules.sh`: compares the results on representative inputs

Both scripts take the types and signatures from the [declarations in JSON](code-generation.md#declarations-in-json). `scripts/check-codegen.sh` reads `redemption.json` and `issue.json`, and `scripts/check-codegen-rules.sh` reads `exchange.json`.

The [Output check](code-generation.md#output-check) section of Code generation explains the inputs of the comparison and the conditions for failure.

`scripts/check-codegen-rules.sh` takes an optional argument. The argument `correct` checks the generated TypeScript, and the argument `mutations` checks the broken versions. Without an argument, the script runs both checks. The second argument `I/N` checks every Nth module or patch from the Ith one.

See [Limitations](limitations.md) for what the checks do not guarantee.

## Branch coverage

A test in `pnpm test` confirms that the representative inputs run every branch of the functions generated from the rules. The test excludes the branches that throw on unexpected values.

## Rejection of broken TypeScript

Each patch in `mutations/typescript/` breaks the generated TypeScript. The checks confirm that the Lyren checker rejects the result.

- Patches whose names start with `rule-` or `apply-`: `scripts/check-codegen-rules.sh` uses the comparison on representative inputs
- `accept-omitted-redirect.patch`: `scripts/check-codegen.sh` uses the comparison of `checkRedirect` on all inputs
- `accept-confidential-client-without-credentials.patch`: `scripts/check-codegen.sh` uses the comparison of `checkClient` on all inputs
- `accept-public-client-without-pkce.patch` and `accept-missing-verifier.patch`: `scripts/check-codegen.sh` uses the comparison of `checkVerifier` on all inputs
- `accept-issue-without-challenge.patch`: `scripts/check-codegen.sh` uses the comparison of `checkIssue` on all inputs
- Other patches: `scripts/check-codegen.sh` uses the comparison of `decide` on all inputs

## Regeneration

Install Lyren as shown in [Check the proofs](../README.md#check-the-proofs). Regeneration does not need Node.js. Run the following commands from the repository root.

The command regenerates every generated file, including the generated Rust, the generated Blood and the [declarations in JSON](code-generation.md#declarations-in-json). It changes the files in the repository only if every step succeeds. See [Generating and checking code](development.md#generating-and-checking-code) for details.

Regenerate on Linux x86_64:

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/codegen.sh generate
```

Regenerate on macOS with Docker:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh scripts/codegen.sh generate
```
