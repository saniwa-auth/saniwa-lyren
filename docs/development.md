# Development

English | [日本語](ja/development.md)

This document explains the directory layout and how to run the checks. It also lists the files to change when you add a function to `spec/`.

## Layout

- `spec/`: authoritative state model and rules
- `proofs/`: theorems about the rules and concrete examples
- `runtime/`: hand-written decision and the program that prints its table
- `codegen/`: TypeScript generator, including its comparison programs, tests and unsupported examples
- `generated/`: generated TypeScript
- `conformance/`: proofs of agreement between the tables and `spec/`
- `mutations/`: patches that introduce errors, and counterexamples for the broken rules. The patches break the following:
  - the rules
  - the runtime decision
  - the rules written back by the generator
  - the generated TypeScript
- `scripts/`: check scripts and generation script
- `toolchain/`: pinned Lyren version with install and Docker scripts
- `docs/`: detailed documentation

## Pinned Lyren version

The checks use Lyren `nightly-2026-12-31.244`. `toolchain/lyren.lock` pins this version and the SHA-256 hash of its Linux x86_64 archive. `toolchain/install.sh` downloads the archive and verifies the hash before unpacking it.

## Checking the rules

Run the commands in this document from the repository root. See [Verification](verification.md) for what `scripts/check.sh` checks.

### Required tools

- Linux x86_64: `curl`, `git`, `sha256sum` and `tar`
- macOS: Docker, `curl`, `tar` and either `sha256sum` or `shasum`

### Install Lyren

```sh
sh toolchain/install.sh "$HOME/lyren"
```

### Check on Linux x86_64

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check.sh
```

### Check on macOS with Docker

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh
```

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

See [Code generation](code-generation.md) and [TypeScript code generation](code-generation-typescript.md) for what the checks verify.

### Type check and generator tests

You need Node.js 24 or later and pnpm. You do not need Lyren or Docker.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
```

### Check the generated TypeScript

Install Lyren as shown above. On Linux x86_64, you also need Node.js 24 or later and `git`. On macOS, the command uses the `node:24-bookworm` image.

Check on Linux x86_64:

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-codegen.sh
```

Check on macOS with Docker:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen.sh
```

## CI

GitHub Actions runs the following two jobs on every pull request and every push to `main`. `.github/workflows/ci.yml` defines them.

- `check`: installs Lyren and runs `scripts/check.sh`
- `codegen`: runs the type check and the generator tests with Node.js 24, then installs Lyren and runs `scripts/check-codegen.sh`

## Adding a function to `spec/`

To add a function that will be generated, change the files in the following order:

1. `spec/`: add the function.
2. `codegen/representation.ts`: add the declaration. A function from which generation starts goes in `generated`, and a function that it calls goes in `helpers`. See [Representation declarations](code-generation.md#representation-declarations).
3. `generated/typescript/exchange.ts`: [regenerate](code-generation-typescript.md#regeneration) the file.
4. `codegen/testdata/`: update the exports.
5. `codegen/cases.ts`: add comparison cases for the function.

Then run the checks for the rules and for code generation.

To obtain the exports on Linux x86_64, put `lyr` on `PATH` and pass an existing directory to `scripts/generate.sh`. The exports remain in that directory. Copy them to the following files:

- `representation_fields.exp`: `codegen/testdata/exchange.exp`
- `representation_base.exp`: `codegen/testdata/standard.exp`

`scripts/check-codegen.sh` confirms that the committed exports match the checker output.
