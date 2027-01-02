# Rust code generation

English | [日本語](ja/code-generation-rust.md)

## Overview

The generator writes Rust from the Lyren rules. The generator uses the same intermediate representation for TypeScript, Rust and Blood. [Code generation](code-generation.md) explains how the generator reads the rules, how a proof checks this step and what `codegen/lyren/representation.lyr` declares.

The crate in `generated/rust/` is named `saniwa-lyren-exchange` and has no dependencies. The crate provides the types of the rules and the functions `check_redirect`, `check_client`, `check_verifier`, `check_issue`, `decide`, `rule`, `apply`, `initial`, `judge_client`, `judge_uri` and `check_request`. The crate also makes public the functions that `rule` and `apply` use and the implementations of the primitives.

The generator writes only `src/exchange.rs`. Developers write `Cargo.toml`, `rust-toolchain.toml`, `src/lib.rs` and `tests/` by hand. The project does not publish a crate with this name. The `saniwa-oauth` crate, which is not published yet, is planned to contain the generated `exchange.rs`. See [Libraries](libraries.md).

## API

### Types

- `AuthorizationCode`, `ClientId`, `TokenId`, `NonceValue`, `SessionId`, `UserId`, `LoginId`, `LogoutId`, `BrowserId`, `AttemptSource` and `AttemptPair` are separate newtypes for identifiers. The `new` function of each type returns `Err(EmptyIdentifier)` for an empty string.
- The `Debug` output of an identifier does not contain the value. The `as_str` method returns the value, so the caller must control where the caller writes the value.
- `Time` and `Duration` are separate types, and each holds a `u64`.
- `State` holds the clock and two `BTreeMap` tables. A missing key in `codes` means `CodeState::Absent`. A missing key in `tokens` means `TokenSlot::NoToken`. The functions `state_codes_at` and `state_tokens_at` read the tables with these defaults.
- `AccessState` holds the terms of access tokens and the status of sessions in two `BTreeMap` tables. A missing key means `TermsSlot::NoTerms` or `SessionStatus::UnknownSession`.
- The sum types of the rules are enums. The generated `match` expressions have no `_` arm, and the enums do not have `#[non_exhaustive]`. When the rules gain a value, a `match` without a `_` arm in the caller's code does not compile until the caller handles the new value.
- `LoginState` holds the sessions, the logins and the code bindings in three `BTreeMap` tables. A `SessionRecord` holds the consents of a session in a `BTreeMap`. A missing key means `SessionSlot::NoSession`, `LoginSlot::NoLogin`, `BindingSlot::NoBinding` or `ConsentMark::NotConsented`.
- `Count` and `Round` are separate types, and each holds a `u64`. Each type has the functions `new` and `get`.
- `TimeOverflow` is the error type for a result outside the range of `u64`. `check_lifetime` and `grant_access` return `Err(TimeOverflow)` if the sum of a time and a duration exceeds this range. A function also returns `Err(TimeOverflow)` if adding 1 to a time, a `Count` or a `Round` gives a result outside this range. The name `TimeOverflow` does not mention counts or rounds.
- `AttemptState` holds the records of sources and of pairs in two `BTreeMap` tables. A missing key means `TallySlot::NoTally`. The functions `attempt_state_sources_at` and `attempt_state_pairs_at` read the tables with this default.
- The trait `Identifier` is implemented by the identifier types and by `Round` only.
- The crate forbids `unsafe` code.

### Functions

The functions generated from the rules take references as arguments and return new values. The functions do not change their arguments.

