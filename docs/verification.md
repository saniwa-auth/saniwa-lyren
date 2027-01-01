# Verification

English | [日本語](ja/verification.md)

This document describes how the checks compare the hand-written decision with the authoritative rules. It also describes how the checks confirm that they detect broken rules.

## Scope

`scripts/check.sh` performs the following checks. [Development](development.md) describes how to run it.

- Type check of the rules in `spec/`
- Agreement check between the hand-written decision and `spec/`
- Verification of the [theorems](properties.md) in `proofs/`
- Mutation tests, which confirm that broken decisions and rules fail

## Two dialects and the hand-written decision

Lyren has a `dependent` dialect for proofs and a `full` dialect for executable programs. The two dialects share no modules. [`runtime/redemption.lyr`](../runtime/redemption.lyr) therefore rewrites [`decide`](rules.md#the-decision-function-decide) by hand in the `full` dialect.

## Agreement check

The agreement check confirms that the hand-written `decide` returns the same result as the `decide` of `spec/`. It compares the two versions on all 144 inputs. The check covers only `decide`: the hand-written runtime code does not contain `check_client`, `check_redirect`, `check_verifier` or `check_issue`. The check takes the following steps:

1. The program [`runtime/main.lyr`](../runtime/main.lyr) evaluates the runtime decision for every input.
2. The program prints the results as a table in the `dependent` dialect.
3. The `dependent` checker verifies a proof in [`conformance/`](../conformance/) that the table agrees with `spec/`.

## Mutation tests

A mutation test applies a patch that introduces an error and confirms that the check fails.

### Runtime decision

Each patch in [`mutations/runtime/`](../mutations/runtime/) breaks the runtime decision. The agreement check must reject the result.

### Authoritative rules

Each patch in [`mutations/spec/`](../mutations/spec/) breaks the authoritative rules. For each patch, the test confirms the following:

- The proof of a specific lemma fails.
- A counterexample that shows the error passes the type check.

## Code generation checks

[Code generation](code-generation.md), [TypeScript code generation](code-generation-typescript.md), [Rust code generation](code-generation-rust.md) and [Blood code generation](code-generation-blood.md) describe the checks of the generator and the generated code.
