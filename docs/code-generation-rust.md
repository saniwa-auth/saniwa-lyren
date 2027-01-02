# Rust code generation

English | [日本語](ja/code-generation-rust.md)

## Overview

The generator writes Rust from the Lyren rules. The generator uses the same intermediate representation for Rust and TypeScript. [Code generation](code-generation.md) explains how the generator reads the rules, how a proof checks this step and what `codegen/representation.ts` declares.

The crate in `generated/rust/` is named `saniwa-lyren-exchange` and has no dependencies. The crate provides the types of the rules and the functions `check_redirect`, `check_client`, `check_verifier`, `check_issue`, `decide`, `rule`, `apply` and `initial`. The crate also makes public the functions that `rule` and `apply` use and the implementations of the primitives.

The generator writes only `src/exchange.rs`. Developers write `Cargo.toml`, `rust-toolchain.toml`, `src/lib.rs` and `tests/` by hand. The project does not publish the crate to crates.io.

## API

### Types

- `AuthorizationCode`, `ClientId`, `TokenId` and `SessionId` are separate newtypes for identifiers. The `new` function of each type returns `Err(EmptyIdentifier)` for an empty string.
- The `Debug` output of an identifier does not contain the value. The `as_str` method returns the value, so the caller must control where the caller writes the value.
- `Time` and `Duration` are separate types, and each holds a `u64`. `check_lifetime` and `grant_access` return `Err(TimeOverflow)` if the sum of a time and a duration exceeds the range of `u64`.
- `State` holds the clock and two `BTreeMap` tables. A missing key in `codes` means `CodeState::Absent`. A missing key in `tokens` means `TokenSlot::NoToken`. The functions `state_codes_at` and `state_tokens_at` read the tables with these defaults.
- `AccessState` holds the terms of access tokens and the status of sessions in two `BTreeMap` tables. A missing key means `TermsSlot::NoTerms` or `SessionStatus::UnknownSession`.
- The sum types of the rules are enums. The generated `match` expressions have no `_` arm, and the enums do not have `#[non_exhaustive]`. When the rules gain a value, a `match` without a `_` arm in the caller's code does not compile until the caller handles the new value.
- The crate forbids `unsafe` code.

### Functions

The functions generated from the rules take references as arguments and return new values. The functions do not change their arguments.

- `check_redirect` takes the OAuth version and the result of the `redirect_uri` comparison and returns a `RedirectCheck`.
- `check_client` takes the result of the client comparison, the kind of the client and the result of client authentication and returns a `ClientCheck`.
- `check_verifier` takes the OAuth version, the kind of the client, the presence of `code_challenge` and the result of the `code_verifier` comparison and returns a `VerifierCheck`.
- `check_issue` takes the OAuth version, the kind of the client, the presence of `code_challenge` and the presence of `nonce` and returns an `IssueCheck`.
- `decide` takes the facts about a request, including a `ClientCheck`, a `RedirectCheck` and a `VerifierCheck`, and returns a `Redemption`.
- `rule` takes a state and a command. `rule` returns a `Verdict`, which holds a reply and at most one event.
- `apply` takes a state and an event and returns a new state. Only `apply` returns `Err(TimeOverflow)`. `apply` returns this error when the clock would exceed `u64::MAX`.
- `initial` returns a state with the clock at zero and empty tables.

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

`scripts/observe-rust.sh` generates the Rust from two Lyren exports, `exchange.exp` and `standard.exp` in `codegen/testdata/`. `scripts/check-codegen.sh` confirms that these files match the exports of the Lyren checker. A change to `spec/` that changes the exports therefore also requires new files in `codegen/testdata/`.

`scripts/observe-rust.sh` writes the observation program and the proof modules from `generated/program/exchange.json`. Before that, the script confirms that the file matches the generator output and that the file [declares every public function](code-generation.md#declarations-in-json) of the generated Rust.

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

A change that requires a new `src/exchange.rs` can also require new [declarations in JSON](development.md#regenerating-the-declarations-in-json).

The commands write the output to a temporary file and then move the file. A direct redirection would empty the target file before the generator runs.

Regenerate on Linux x86_64:

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/generate.sh rust > generated/rust/src/exchange.rs.tmp &&
  mv generated/rust/src/exchange.rs.tmp generated/rust/src/exchange.rs
```

Regenerate on macOS with Docker:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/generate.sh rust > generated/rust/src/exchange.rs.tmp &&
  mv generated/rust/src/exchange.rs.tmp generated/rust/src/exchange.rs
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

On macOS, run the observation on the host and the check in Docker:

```sh
sh scripts/observe-rust.sh .work/rust
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-rust.sh .work/rust
```

The container mounts only the repository and Lyren, both read-only. The output directory must therefore be inside the repository, and you must pass a relative path.

`toolchain/docker.sh` stops the command after 170 seconds. On a slow machine, run the two parts of the check separately. The argument `correct` checks the generated Rust, and the argument `mutations` checks the broken versions:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-rust.sh .work/rust correct
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-rust.sh .work/rust mutations
```

## Limitations

- The checks compare `rule` and `apply` with `spec/` only on representative inputs. The checks do not guarantee agreement on all inputs.
- The checks do not measure whether the representative inputs run every branch of the Rust. For TypeScript, `codegen/coverage.test.ts` measures the branches.
- The checks trust `codegen/observe-rust.ts` and `codegen/proofs.ts`, which generate the observation program and the proof modules. The checks also trust the other files in `codegen/` that these two programs import, the declarations in `generated/program/exchange.json`, the representative inputs and `rustc`.
- The comparison of identifiers does not run in constant time.
- `apply` copies both tables in full for every event.
