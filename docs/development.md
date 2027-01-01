# Development

English | [日本語](ja/development.md)

This document explains the directory layout and how to run the checks. It also lists the files to change when you add a function to `spec/`.

## Layout

- `spec/`: authoritative state model and rules
- `proofs/`: theorems about the rules and concrete examples
- `runtime/`: hand-written decision and the program that prints its table
- `codegen/`: TypeScript and Rust generators, including their comparison programs, tests, unsupported examples and misuse examples
- `generated/`: generated TypeScript and the crate that contains the generated Rust
- `conformance/`: proofs of agreement between the tables and `spec/`
- `plugins/`: model, requirements, theorem and examples for storage methods, and a mutation of the model
- `mutations/`: patches that introduce errors, and counterexamples for the broken rules. The patches break the following:
  - the rules
  - the runtime decision
  - the rules written back by the generator
  - the generated TypeScript
  - the generated Rust
- `scripts/`: check scripts and generation script
- `toolchain/`: pinned Lyren version with install and Docker scripts
- `docs/`: detailed documentation
- `demo/`: OpenID Provider demo that compiles Lyren to Wasm and runs it on Cloudflare Workers

## Pinned Lyren version

The checks use Lyren `nightly-2026-12-31.244`. `toolchain/lyren.lock` pins this version and the SHA-256 hash of its Linux x86_64 archive. `toolchain/install.sh` downloads the archive and verifies the hash before unpacking it.

## Checking the rules

Run the commands in this document from the repository root. The [Check the proofs](../README.md#check-the-proofs) section of the README lists the required tools and the commands that install Lyren and run `scripts/check.sh`. See [Verification](verification.md) for what `scripts/check.sh` checks.

## Container restrictions and environment variables

Without arguments, `toolchain/docker.sh` runs `scripts/check.sh`. With arguments, it runs them as a command.

The container has the following restrictions:

- platform `linux/amd64`
- no network access
- the repository and Lyren mounted read-only
- 1 CPU
- 2 GB of memory
- a time limit of 170 seconds
- all Linux capabilities dropped
- no new privileges

The script reads the following environment variables:

- `LYREN_DIST`: the directory of the unpacked Lyren. Required
- `LYREN_IMAGE`: the container image. The default is `buildpack-deps:bookworm-scm`
- `LYREN_CONTAINER`: the container name. The default is `saniwa-lyren-check`

## Checking code generation

See [Code generation](code-generation.md), [TypeScript code generation](code-generation-typescript.md) and [Rust code generation](code-generation-rust.md) for what the checks verify.

### Type check and generator tests

You need Node.js 24 or later and pnpm. You do not need Lyren or Docker.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
```

### Check the generated TypeScript

Install Lyren as shown in [Check the proofs](../README.md#check-the-proofs). On Linux x86_64, you also need Node.js 24 or later and `git`. On macOS, the command uses the `node:24-bookworm` image.

Check on Linux x86_64:

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-codegen.sh
```

Check on macOS with Docker:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen.sh
```

### Check the generated Rust

`scripts/check-codegen.sh` also confirms the following:

- `generated/rust/src/exchange.rs` is identical to the generator output.
- The exports in `codegen/testdata/` match the checker output.

See [Rust code generation](code-generation-rust.md#commands) for the commands that check the generated Rust.

## Checking plugins

See [Plugin verification](plugin-verification.md#commands) for the commands that run `scripts/check-plugins.sh`.

## CI

GitHub Actions runs the following five jobs on every pull request and every push to `main`. `.github/workflows/ci.yml` defines them.

- `check`: installs Lyren and runs `scripts/check.sh`
- `codegen`: runs the type check and the generator tests with Node.js 24, then installs Lyren and runs `scripts/check-codegen.sh`
- `codegen-rust`: runs Clippy and the tests of the Rust crate, runs `scripts/observe-rust.sh` with Node.js 24, then installs Lyren and runs `scripts/check-rust.sh`
- `demo`: installs the dependencies in `demo/` with Node.js 24 and installs Lyren, then builds, type checks and tests the demo, including a test on workerd
- `plugins`: installs Lyren and runs `scripts/check-plugins.sh`

## Adding a function to `spec/`

To add a function that will be generated, change the files in the following order:

1. `spec/`: add the function.
2. `codegen/representation.ts`: add the declaration. A function from which generation starts goes in `generated`, and a function that it calls goes in `helpers`. See [Representation declarations](code-generation.md#representation-declarations).
3. `generated/typescript/exchange.ts`: [regenerate](code-generation-typescript.md#regeneration) the file.
4. `generated/rust/src/exchange.rs`: [regenerate](code-generation-rust.md#regeneration) the file with the output of `sh scripts/generate.sh rust`.
5. `codegen/testdata/`: update the exports.
6. `codegen/cases.ts`: add comparison cases for the function. The TypeScript checks and the Rust checks share these cases.
7. `codegen/main.test.ts`: update the number of proofs that the test expects.
8. `codegen/representation.test.ts`: add the function to the list of function names that the test expects.

Then run the checks for the rules and for code generation. The checks for code generation include the [Rust comparison checks](code-generation-rust.md#comparison-checks).

`scripts/generate.sh` writes the generated code to standard output. It takes two optional arguments in this order:

- `typescript` or `rust`: the language to generate. The default is `typescript`.
- a working directory: the script writes the exports there. Without this argument, the script uses a temporary directory and deletes it on exit.

With the scripts in this repository, you can obtain the exports only on Linux x86_64. `toolchain/docker.sh` mounts the repository read-only and removes the container after the command. The exports therefore do not remain on your macOS machine.

To obtain the exports, put `lyr` on `PATH` and pass an existing directory to `scripts/generate.sh`. The exports remain in that directory. Copy them to the following files:

- `representation_fields.exp`: `codegen/testdata/exchange.exp`
- `representation_base.exp`: `codegen/testdata/standard.exp`

`scripts/check-codegen.sh` confirms that the committed exports match the checker output.