- `check_redirect` takes the OAuth version and the result of the `redirect_uri` comparison and returns a `RedirectCheck`.
- `check_client` takes the result of the client comparison, the kind of the client and the result of client authentication and returns a `ClientCheck`.
- `check_verifier` takes the OAuth version, the kind of the client, the presence of `code_challenge` and the result of the `code_verifier` comparison and returns a `VerifierCheck`.
- `check_issue` takes the OAuth version, the kind of the client, the presence of `code_challenge` and the presence of `nonce` and returns an `IssueCheck`.
- `decide` takes the facts about a request, including a `ClientCheck`, a `RedirectCheck` and a `VerifierCheck`, and returns a `Redemption`.
- `rule` takes a state and a command. `rule` returns a `Verdict`, which holds a reply and at most one event.
- `apply` takes a state and an event and returns a new state. `apply` returns `Err(TimeOverflow)` when the clock would exceed `u64::MAX`.
- `initial` returns a state with the clock at zero and empty tables.
- `match_number` takes two identifiers of one type, or two values of `Round`, and returns a `NumberMatch`. A call with two types of identifier, with a `Time` or with a `Count` does not compile.
- `login_rule` takes a state, a sign-in state, the session limits and a login command and returns a `LoginVerdict`. `login_rule` returns `Err(TimeOverflow)` when a time would exceed `u64::MAX`.
- `apply_login` takes a sign-in state and a `LoginEffect` and returns a new sign-in state. `initial_login` returns a sign-in state with empty tables.
- `logout_rule` takes a state, a sign-out state, the lifetime of a sign-out confirmation and a sign-out command and returns a `LogoutVerdict`. `logout_rule` returns `Err(TimeOverflow)` when a time would exceed `u64::MAX`.
- `apply_logout` takes a sign-out state and a `LogoutVerdict` and returns a new sign-out state.
- `exchange_for_user` and `judge_bearer` refuse a code or a token whose user does not match its session.
- `answer_userinfo` takes the same arguments as `judge_bearer` and returns a `UserinfoReply`, which holds the user of an accepted token.
- `metadata_of` takes a `BasicSupport` and a `PublicClientSupport` and returns a `MetadataReply`. It returns `MetadataRejected` when the server accepts neither authentication method.
- `issue_noted` takes a state and a `NotedIssuance` and returns a `NotedVerdict`, which holds the verdict and the nonce. `apply_noted` takes an identity state and a `NotedVerdict` and returns a new identity state.
- `respond` takes an identity state, a sign-in state and an `IdentityRequest` and returns a `TokenResponse`. `respond` returns `Err(TimeOverflow)` when a time would exceed `u64::MAX`. `apply_response` takes an identity state and a `TokenResponse` and returns a new identity state.
- `initial_identity` returns an identity state with an initial `State` and an empty `BTreeMap` of nonces. A missing key means `NonceSlot::NoNonce`.
- `attempt_rule` takes a state, an attempt state, the `AttemptLimits` and an `AttemptCommand` and returns an `AttemptVerdict`. `attempt_rule` returns `Err(TimeOverflow)` when the end of a window, a count or a round would exceed `u64::MAX`.
- `apply_attempt` takes an attempt state and an `AttemptVerdict` and returns a new attempt state. `initial_attempts` returns an attempt state with empty tables.

### Example

The following program issues a code and then exchanges the code.

```rust
use saniwa_lyren_exchange::*;

fn step(state: State, command: &Command) -> Result<(State, Reply), TimeOverflow> {
    let verdict = rule(&state, command);
    let next = match &verdict.outcome {
        Outcome::NoEvent => state,
        Outcome::Happened(event) => apply(&state, event)?,
    };
    Ok((next, verdict.reply))
}

fn main() {
    let code = AuthorizationCode::new("code-1".to_string()).expect("empty code");
    let client = ClientId::new("client-1".to_string()).expect("empty client");
    let token = TokenId::new("token-1".to_string()).expect("empty token");

    let issue = Command::IssueCode(Issuance {
        code: code.clone(),
        client: client.clone(),
        expires_at: Time::new(1),
        version: OauthVersion::Oauth20,
        challenge: CodeChallenge::WithChallenge,
        kind: ClientKind::Confidential,
        nonce: NoncePresence::WithNonce,
    });
    let (state, reply) = step(initial(), &issue).expect("time overflow");
    assert_eq!(reply, Reply::Accepted);

    let exchange = Command::ExchangeCode(Presentation {
        code,
        client,
        token,
        authentication: ClientAuthentication::Authenticated,
        redirect: RedirectMatch::SameRedirectUri,
        verifier: VerifierMatch::VerifierMatches,
    });
    let (_state, reply) = step(state, &exchange).expect("time overflow");
    assert_eq!(reply, Reply::Accepted);
}
```

## Comparison with the rules

