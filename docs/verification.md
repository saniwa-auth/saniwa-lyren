# Verification

English | [日本語](ja/verification.md)

This document describes how `scripts/check.sh` checks the authoritative rules. It also describes how the script confirms that it detects broken rules.

## Scope

`scripts/check.sh` performs the following checks. [Development](development.md) describes how to run it.

- Type check of the rules in `spec/`
- Verification of the [theorems](properties.md) in `proofs/`
- Mutation tests, which confirm that broken rules fail

## Mutation tests

A mutation test applies a patch that introduces an error and confirms that the check fails.

Each patch in [`mutations/spec/`](../mutations/spec/) breaks the authoritative rules. For each patch, the test confirms the following:

- The proof of a specific lemma fails.
- A counterexample that shows the error passes the type check.

## Code generation checks

[Code generation](code-generation.md), [TypeScript code generation](code-generation-typescript.md), [Rust code generation](code-generation-rust.md) and [Blood code generation](code-generation-blood.md) describe the checks of the generator and the generated code. [Output check](code-generation.md#output-check) describes how the checks compare the generated code with `spec/`.
