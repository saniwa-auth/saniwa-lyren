# Libraries

English | [日本語](ja/libraries.md)

## Overview

The libraries let a program use the Rust, TypeScript and Blood that the project generates from the rules in `spec/`. **The libraries have not been published yet**, so you cannot install them.

There is one package for each language:

- Rust: `saniwa-oauth` on crates.io
- TypeScript: `@saniwa-auth/oauth` on npm
- Blood: `saniwa_oauth` in `generated/blood/`. Blood has no central registry, so users refer to a tag of this Git repository

The public API consists of the following:

- `initial`, `rule` and `apply` for authorization codes
- `initial_access`, `grant_access`, `apply_grant` and `judge_access` for access tokens. The TypeScript names are in camel case, such as `judgeAccess`
- the creation of identifiers, times and durations
- the functions that read the tables of the states
- the types
- `RULES_DIGEST`, except in Blood. The Git tag identifies the rules of the Blood library

The Rust and TypeScript libraries do not make the individual decision functions public, such as `check_redirect`, `decide` and `decide_access`. Public decision functions would add to what the project has to keep compatible after publication. Blood has no way to hide such a function from users and keep it available to the checks in another package. The [README of the Blood library](../packages/blood/README.md#public-api) therefore lists the functions that are part of the public API.

## What the libraries do not guarantee

- The proofs cover the Lyren rules, not the generated code. Checks compare the generated functions with the rules on representative inputs only.
- The libraries do not handle HTTP, authorization requests, sign-in, ID tokens or refresh tokens. They do not define how a session starts or ends.
- The libraries do not store anything. The state lives in memory, and the libraries do not make concurrent requests safe.

The program that calls a library is the host. The host is responsible for the following:

- Authenticate the client, and compare `redirect_uri` and `code_verifier` with the values of the authorization request.
- Create codes and tokens that an attacker cannot guess, and never use a value twice.
- Supply the expiry time of each code and keep the clock of the state up to date.
- Mark a code as used with an atomic conditional update, so that two requests cannot exchange the same code. See [Plugin verification](plugin-verification.md).
- Record the session and the expiry time of each access token with `grant_access` and `apply_grant`. Supply the longest lifetime that the host allows and the status of each session. See [Access tokens](rules.md#access-tokens).
- Call `judge_access` each time a token is used, and refuse the token unless the reply is `access_accepted`.

[Limitations](limitations.md) has the full list. The [host section of Rules](rules.md#host) describes the host and the values that the host supplies.

## Versions

The libraries for all languages share one version, and the same version contains the same rules.

In `0.y.z`, the project increases `y` for an incompatible change. The following changes are incompatible:

- A change of a decision for the same input, even if the types stay the same. This includes security fixes.
- A new value of an enum or a union.

The cost is that an automatic update within `0.y` does not deliver a security fix to users. The project therefore yanks the versions without the fix on crates.io and deprecates them on npm. The [package guide of Blood](https://github.com/anomalyco/blood/blob/v0.0.30/docs/guide/packages.md) describes no way to withdraw a version that is a Git tag, so the changelog is the only notice for Blood users.

The [changelog](../packages/CHANGELOG.md) lists the inputs whose decision changes and the requirement that is the reason.

`RULES_DIGEST` is a value calculated from the SHA-256 digests of the files in `spec/`. Two packages with the same value were generated from the same rule sources. A change of only a comment also changes the value. The following command does the same calculation as `scripts/build-packages.sh`:

```sh
(cd spec && LC_ALL=C shasum -a 256 ./*.lyr | shasum -a 256)
```

`RULES_DIGEST` is `sha256:` followed by the hexadecimal value that the command prints.

## How the packages are built and checked

### Rust and TypeScript

`packages/` holds only the hand-written parts of the packages. It holds no copy of the generated code. `scripts/build-packages.sh` copies the generated code from `generated/` and builds the packages.

The `packages` job in CI builds the packages and runs `scripts/check-packages.sh`. The job checks the following:

- The list of files in each package is the expected one.
- The generated code in each package is byte-for-byte identical to the code in `generated/`.
- The JavaScript in the npm package gives the same results as the generated TypeScript on representative inputs.
- The usage examples run against the packaged libraries.
- `cargo publish --dry-run` succeeds.

For npm, the job goes as far as `npm pack`. The JavaScript is the output of a pinned version of the TypeScript compiler, not the output of the generator. The checks do not guarantee that it agrees with the generated TypeScript on all inputs.

To build and check the packages locally, you need Node.js 24 or later and pnpm:

```sh
pnpm install --frozen-lockfile
sh scripts/build-packages.sh .work/packages
sh scripts/check-packages.sh .work/packages
```

The output directory of `scripts/build-packages.sh` must be empty or not exist yet. To handle only one package, add `rust` or `typescript` at the end of both script commands. For the Rust package, you also need rustup, Cargo and a connection to crates.io.

### Blood

Users fetch the directory `generated/blood/` itself, so no build step exists. `packages/blood/` holds the README and the usage example.

`scripts/check-blood-package.sh` runs in the `codegen-blood` job. The script creates a local Git repository from the files of this repository and adds the tag of the version. It then checks the following:

- `blood pkg add` fetches the package from the tag.
- Each file of the fetched package is identical to the file in `generated/blood/`.
- The usage example passes `blood check` and `blood lint`, and it runs.

The script needs Blood 0.0.30. The script does not fetch from GitHub, so no check confirms the command with `github:` in the README before the first release.

## Publishing

**The Blood library becomes available as soon as the tag `v<version>` is on GitHub.** No approval and no check of `publish.yml` precedes this. [Releasing a version](#releasing-a-version) therefore checks CI before the tag. Do not move a tag after you have added it. Blood refuses a fetched package when its tag has moved.

The rest of this section describes crates.io and npm. `.github/workflows/publish.yml` runs when a person publishes a GitHub Release. It proceeds in the following order:

1. `scripts/check-release.sh` checks the version, the tag, that the commit is on `main`, and the approval settings of the two environments. It then compares the version with the latest versions on crates.io and npm, as described below.
2. All jobs of `.github/workflows/ci.yml` run.
3. A person approves the environments `crates-io` and `npm`.
4. The workflow publishes the crate to crates.io and sends the npm package with staged publishing.
5. A person approves the staged package on npm with two-factor authentication. The package is not published on npm before this approval.

The comparison with the published versions has the following results:

- The version is higher than the latest version on both registries, or a registry has no version yet: the workflow publishes to both.
- Only one registry has this version as its latest version: the workflow skips that registry and publishes to the other one.
- The version is lower than the latest version on a registry, or both registries already have it: the workflow fails before it publishes.
- A registry does not answer, or its answer cannot be read: the workflow fails before it publishes.

A version that is staged on npm but not approved does not count as published.

The workflow handles one release at a time. Up to 100 further releases wait in the order in which they started to wait. GitHub cancels a run beyond this number, and the run then appears as canceled.

The workflow publishes the packages that CI checked. For crates.io, Cargo creates the package again. The workflow therefore confirms before publishing that the new `.crate` file is identical to the checked one.

Only the two publishing jobs have the permission `id-token: write`. The workflow does not publish a pre-release.

## Preparation before the first release

**These steps have not been done yet.** A person does them once.

1. Create the organization `saniwa-auth` on npm. Whether the name is available is not confirmed. Prepare accounts on crates.io and npm, and enable two-factor authentication on npm.
2. Create the environments `crates-io` and `npm` on GitHub. For both, set Required reviewers, do not allow administrators to bypass the protection, and limit deployments to the tags `v*`. Without the first two settings, `publish.yml` fails before it publishes.
3. Create two tag rulesets on GitHub with the enforcement status Active and the target `v*`. A tag publishes the Blood library, and no script checks these rulesets.
   - The first ruleset has the rule "Restrict creations". Its bypass list contains only the people who release a version.
   - The second ruleset has the rules "Restrict updates" and "Restrict deletions". Its bypass list is empty.
4. Create an API token on crates.io that can publish a new crate. Register it as the secret `CRATES_IO_TOKEN` of the environment `crates-io`. A token is necessary because crates.io allows trusted publishing only for a crate that is already published.
5. Create a granular access token with a short lifetime on npm. Register it as the secret `NPM_TOKEN` of the environment `npm`. The permissions that the token needs for the first publication are not confirmed.
6. Publish the first release as described in [Releasing a version](#releasing-a-version), and approve it. When a new package is staged, npm publishes a placeholder version `0.0.0-stage` before the approval.
7. After the publication, set up trusted publishing in both registries. Enter the repository `saniwa-auth/saniwa-lyren`, the workflow file name `publish.yml` and the environment name `crates-io` or `npm`. On npm, allow only `npm stage publish`. The setting on npm expires unless the first publication with it succeeds within two days, so create it immediately before the next release.
8. Revoke both tokens in the registries and delete the two secrets. As long as `CRATES_IO_TOKEN` remains, the workflow does not use trusted publishing for crates.io.

Sources:

- [Rules for rulesets on GitHub](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)
- [Staged publishing on npm](https://docs.npmjs.com/staged-publishing)
- [Trusted publishers on npm](https://docs.npmjs.com/trusted-publishers)
- [Trusted publishing on crates.io](https://crates.io/docs/trusted-publishing)

## Releasing a version

1. Set the same version in `packages/rust/Cargo.toml`, `packages/typescript/package.json` and `generated/blood/package.blood`. Set the tag in the installation command of `packages/blood/README.md`.
2. Add a section `## <version>` to `packages/CHANGELOG.md`. If the section contains the line "Not published yet.", delete the line. In the pull request for the first publication, also update the statements in the READMEs and in `docs/` that say the libraries are not published.
3. Merge the pull request.
4. Confirm that the version is higher than every published version, and that npm has no staged version that waits for approval.
5. Check the commit on `main` that will get the tag. Do not continue if one of the checks fails.
   - Check out the commit and run `sh scripts/package-version.sh`. The command must print the version of the release.
   - Confirm that CI passed on this commit itself, not only on the pull request. `.github/workflows/ci.yml` runs on every push to `main`. The following command must print at least one line, and every line must be `completed success`:

     ```sh
     gh run list --workflow ci.yml --branch main --event push --commit "$(git rev-parse HEAD)" --json status,conclusion --jq '.[] | "\(.status) \(.conclusion)"'
     ```

   - If the command prints nothing, CI did not run on this commit. Choose a commit on `main` with a successful run.
6. Add the tag `v<version>` to this commit and publish a GitHub Release. The Blood library is available from this moment.
7. Approve the two environments.
8. Check the staged package on the npm website and approve it.

If one of the two publications fails, choose "Re-run all jobs" in GitHub Actions. If the npm package of this version is already staged, approve it first. The workflow checks the published versions again and skips the registry that already has the version. "Re-run failed jobs" does not repeat this check, so the publishing jobs refuse to run.

If a new commit is necessary to correct the failure, the Blood library of this version is already available, and crates.io or npm may have the version too. Proceed as follows:

1. Do not move or delete the tag.
2. Set a new, higher version in all three packages, including the packages whose publication succeeded.
3. Keep the section of the failed version in `packages/CHANGELOG.md`, and write there which libraries have this version. If only the Blood library has it, write that.
4. Release the new version from the first step of this section.
