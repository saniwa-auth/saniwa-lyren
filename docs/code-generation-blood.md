# Blood code generation

English | [日本語](ja/code-generation-blood.md)

## Overview

`generated/blood/` contains Blood generated from the Lyren rules. The generator in `codegen/lyren/` writes `generated/blood/exchange.blood`. The entry point of the Blood output is `codegen/lyren/main_blood.lyr`, and `codegen/lyren/blood.lyr` and `codegen/lyren/blood_body.lyr` write the Blood. [Code generation](code-generation.md) explains the generator and the checks of the generated code.

The package in `generated/blood/` is named `saniwa_oauth`. The package has no dependencies, and the `caps` list in `package.blood` is empty. The package provides the types of the rules and the functions `check_redirect`, `check_client`, `check_verifier`, `check_issue`, `decide`, `rule`, `apply`, `initial`, `judge_access`, `grant_access`, `apply_grant`, `initial_access`, `judge_client`, `judge_uri` and `check_request`.

`exchange.blood` is the only generated file. Developers write `package.blood` and `exchange_tests.blood` by hand. `LICENSE` is a copy of the file in the repository root. Blood has no central registry, so users fetch the package from a Git tag. See [Libraries](libraries.md).

## API

### Types

- `AuthorizationCode`, `ClientId`, `TokenId`, `NonceValue`, `SessionId`, `UserId`, `LoginId`, `LogoutId`, `BrowserId`, `AttemptSource` and `AttemptPair` are separate structs for identifiers, and their fields are private. The `new` function of each type fails with `EmptyIdentifier` for an empty string.
- The `Show` output of an identifier does not contain the value. The `as_str` method returns the value, so the caller must control where the caller writes the value.
- `Time` and `Duration` are separate types, and each holds a `u64`.
- `Count` and `Round` are separate types, and each holds a `u64`. Each type has the functions `new` and `get`. `Round` implements the trait `Identifier`.
- `TimeOverflow` is the error type for a result outside the range of `u64`. A function fails with `TimeOverflow` if the sum of a time and a duration exceeds this range. A function also fails with `TimeOverflow` if adding 1 to a time, a `Count` or a `Round` gives a result outside this range. The name `TimeOverflow` does not mention counts or rounds.
- `AttemptState` holds the records of sources and of pairs in two `Map` tables. A missing key means `TallySlot.NoTally`. The functions `attempt_state_sources_at` and `attempt_state_pairs_at` read the tables with this default.
- `State` holds the clock and two `Map` tables. A missing key in `codes` means `CodeState.Absent`. A missing key in `tokens` means `TokenSlot.NoToken`. The functions `state_codes_at` and `state_tokens_at` read the tables with these defaults.
- `AccessState` holds the terms of access tokens and the status of sessions in two `Map` tables. A missing key in `terms` means `TermsSlot.NoTerms`. A missing key in `sessions` means `SessionStatus.UnknownSession`.
- The sum types of the rules are enums. The generated `match` expressions have no `_` arm. When the rules gain a value, a `match` without a `_` arm in the caller's code does not compile until the caller handles the new value.

### Functions

The functions generated from the rules return new values. The functions do not change their arguments.

- `check_redirect` takes the OAuth version and the result of the `redirect_uri` comparison and returns a `RedirectCheck`.
- `check_client` takes the result of the client comparison, the kind of the client and the result of client authentication and returns a `ClientCheck`.
- `check_verifier` takes the OAuth version, the kind of the client, the presence of `code_challenge` and the result of the `code_verifier` comparison and returns a `VerifierCheck`.
- `check_issue` takes the OAuth version, the kind of the client, the presence of `code_challenge` and the presence of `nonce` and returns an `IssueCheck`.
- `decide` takes the facts about a request, including a `ClientCheck`, a `RedirectCheck` and a `VerifierCheck`, and returns a `Redemption`.
- `rule` takes a state and a command. `rule` returns a `Verdict`, which holds a reply and at most one event.
- `apply` takes a state and an event and returns a new state. `apply` fails with `TimeOverflow` when the clock would exceed the maximum value of `u64`.
- `initial` returns a state with the clock at zero and empty tables.
- `judge_access` takes a state, an access state and a token and returns an `AccessReply`.
- `grant_access` takes a state, an access state and an `AccessGrant` and returns a `GrantOutcome`.
- `apply_grant` takes an access state and a `GrantOutcome` and returns a new access state.
- `initial_access` returns an access state with empty tables.
- `match_number` takes two identifiers of one type that implements the trait `Identifier` and returns a `NumberMatch`.
- `login_rule` takes a state, a sign-in state, the session limits and a login command and returns a `LoginVerdict`. `login_rule` fails with `TimeOverflow` when a time would exceed the maximum value of `u64`.
- `apply_login` takes a sign-in state and a `LoginEffect` and returns a new sign-in state. `initial_login` returns a sign-in state with empty tables.
- `logout_rule` takes a state, a sign-out state, the lifetime of a sign-out confirmation and a sign-out command and returns a `LogoutVerdict`. `logout_rule` fails with `TimeOverflow` when a time would exceed the maximum value of `u64`.
- `apply_logout` takes a sign-out state and a `LogoutVerdict` and returns a new sign-out state.
- `exchange_for_user` and `judge_bearer` refuse a code or a token whose user does not match its session.
- `answer_userinfo` takes the same arguments as `judge_bearer` and returns a `UserinfoReply`, which holds the user of an accepted token.
- `metadata_of` takes a `BasicSupport` and a `PublicClientSupport` and returns a `MetadataReply`. It returns `MetadataRejected` when the server accepts neither authentication method.
- `issue_noted` takes a state and a `NotedIssuance` and returns a `NotedVerdict`, which holds the verdict and the nonce. `apply_noted` takes an identity state and a `NotedVerdict` and returns a new identity state.
- `respond` takes an identity state, a sign-in state and an `IdentityRequest` and returns a `TokenResponse`. `respond` fails with `TimeOverflow` when a time would exceed the maximum value of `u64`. `apply_response` takes an identity state and a `TokenResponse` and returns a new identity state.
- `initial_identity` returns an identity state with an initial `State` and an empty `Map` of nonces. A missing key means `NonceSlot.NoNonce`.
- `attempt_rule` takes a state, an attempt state, the `AttemptLimits` and an `AttemptCommand` and returns an `AttemptVerdict`. `attempt_rule` fails with `TimeOverflow` when the end of a window, a count or a round would exceed the maximum value of `u64`.
- `apply_attempt` takes an attempt state and an `AttemptVerdict` and returns a new attempt state. `initial_attempts` returns an attempt state with empty tables.

