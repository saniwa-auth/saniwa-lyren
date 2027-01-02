# Development

English | [日本語](ja/development.md)

This document explains the directory layout and how to run the checks. It also lists the files to change when you add a function to `spec/`.

## Layout

- `spec/`: authoritative state model and rules
- `proofs/`: theorems about the rules and concrete examples
- `standards/`: declarations of how the repository treats the requirements of the standards, of design decisions and of the effects of choices, with propositions and proofs. See [Standards](standards.md)
- `codegen/`: TypeScript and Rust generators, including their comparison programs, tests, unsupported examples and misuse examples. The directory also contains the comparison program and the misuse examples of Blood. `codegen/lyren/` holds the generator written in Lyren, which writes the Blood in `generated/blood/`
- `generated/`: generated TypeScript, the crate that contains the generated Rust and the package that contains the generated Blood
- `generated/program/`: JSON files of the declarations that the generator writes and the output check reads. See [Code generation](code-generation.md#declarations-in-json)
- `generated/standards/`: conformance tables generated from `standards/`
- `conformance/`: proofs that the table of `decide` in the generated TypeScript agrees with `spec/`
- `plugins/`: model, requirements, theorem and examples for storage methods, and a mutation of the model. `plugins/rust/` holds the Rust contract, the PostgreSQL plugin and their mutations
- `mutations/`: patches that introduce errors, and counterexamples for the broken rules. See [Mutations](../mutations/README.md). The patches break the following:
  - the rules
  - the rules written back by the generator
  - the generated TypeScript
  - the generated Rust
  - the generated Blood
  - the declarations in `standards/` and the tables generated from them
- `scripts/`: check scripts and generation script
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

## Checking code generation

See [Code generation](code-generation.md), [TypeScript code generation](code-generation-typescript.md), [Rust code generation](code-generation-rust.md) and [Blood code generation](code-generation-blood.md) for what the checks verify.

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
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-codegen-rules.sh
```

Check on macOS with Docker:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen.sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen-rules.sh correct
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen-rules.sh mutations
```

The commands for Docker run the two parts of `scripts/check-codegen-rules.sh` separately. `toolchain/docker.sh` stops a command after 170 seconds.

### Check the generated Rust

`scripts/check-codegen.sh` also confirms the following:

- `generated/rust/src/exchange.rs` is identical to the generator output.
- `generated/blood/exchange.blood` is identical to the output of the generator in Lyren.
- `codegen/testdata/exchange.exp` and `codegen/testdata/standard.exp` match the checker output.
- The three JSON files in `generated/program/` are identical to the generator output.

See [Rust code generation](code-generation-rust.md#commands) for the commands that check the generated Rust.

### Check the generated Blood

See [Blood code generation](code-generation-blood.md#commands) for the commands that check the generated Blood.

## Checking the generator in Lyren

`codegen/lyren/` holds a version of the generator that is written in Lyren. The generator in TypeScript still writes the TypeScript and Rust files in `generated/`. The generator in Lyren writes `generated/blood/exchange.blood`, and the generator in TypeScript has no Blood output. In every part except `blood`, `scripts/check-lyren-generator.sh` checks that the version in Lyren gives the same results as the generator in TypeScript, including the error messages for refused inputs.

The `blood` part compares the results of the generator in Lyren with the following:

- `codegen/lyren/fixture/expected/fixture.blood`, the expected output for the fixture
- `generated/blood/exchange.blood`
- the 22 cases in `codegen/lyren/fixture/expected/blood/`. The generator must write Blood in 3 cases and must refuse the input in 19 cases. For a refused input, the part compares the whole error message

The script takes the names of the parts to check. Without arguments, it checks every part. Docker needs several runs when all parts together take longer than 170 seconds.

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-lyren-generator.sh lower lower-cases
```

The generator in TypeScript writes the expected results in `codegen/lyren/fixture/expected/`, except `fixture.blood` and `blood/`. Write them again with Node.js 24 after you change `codegen/testdata/`, the tests of the generator or the generator itself. When you change `codegen/representation.ts`, make the same change in `codegen/lyren/representation.lyr`.

```sh
node codegen/lyren/fixture/expected.mjs
node codegen/lyren/fixture/lower_expected.mjs
```

`blood/` records the inputs and results of the tests of an earlier Blood generator in TypeScript. `expected.mjs` and `lower_expected.mjs` cannot regenerate `fixture.blood` or `blood/`. When you intentionally change how the generator writes Blood, also update these expected results by hand.

## Checking the standards

`scripts/check-standards.sh` checks the declarations, the propositions and the proofs in `standards/`, and the conformance tables. See [Standards](standards.md#what-the-check-confirms) for what it confirms. The last step of [Adding a requirement](standards.md#adding-a-requirement) shows the commands that run it.

## Checking plugins

See [Plugin verification](plugin-verification.md#commands) for the commands that run `scripts/check-plugins.sh`. The [Rust contract](plugin-verification.md#rust-contract) section explains `scripts/check-plugins-rust.sh`.

## CI

GitHub Actions runs the following eight jobs on every pull request and every push to `main`. `.github/workflows/ci.yml` defines them.

- `check`: installs Lyren and runs `scripts/check.sh` and `scripts/check-standards.sh`
- `codegen`: runs the type check and the generator tests with Node.js 24, then installs Lyren and runs `scripts/check-codegen.sh` and `scripts/check-codegen-rules.sh`
- `codegen-lyren`: installs Lyren and runs each part of `scripts/check-lyren-generator.sh` in a separate run of the job
- `codegen-rust`: runs Clippy and the tests of the Rust crate, runs `scripts/observe-rust.sh` with Node.js 24, then installs Lyren and runs `scripts/check-rust.sh`
- `demo`: installs the dependencies in `demo/` with Node.js 24 and installs Lyren, then builds, type checks and tests the demo, including a test on workerd. It then checks the deployment settings with `pnpm check:deploy`
- `plugins`: installs Lyren and runs `scripts/check-plugins.sh`
- `codegen-blood`: installs Blood, then runs `blood check`, `blood lint` and the tests of the Blood package in the dev and release profiles. It runs `scripts/observe-blood.sh` with Node.js 24, then installs Lyren and runs `scripts/check-blood.sh`
- `plugins-rust`: installs Rust and Kani, starts PostgreSQL and runs `scripts/check-plugins-rust.sh`

## Adding a function to `spec/`

To add a function that will be generated, change the files in the following order:

1. `spec/`: add the function.
2. `codegen/representation.ts`: add the declaration. A function from which generation starts goes in `generated`, and a function that it calls goes in `helpers`. See [Representation declarations](code-generation.md#representation-declarations).
3. `generated/typescript/exchange.ts`: [regenerate](code-generation-typescript.md#regeneration) the file.
4. `generated/rust/src/exchange.rs`: [regenerate](code-generation-rust.md#regeneration) the file with the output of `sh scripts/generate.sh rust`.
5. `generated/blood/exchange.blood`: [regenerate](code-generation-blood.md#regeneration) the file with the output of `sh scripts/generate.sh blood`. The generator in Lyren reads its declarations from `codegen/lyren/representation.lyr`, so make the change of step 2 in that file first.
6. `mutations/typescript/`, `mutations/rust/`, `mutations/blood/` and `mutations/readback/`: confirm that every patch still applies to the new generated code. Recreate a patch that no longer applies. The check scripts apply the patches with `git apply`, so such a patch makes a check fail. If you change lines in `spec/` near the target of a patch in `mutations/spec/`, also confirm that the patch still applies. `scripts/check.sh` stops when such a patch does not apply.
7. `codegen/testdata/`: [update the exports](#updating-the-exports).
8. `generated/program/`: [regenerate](#regenerating-the-declarations-in-json) the JSON files.
9. `codegen/cases.ts`: add comparison cases for the function. The TypeScript checks, the Rust checks and the Blood checks share these cases.
10. `codegen/main.test.ts`: update the number of proofs that the test expects.
11. `codegen/representation.test.ts`: add the function to the list of function names that the test expects.

Steps 9 to 11 apply only when the function appears in the generated code as its own function. A function that is expanded into its callers, such as `judge`, needs none of these steps.

A function that you add to `spec/redemption.lyr` or `spec/issue.lyr` also requires the following updates:

- the comparison targets in `scripts/check-codegen.sh`
- the proof of the comparison, such as `codegen/agrees_check_redirect.lyr`. A new proof file alone is not checked. Add to `scripts/check-codegen.sh` a line that copies the file and a line that runs `lyr check` on it. The check passes even if you forget these lines
- `codegen/testdata/redemption.exp`, for a function in `spec/redemption.lyr`
- `generated/program/issue.json`. For a function in `spec/redemption.lyr`, also `generated/program/redemption.json`
- the expected values in `codegen/table.test.ts`, `codegen/export.test.ts` and `codegen/lower.test.ts`, for a function in `spec/redemption.lyr`

No check compares `redemption.exp` with the checker output directly. `pnpm test` compares `redemption.json` with the generator output from `redemption.exp`, and `scripts/check-codegen.sh` compares `redemption.json` with the generator output from a new export. These two checks therefore detect an outdated `redemption.exp` only when the difference changes the JSON.

Then run the checks for the rules and for code generation. The checks for code generation include the [Rust comparison checks](code-generation-rust.md#comparison-checks) and the [Blood comparison checks](code-generation-blood.md#comparison-checks).

`scripts/generate.sh` writes the generated code to standard output. It takes two optional arguments in this order:

- `typescript`, `rust` or `blood`: the language to generate. The default is `typescript`.
- a working directory: the script writes the exports there. Without this argument, the script uses a temporary directory and deletes it on exit.

### Updating the exports

`codegen/testdata/` holds three exports of the rules:

- `exchange.exp`: a copy of `representation_fields.exp`
- `standard.exp`: a copy of `representation_base.exp`
- `redemption.exp`: the export of `spec/redemption.lyr`

`mixed.exp` is the export of `mixed.lyr` in the same directory. Only the generator tests use it, and a change of `spec/` does not affect it.

On Linux x86_64, put `lyr` on `PATH` and pass an existing directory to `scripts/generate.sh`. The first two exports remain in that directory. For `redemption.exp`, copy `spec/*.lyr` into a temporary directory and run `lyr check --dependent --export r.exp redemption.lyr` there.

Then copy the exports to the following files:

- `representation_fields.exp`: `codegen/testdata/exchange.exp`
- `representation_base.exp`: `codegen/testdata/standard.exp`
- `r.exp`: `codegen/testdata/redemption.exp`

On macOS, run the following commands. The container mounts the repository read-only, so each command writes the export to standard output:

```sh
mkdir -p .work/export && LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh -c 'd=$(mktemp -d) && sh scripts/generate.sh "$d" >/dev/null && cat "$d/representation_fields.exp"' > .work/export/exchange.exp && mv .work/export/exchange.exp codegen/testdata/exchange.exp
mkdir -p .work/export && LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh -c 'd=$(mktemp -d) && sh scripts/generate.sh "$d" >/dev/null && cat "$d/representation_base.exp"' > .work/export/standard.exp && mv .work/export/standard.exp codegen/testdata/standard.exp
mkdir -p .work/export && LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh -c 'd=$(mktemp -d) && cp spec/*.lyr "$d" && cd "$d" && lyr check --dependent --export r.exp redemption.lyr >&2 && cat r.exp' > .work/export/redemption.exp && mv .work/export/redemption.exp codegen/testdata/redemption.exp
```

### Regenerating the declarations in JSON

A change to `spec/` or `codegen/representation.ts` can change the JSON files in `generated/program/`. The commands write each output to a temporary file and then move the file.

The generator creates `exchange.json` and `redemption.json` from the exports in `codegen/testdata/`, so [update the exports](#updating-the-exports) first. These commands need Node.js 24 or later and do not need Lyren:

```sh
mkdir -p .work/program &&
  cp codegen/testdata/exchange.exp .work/program/representation_fields.exp &&
  cp codegen/testdata/standard.exp .work/program/representation_base.exp &&
  node codegen/main.ts program spec .work/program > generated/program/exchange.json.tmp &&
  mv generated/program/exchange.json.tmp generated/program/exchange.json
node codegen/main.ts standalone codegen/testdata/redemption.exp > generated/program/redemption.json.tmp &&
  mv generated/program/redemption.json.tmp generated/program/redemption.json
```

`codegen/testdata/` has no export of `spec/issue.lyr`. To create `issue.json`, export the module with Lyren and pass the export to the generator.

On Linux x86_64:

```sh
mkdir -p .work/export && cp spec/*.lyr .work/export/ &&
  (cd .work/export && PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" lyr check --dependent --export issue.exp issue.lyr) &&
  node codegen/main.ts standalone .work/export/issue.exp > generated/program/issue.json.tmp &&
  mv generated/program/issue.json.tmp generated/program/issue.json
```

On macOS with Docker:

```sh
mkdir -p .work/export &&
  LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh -c 'd=$(mktemp -d) && cp spec/*.lyr "$d" && cd "$d" && lyr check --dependent --export issue.exp issue.lyr >&2 && cat issue.exp' > .work/export/issue.exp &&
  node codegen/main.ts standalone .work/export/issue.exp > generated/program/issue.json.tmp &&
  mv generated/program/issue.json.tmp generated/program/issue.json
```
