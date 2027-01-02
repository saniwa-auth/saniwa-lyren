# Development

English | [日本語](ja/development.md)

This document explains the directory layout and how to run the checks. It also lists the files to change when you add a function to `spec/`.

## Layout

- `spec/`: authoritative state model and rules
- `proofs/`: theorems about the rules and concrete examples
- `standards/`: declarations of how the repository treats the requirements of the standards, of design decisions and of the effects of choices, with propositions and proofs. See [Standards](standards.md)
- `codegen/`: the generator and the programs that check its output, with tests, unsupported examples and misuse examples. The generator is written in Lyren and is in `codegen/lyren/`
- `generated/`: generated TypeScript, the crate that contains the generated Rust and the package that contains the generated Blood
- `generated/program/`: JSON files of the declarations that the generator writes and the output check reads. See [Code generation](code-generation.md#declarations-in-json)
- `generated/standards/`: conformance tables generated from `standards/`
- `packages/`: hand-written parts of the Rust and npm packages, and the README and the example of the Blood package. See [Libraries](libraries.md)
- `conformance/`: proofs that the table of `decide` in the generated TypeScript agrees with `spec/`
- `plugins/`: model, requirements, theorem and examples for storage methods, and a mutation of the model. `plugins/rust/` holds the Rust contract, the PostgreSQL plugin and their mutations. `plugins/typescript/` holds the TypeScript contract, its conformance tests and the mutations of the demo's storage plugin. The demo verifies this plugin on workerd
- `mutations/`: patches that introduce errors, and counterexamples for the broken rules. See [Mutations](../mutations/README.md). The patches break the following:
  - the rules
  - the rules written back by the generator
  - the generated TypeScript
  - the generated Rust
  - the generated Blood
  - the declarations in `standards/` and the tables generated from them
- `declarations/`: JSON Schemas, examples and test data of the IdP and client declarations. See [Client definitions](client-definitions.md)
- `cli/`: the CLI `saniwa`, which checks client definitions
- `cli/declarations/`: the library crate that reads and judges the declarations for the CLI and the server
- `server/`: the library crate of the authorization server. No executable that you can start exists yet. See [Server design](server.md)
- `scripts/`: scripts for the checks, the generation and the packages
- `toolchain/`: pinned Lyren version with install and Docker scripts, and pinned Blood version with an install script
- `docs/`: detailed documentation
- `demo/`: OpenID Provider demo that compiles Lyren to Wasm and runs it on Cloudflare Workers. See [Demo](demo.md)

## Pinned Lyren version

The checks use Lyren `nightly-2027-01-02.1`. `toolchain/lyren.lock` pins this version and the SHA-256 hash of its Linux x86_64 archive. `toolchain/install.sh` downloads the archive and verifies the hash before unpacking it.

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

## Generating and checking code

`scripts/codegen.sh` generates the code and checks it. See [Code generation](code-generation.md), [TypeScript code generation](code-generation-typescript.md), [Rust code generation](code-generation-rust.md) and [Blood code generation](code-generation-blood.md) for what the checks verify.

```sh
sh scripts/codegen.sh
```

The script takes one optional argument. Without an argument, it runs `generate` and then `check`.

- `generate`: creates the output in a temporary directory. The script copies the output to `generated/` and `codegen/testdata/` only if every step succeeds.
- `check`: runs the tests with `node --test`, `scripts/check-codegen.sh`, `scripts/check-codegen-rules.sh` and `scripts/check-lyren-generator.sh`. If Cargo is available, it also runs `scripts/observe-rust.sh` and `scripts/check-rust.sh`. Otherwise, it reports that CI checks the Rust. `check` does not run the [Blood comparison checks](code-generation-blood.md#comparison-checks).

Use `generate` to update the files after you change `spec/` or the generator. Use `check` to check the files without regenerating them.

### Lyren on Linux and in Docker

Install Lyren as shown in [Check the proofs](../README.md#check-the-proofs).

If `lyr` is on `PATH`, the script runs it directly. On Linux x86_64, run:

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/codegen.sh
```

Otherwise, the script runs Lyren in Docker with `toolchain/docker.sh` and reads the directory of Lyren from `LYREN_DIST`. On macOS, run:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh scripts/codegen.sh
```

With Docker, the script behaves as follows:

- It splits the work into several runs, because `toolchain/docker.sh` stops a run after 170 seconds.
- It splits each of `correct` and `mutations` of `scripts/check-codegen-rules.sh` and `scripts/check-rust.sh` into eight shards, and runs each shard in a separate container. It stops at the first shard that fails.
- It runs only one container at a time.
- It uses the `node:24-bookworm` image. `LYREN_IMAGE` selects another image.

If there is neither `lyr` nor `LYREN_DIST`, the script explains how to set each of them and exits with status 2.

`generate` does not need Node.js. When `lyr` is on `PATH`, `check` needs Node.js 24 or later and `git`. When Cargo is available, `check` needs Node.js 24 or later on the host even with Docker, because `scripts/observe-rust.sh` runs on the host.

### Generated files

`generate` writes the following files:

- `generated/typescript/exchange.ts`
- `generated/rust/src/exchange.rs`
- `generated/blood/exchange.blood`
- `generated/program/exchange.json`, `redemption.json` and `issue.json`
- `codegen/testdata/exchange.exp`: the export of `representation_fields.lyr`
- `codegen/testdata/standard.exp`: the export of `representation_base.lyr`
- `codegen/testdata/redemption.exp`: the export of `spec/redemption.lyr`

`codegen/testdata/mixed.exp` is the export of `mixed.lyr` in the same directory. Only the checks of the generator use it, and a change of `spec/` does not affect it.

### Type check and tests

`sh scripts/codegen.sh check` does not run the type check. To run the type check and the tests, you need Node.js 24 or later and pnpm. You do not need Lyren or Docker.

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
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-codegen-rules.sh
```

Check on macOS with Docker:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen.sh
```

`toolchain/docker.sh` stops a command after 170 seconds. Each part of `scripts/check-codegen-rules.sh` takes longer than that, so run it on Linux x86_64, let CI run it, or split a part into shards. The second argument `I/N` checks every Nth module or patch from the Ith one:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen-rules.sh correct 1/8
```

The command above checks only the first of eight shards of `correct`. On macOS with Docker, `sh scripts/codegen.sh check` runs every shard of `correct` and `mutations`, one at a time.

### Check the generated Rust

`scripts/check-codegen.sh` also confirms the following:

- `generated/rust/src/exchange.rs` is identical to the generator output.
- The three exports in `codegen/testdata/` that `generate` writes are identical to the new exports.
- The three JSON files in `generated/program/` are identical to the generator output.

See [Rust code generation](code-generation-rust.md#commands) for the commands that check the generated Rust.

### Check the generated Blood

`scripts/check-codegen.sh` also confirms that `generated/blood/exchange.blood` is identical to the generator output. See [Blood code generation](code-generation-blood.md#commands) for the commands that check the generated Blood.

## Checking the generator

`scripts/check-lyren-generator.sh` checks the generator in `codegen/lyren/` with the inputs and expected results in `codegen/lyren/fixture/`. The checks cover the outputs and the error messages for refused inputs.

The `blood` part compares the results of the generator with the following:

- `codegen/lyren/fixture/expected/fixture.blood`, the expected output for the fixture
- the 25 cases in `codegen/lyren/fixture/expected/emit/blood.tsv` and `codegen/lyren/fixture/expected/emit/blood/`. The generator must write Blood in 4 cases and must refuse the input in 21 cases. For a refused input, the part compares the whole error message

The first 22 cases record the inputs and results of the tests of an earlier Blood generator in TypeScript. The `blood` part does not compare `generated/blood/exchange.blood`, and only `scripts/check-codegen.sh` compares that file.

The script takes the names of the parts to check. Without arguments, it checks every part. Docker needs several runs when all parts together take longer than 170 seconds.

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-lyren-generator.sh lower lower-cases
```

The files in the repository are the authoritative expected results. Most of them are in `codegen/lyren/fixture/expected/`, and the expected TypeScript for `mixed.exp` is `codegen/testdata/mixed.ts`. No script writes these files. When a change of the generator makes a check fail, update them as follows:

1. Read the difference that the failed check reports. For an output, the check names the expected file, and `cmp` reports the first position that differs. For a refused input, the check prints the expected message and the actual message.
2. Confirm that you intended the change.
3. Edit the expected file. An expected error message is in a table in `codegen/lyren/fixture/expected/` or in the check script.

## Checking the standards

`scripts/check-standards.sh` checks the declarations, the propositions and the proofs in `standards/`, and the conformance tables. See [Standards](standards.md#what-the-check-confirms) for what it confirms. The last step of [Adding a requirement](standards.md#adding-a-requirement) shows the commands that run it.

## Checking plugins

See [Plugin verification](plugin-verification.md#commands) for the commands that run `scripts/check-plugins.sh`. The [Rust contract](plugin-verification.md#rust-contract) section explains `scripts/check-plugins-rust.sh`. The [TypeScript contract](plugin-verification.md#typescript-contract) section explains `scripts/check-plugins-typescript.sh`. The same section explains the verification of the demo's storage plugin on workerd and the mutation check in `demo/scripts/check-plugin-mutations.sh`.

## Checking the CLI

`scripts/check-cli.sh` checks the CLI in `cli/` and its library crate. The script needs rustup and Cargo. The script does not need Lyren.

```sh
sh scripts/check-cli.sh
```

## Checking the server

`scripts/check-server.sh` creates test certificates with OpenSSL and starts PostgreSQL 16 with Docker. The script then runs Clippy and the tests of the library crate in `server/`. The script needs rustup, Cargo, OpenSSL and Docker. The build of aws-lc-rs needs a C compiler.

```sh
sh scripts/check-server.sh
```

## CI

GitHub Actions runs the following fifteen jobs on every pull request and every push to `main`. `.github/workflows/ci.yml` defines them.

- `check`: installs Lyren and runs `scripts/check.sh` and `scripts/check-standards.sh`
- `codegen`: runs the type check and the tests with Node.js 24, then installs Lyren and runs `scripts/check-codegen.sh`
- `codegen-rules`: installs Node.js 24 and Lyren and runs `scripts/check-codegen-rules.sh`. The job runs `correct` in three shards and `mutations` in three shards
- `codegen-lyren`: installs Lyren and runs each part of `scripts/check-lyren-generator.sh` in a separate run of the job
- `codegen-rust`: runs Clippy and the tests of the Rust crate
- `codegen-rust-rules`: runs `scripts/observe-rust.sh` with Node.js 24, then installs Lyren and runs `scripts/check-rust.sh`. The job runs `correct` in three shards and `mutations` in six shards
- `demo`: installs the dependencies in `demo/` with Node.js 24 and installs Lyren, then builds, type checks and tests the demo, including a test on workerd. The build verifies the storage plugin on workerd. The job then runs the mutation check in `demo/scripts/check-plugin-mutations.sh` and checks the deployment settings with `pnpm check:deploy`
- `plugins`: installs Lyren and runs `scripts/check-plugins.sh`
- `codegen-blood`: installs Blood, then runs `blood check`, `blood lint` and the tests of the Blood package in the dev and release profiles. It runs `scripts/check-blood-package.sh`, which fetches the package from a local Git tag
- `codegen-blood-rules`: installs Blood, runs `scripts/observe-blood.sh` with Node.js 24, then installs Lyren and runs `scripts/check-blood.sh`. The job runs `correct` in three shards and `mutations` in six shards
- `plugins-typescript`: installs Node.js 24 and the dependencies, then runs the type check and `scripts/check-plugins-typescript.sh`
- `plugins-rust`: installs Rust and Kani, starts PostgreSQL and runs `scripts/check-plugins-rust.sh`
- `packages`: installs the dependencies with Node.js 24 and installs Rust, reads the published versions with `scripts/check-published.ts`, then runs `scripts/build-packages.sh` and `scripts/check-packages.sh`. In a run for a release, it also keeps the checked packages for `publish.yml`
- `cli`: installs Rust and runs `scripts/check-cli.sh`
- `server`: installs Rust and runs `scripts/check-server.sh`, which starts PostgreSQL 16 with Docker

`.github/workflows/publish.yml` publishes the libraries after a person publishes a GitHub Release and approves the publication. See [Libraries](libraries.md#publishing).

## Adding a function to `spec/`

Every new function needs the following two steps:

1. `spec/`: add the function. The generator generates every public function and constant of `spec/`, except the primitives and the expanded functions.
2. `generated/` and `codegen/testdata/`: run `sh scripts/codegen.sh generate`. The command writes the [generated files](#generated-files).

The following changes are needed only under the stated conditions. Change `codegen/lyren/representation.lyr` before you run `generate`. See [Representation declarations](code-generation.md#representation-declarations).

- A numeric field or a table field has a new name: declare its kind in `number_meanings` or `key_meanings`.
- A constructor of a sum type holds a number: declare its kind in `constructor_meanings`.
- A record with a table has no initial constant: declare the value for missing keys of the table in `empty_values`.
- A function has numeric parameters: declare their kinds in `measured_functions`.
- A function is to be expanded into its callers, such as `judge`: add it to `expanded_functions` in `codegen/lyren/representation.lyr` and to `EXPANDED` in `codegen/inventory.ts`. The generator and the check each have their own list.
- You add a new kind of identifier or number: also add a line to `NUMBERS` in `codegen/samples.ts`. The generator in `codegen/lyren/` and the check programs in `codegen/` list the kinds in several more places. For an identifier, one of them is `identifiers_of` in `codegen/lyren/blood.lyr`. Search for an existing kind, such as `session_id`, to find them. A new kind of identifier also needs examples in `codegen/misuse/`, which `scripts/observe-rust.sh` and `scripts/observe-blood.sh` list.
- The [representative inputs](code-generation.md#representative-inputs) do not reach a branch, or you want to detect more errors: write inputs in `codegen/cases.ts`. `codegen/coverage.test.ts` reports the branches that the inputs do not run in TypeScript.
- The hand-written inputs in `codegen/cases.ts` no longer match a type: update them. This happens when a record that they build gets a field, unless the type of the field is a sum type whose constructors have no arguments. This also happens when a sum type that they list gets a constructor.
- A record that `generated/blood/exchange_tests.blood` builds gets a field: update the record literals in that file. The file is written by hand, and the comparison checks do not compile it.
- A patch in `mutations/` no longer applies: recreate it. The check scripts apply the patches in `mutations/typescript/`, `mutations/rust/` and `mutations/blood/` to the new generated code with `git apply`. If you change lines in `spec/` near the target of a patch in `mutations/spec/`, confirm that the patch still applies. `scripts/check.sh` stops when such a patch does not apply.
- A mutation in `mutations/readback/` no longer applies: update its file. `scripts/check-codegen.sh` stops when the named declaration or the expression is not found exactly once. A change of the numbers of the bound variables needs no update.

If the generator does not handle the form of the new rule, `generate` reports an error and does not change the repository. In that case, change the generator before you run `generate` again:

- `codegen/lyren/lower_*.lyr` and `restore.lyr`: extend the conversion from the export into the intermediate representation
- `codegen/lyren/ir.lyr`, `program_text.lyr` and `program_read.lyr`: change these files if the intermediate representation needs a new form
- `codegen/lyren/rust*.lyr`, `blood*.lyr`, `typescript.lyr`, `program_json.lyr` and `readback.lyr`: extend the outputs
- `codegen/lyren/fixture/`: add a check for the new form

A function that you add to `spec/redemption.lyr` or `spec/issue.lyr` also requires the following updates:

- the comparison targets in `scripts/check-codegen.sh`
- the proof of the comparison, such as `codegen/agrees_check_redirect.lyr`. A new proof file alone is not checked. Add to `scripts/check-codegen.sh` a line that copies the file and a line that runs `lyr check` on it. The check passes even if you forget these lines
- the expected values in `codegen/table.test.ts`, for a function in `spec/redemption.lyr`
- `codegen/lyren/fixture/expected/lower/`, for a function in `spec/redemption.lyr`. Update `the_redemption_export_in_declaration_order.txt` and the rows of `cases.tsv` that rewrite lines of `redemption.exp`, because the change can move these lines
- the line numbers and lines of `redemption.exp` that the `export` part of `scripts/check-lyren-generator.sh` names, for a function in `spec/redemption.lyr`

The generator reads every `.lyr` file in `spec/`, so you do not list a new module in the generator. Note the following points when you add a module:

- The generator refuses the module names `representation_fields`, `representation_base` and `readback`.
- The generator refuses a module that declares no public name.
- `generate` writes a separate JSON file only for `spec/redemption.lyr` and `spec/issue.lyr`.

Then run `sh scripts/codegen.sh check`, [`scripts/check.sh`](../README.md#check-the-proofs), `pnpm typecheck`, the [Blood comparison checks](code-generation-blood.md#comparison-checks) and the [Blood package checks](code-generation-blood.md#package-checks). If Cargo is not available, CI runs the [Rust comparison checks](code-generation-rust.md#comparison-checks).