The `new` functions of the identifiers can fail. `apply`, `check_lifetime`, `grant_access`, `login_rule`, `logout_rule`, `respond`, `apply_noted`, `apply_response`, `attempt_rule`, the functions of the sign-in and sign-out rules that add to a time and the functions of the rules for sign-in attempts that add to a time, a count or a round can also fail. `check_lifetime` and `grant_access` fail with `TimeOverflow` when the sum of a time and a duration exceeds the maximum value of `u64`.

### Example

The following program issues a code and then exchanges the code. The program consists of three files. Put `workspace.blood` and the `app/` directory in the repository root. The workspace lists `generated/blood` as a member.

`workspace.blood`:

```blood
Workspace {
    members: ["generated/blood", "app"]
}
```

`app/package.blood`:

```blood
Package {
    name: "app"
    entry: "app.main"
    deps: [Dep { name: "saniwa_oauth" }]
}
```

`app/main.blood`:

```blood
namespace app

fn step(
    state: saniwa_oauth.State,
    command: saniwa_oauth.Command,
) -> (saniwa_oauth.State, saniwa_oauth.Reply) fails { saniwa_oauth.TimeOverflow } {
    let verdict = saniwa_oauth.rule(state, command)
    let next = match verdict.outcome {
        .NoEvent => state.clone(),
        .Happened(event) => saniwa_oauth.apply(state, event)?,
    }
    (next, verdict.reply)
}

pub fn main() fails { saniwa_oauth.EmptyIdentifier, saniwa_oauth.TimeOverflow } {
    let code = saniwa_oauth.AuthorizationCode.new("code-1")?
    let client = saniwa_oauth.ClientId.new("client-1")?
    let token = saniwa_oauth.TokenId.new("token-1")?

    let issue = saniwa_oauth.Command.IssueCode(saniwa_oauth.Issuance {
        code: code.clone(),
        client: client.clone(),
        expires_at: saniwa_oauth.Time.new(1),
        version: .Oauth20,
        challenge: .WithChallenge,
        kind: .Confidential,
        nonce: .WithNonce,
    })
    let (issued, first) = step(saniwa_oauth.initial(), issue)?
    assert first == saniwa_oauth.Reply.Accepted

    let exchange = saniwa_oauth.Command.ExchangeCode(saniwa_oauth.Presentation {
        code,
        client,
        token,
        authentication: .Authenticated,
        redirect: .SameRedirectUri,
        verifier: .VerifierMatches,
    })
    let (_, second) = step(issued, exchange)?
    assert second == saniwa_oauth.Reply.Accepted
}
```