The checks run the generated Rust, and the Lyren checker compares each result with `spec/`. The [Output check](code-generation.md#output-check) section of Code generation explains the inputs of the comparison and the conditions for failure.

The comparison has two stages:

1. Observation: `scripts/observe-rust.sh` uses Node.js and Cargo but not Lyren. The script runs the generated Rust and writes the results into Lyren proof modules.
2. Check: `scripts/check-rust.sh` uses only Lyren. The Lyren checker checks the proof modules.

The two scripts also confirm the following:

- Each patch in `mutations/rust/` breaks the generated Rust. The Lyren checker must reject the result.
- `codegen/misuse/accepted.rs` uses the crate correctly and must compile.
- Each other file in `codegen/misuse/` misuses the crate, for example by passing a `ClientId` as an `AuthorizationCode`. `rustc` must reject each file with the expected error.

`scripts/observe-rust.sh` runs the committed `generated/rust/src/exchange.rs` and does not run the generator. `scripts/check-codegen.sh` confirms that this file and `generated/program/exchange.json` are identical to the generator output.

`scripts/observe-rust.sh` writes the observation program and the proof modules from `generated/program/exchange.json`. Before that, the script confirms that the file [declares every public function](code-generation.md#declarations-in-json) of the generated Rust.

## Commands

You need the following tools:

- Node.js 24 or later
- `rustup`, which installs the Rust version pinned in `generated/rust/rust-toolchain.toml`
- `git`
- Lyren, which you install with `toolchain/install.sh`
- Docker on macOS

Run the following commands from the repository root. Install Lyren first:

```sh
sh toolchain/install.sh "$HOME/lyren"
```

### Regeneration

The command regenerates every generated file, including `src/exchange.rs`, the generated TypeScript, the generated Blood and the [declarations in JSON](code-generation.md#declarations-in-json). It changes the files in the repository only if every step succeeds. Regeneration does not need Node.js. See [Generating and checking code](development.md#generating-and-checking-code) for details.

Regenerate on Linux x86_64:

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/codegen.sh generate
```

Regenerate on macOS with Docker:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh scripts/codegen.sh generate
```

### Crate checks

Install the pinned Rust version, then run Clippy and the tests of the crate:

```sh
(cd generated/rust && rustup toolchain install)
(cd generated/rust && cargo clippy --locked --all-targets -- -D warnings)
(cd generated/rust && cargo test --locked)
```

### Comparison checks

`scripts/observe-rust.sh` writes into the directory that you name. The directory must be empty or must contain earlier output of the script. The following commands use `.work/rust`, which Git ignores.

Run both stages on Linux x86_64:

```sh
sh scripts/observe-rust.sh .work/rust
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-rust.sh .work/rust
```

On macOS, run the observation on the host and the check in Docker. `toolchain/docker.sh` stops a command after 170 seconds. The following commands therefore split each of `correct` and `mutations` into eight shards and run the shards one at a time. The commands stop at the first shard that fails.

```sh
sh scripts/observe-rust.sh .work/rust
(
  set -e
  for part in correct mutations; do
    for i in 1 2 3 4 5 6 7 8; do
      LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh \
        sh scripts/check-rust.sh .work/rust "$part" "$i/8"
    done
  done
)
```

The second argument of `scripts/check-rust.sh` selects the part of the check:

- `correct`: checks the generated Rust
- `mutations`: checks all broken versions
- `decision-mutations`: checks the patches whose names start with neither `rule-` nor `apply-`
- `rule-mutations`: checks only the patches whose names start with `rule-` or `apply-`

Without the second argument, the script runs the checks of `correct` and `mutations`.

The third argument `I/N` checks every Nth module or patch from the Ith one. Use it to split a part that does not finish within 170 seconds. `scripts/observe-rust.sh` takes the same two arguments after the directory, `correct` or `mutations` and then `I/N`. With `mutations`, the script observes only the patches of the shard.

The container mounts only the repository and Lyren, both read-only. The output directory must therefore be inside the repository, and you must pass a relative path.

## Limitations

- The checks compare `rule` and `apply` with `spec/` only on representative inputs. The checks do not guarantee agreement on all inputs.
- The checks do not measure whether the representative inputs run every branch of the Rust. For TypeScript, `codegen/coverage.test.ts` measures the branches.
- The checks trust `codegen/observe-rust.ts` and `codegen/proofs.ts`, which generate the observation program and the proof modules. The checks also trust the other files in `codegen/` that these two programs import, the declarations in `generated/program/exchange.json`, the representative inputs and `rustc`.
- The comparison of identifiers does not run in constant time.
- `apply` copies both tables in full for every event.