Install Blood as shown in [Commands](#commands), then build and run the program from the repository root:

```sh
blood build app.main --dev -o app-dev
./app-dev
```

## Comparison with the rules

The checks run the generated Blood, and the Lyren checker compares each result with `spec/`. The [Output check](code-generation.md#output-check) section of Code generation explains the inputs of the comparison and the conditions for failure.

The comparison has two stages:

1. Observation: `scripts/observe-blood.sh` uses Node.js and Blood but not Lyren. The script runs the generated Blood and writes the results into Lyren proof modules. The script automatically splits the observation program into several files of the same namespace so that no file exceeds 8 MiB. The reason is that Blood refuses to build a source file larger than 16 MiB. The script builds the observation program in both the dev and release profiles and confirms that both builds produce the same output.
2. Check: `scripts/check-blood.sh` uses only Lyren. The Lyren checker checks the proof modules.

The two scripts also confirm the following:

- Each patch in `mutations/blood/` breaks the generated Blood. The Lyren checker must reject the result.
- `codegen/misuse/accepted.blood` uses the package correctly and must compile.
- Each other `.blood` file in `codegen/misuse/` misuses the package, for example by passing a `ClientId` as an `AuthorizationCode`. `blood check` must reject each file with the expected error.

`scripts/observe-blood.sh` runs the committed `generated/blood/exchange.blood` and does not run the generator. `scripts/check-codegen.sh` confirms that this file and `generated/program/exchange.json` are identical to the generator output.

`scripts/observe-blood.sh` writes the observation program and the proof modules from `generated/program/exchange.json`. Before that, the script confirms that the file [declares every public function](code-generation.md#declarations-in-json) of the generated Blood. [Development](development.md#checking-the-generator) explains the checks of the generator.

## Commands

You need the following tools:

- Node.js 24 or later
- Blood 0.0.30, which you install with `toolchain/install-blood.sh`. The script verifies the SHA-256 hash of the archive before unpacking it. The script supports Linux x86_64 and macOS arm64
- `git`
- Lyren, which you install with `toolchain/install.sh`
- Docker on macOS

Run the following commands from the repository root. Install Lyren and Blood first, then add the directory of Blood to `PATH`:

```sh
sh toolchain/install.sh "$HOME/lyren"
sh toolchain/install-blood.sh "$HOME/blood"
export PATH="$HOME/blood:$PATH"
```

### Regeneration

The command regenerates every generated file, including `exchange.blood`, the generated TypeScript, the generated Rust and the [declarations in JSON](code-generation.md#declarations-in-json). It changes the files in the repository only if every step succeeds. Regeneration does not need Node.js. See [Generating and checking code](development.md#generating-and-checking-code) for details.

Regenerate on Linux x86_64:

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/codegen.sh generate
```

Regenerate on macOS with Docker:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh scripts/codegen.sh generate
```

### Package checks

Run the type check, the lint and the tests of the package:

```sh
(cd generated/blood && blood check)
(cd generated/blood && blood lint)
(cd generated/blood && blood test --dev)
(cd generated/blood && blood test --release)
```

### Comparison checks

`scripts/observe-blood.sh` writes into the directory that you name. The directory must be empty or must contain earlier output of the script. The following commands use `.work/blood`, which Git ignores.

Run both stages on Linux x86_64:

```sh
sh scripts/observe-blood.sh .work/blood
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-blood.sh .work/blood
```

On macOS, run the observation on the host and the check in Docker. `toolchain/docker.sh` stops a command after 170 seconds. The following commands therefore split each of `correct` and `mutations` into eight shards and run the shards one at a time. The commands stop at the first shard that fails.

```sh
sh scripts/observe-blood.sh .work/blood
(
  set -e
  for part in correct mutations; do
    for i in 1 2 3 4 5 6 7 8; do
      LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh \
        sh scripts/check-blood.sh .work/blood "$part" "$i/8"
    done
  done
)
```

The second argument of `scripts/check-blood.sh` selects the part of the check:

- `correct`: checks the generated Blood
- `mutations`: checks all broken versions
- `decision-mutations`: checks the patches whose names start with neither `rule-` nor `apply-`
- `rule-mutations`: checks only the patches whose names start with `rule-` or `apply-`

Without the second argument, the script runs the checks of `correct` and `mutations`.

The third argument `I/N` checks every Nth module or patch from the Ith one. Use it to split a part that does not finish within 170 seconds. `scripts/observe-blood.sh` takes the same two arguments after the directory, `correct` or `mutations` and then `I/N`. With `mutations`, the script observes only the patches of the shard.

The container mounts only the repository and Lyren, both read-only. The output directory must therefore be inside the repository, and you must pass a relative path.

## Limitations

- The checks compare `rule`, `apply`, `judge_access`, `grant_access` and `apply_grant` with `spec/` only on representative inputs. The checks do not guarantee agreement on all inputs.
- The checks do not measure whether the representative inputs run every branch of the Blood. For TypeScript, `codegen/coverage.test.ts` measures the branches.
- The checks trust `codegen/observe-blood.ts`, `codegen/observe-native.ts` and `codegen/proofs.ts`, which generate the observation program and the proof modules. The checks also trust `codegen/inventory.ts`, the declarations in `generated/program/exchange.json`, the representative inputs and the Blood compiler.
- The comparison of identifiers uses `==` and does not guarantee constant time.
- `apply` clones both `Map` tables for every event.
- The rules do not create the values of authorization codes and tokens. The host program must create values that are hard to guess.
- The results of `as_str()` and `hash()` can leak identifier values. The caller must control where the caller writes these results.
- Blood is still a pre-alpha in the 0.0 series. A different version of Blood may fail to compile the generated code.
