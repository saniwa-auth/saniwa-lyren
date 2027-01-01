# Code generation

English | [日本語](ja/code-generation.md)

This document explains how implementations are generated from the rules written in Lyren. It covers the parts that all output languages share.

## Target languages

The target languages are planned in this order:

1. Rust
2. Blood
3. TypeScript

Go and Java are left for later work. So far, the generator can generate Rust, Blood and TypeScript. The following documents describe each language:

- [TypeScript code generation](code-generation-typescript.md)
- [Rust code generation](code-generation-rust.md)
- [Blood code generation](code-generation-blood.md)

## Overview

```mermaid
flowchart TD
    spec["Rules in spec/"] -->|check and export| terms["Checked terms"]
    terms --> generator["Generator codegen/main.ts"]
    declarations["Declarations in codegen/representation.ts"] --> generator
    generator --> output["Generated code<br>TypeScript, Rust and Blood"]
    generator --> readback["Rules written back into Lyren"]
    readback --> reading["Reading check: prove equality with spec/"]
    spec --> reading
    output --> comparison["Output check: compare run results with spec/"]
    spec --> comparison
```

The Lyren checker decides whether each of the two checks passes. `scripts/check-codegen.sh` runs the reading check and compares `check_redirect`, `check_client`, `check_verifier`, `check_issue` and `decide` of the generated TypeScript on all inputs. `scripts/check-codegen-rules.sh` compares the generated TypeScript on representative inputs. `scripts/observe-rust.sh` and `scripts/check-rust.sh` run the output check of Rust. `scripts/observe-blood.sh` and `scripts/check-blood.sh` run the output check of Blood. See [Development](development.md) for the commands.

## Generator input and output

The Lyren checker exports the checked terms through `lyr check --dependent --export`. The terms are the expressions that make up the definitions of the rules. From the Lyren source, the generator reads only the names of public declarations and imports.

`codegen/main.ts` has the following subcommands. `SPEC` is the directory of the rules and `WORK` is a working directory.

- `modules SPEC WORK`: prepares in `WORK` the modules that are passed to the checker
- `typescript SPEC WORK`: generates TypeScript from the export and writes it to standard output
- `rust SPEC WORK`: generates Rust from the export and writes it to standard output
- `blood SPEC WORK`: generates Blood from the export and writes it to standard output
- `readback SPEC WORK`: writes the rules that it has read back into Lyren, as `readback.lyr` in `WORK`

`modules` copies the modules of `spec/` and adds the following two modules:

- `representation_fields.lyr`: functions that read record fields, used to export the terms of `spec/`
- `representation_base.lyr`: only the standard library imports of `spec/`, used to tell standard library declarations from those of `spec/`

`scripts/generate.sh` runs `modules`, the export and the code generation in this order. The argument `typescript`, `rust` or `blood` selects the language, and the default is `typescript`.

## Representation declarations

The Lyren rules represent identifiers and times as natural numbers. A natural number alone does not show which kind of value it is, so `codegen/representation.ts` declares the kinds.

The file declares the following:

- `records`: the type of each record field
- `generated`: the functions and constants from which generation starts
- `helpers`: the functions that those call
- `primitives`: the functions that the generator replaces with fixed implementations
- `initial`: the constant of the initial state

A numeric record field or function parameter has one of the following kinds:

- `authorization_code`
- `client_id`
- `token_id`
- `time`

The generator treats the following functions as primitives:

- `match_client`: tests whether identifiers match
- `timeliness_at`: compares times
- `put`: updates a table

A developer who adds a public function, constant or record to `spec/` must also declare it in this file. The generator reports an error in the following cases:

- A declaration is missing.
- The file declares something that `spec/` does not contain.
- A rule compares identifiers of different kinds.
- A rule orders identifiers or calculates with them.

## Supported and unsupported constructs

The generator handles the following:

- sum types whose constructors take no argument or one argument
- records
- functions
- case analysis
- constants

The generator does not handle the following:

- recursive types
- type parameters
- multiplication
- `opaque` definitions

If the generator cannot handle a term, it reports an error and writes no output.

`codegen/unsupported/` contains examples that pass the Lyren check but must be rejected by the generator. The first line of each example states the expected error message. `scripts/check-codegen.sh` confirms that the generator rejects each example with that message and writes no output.

## Reading check

The generator writes the rules that it has read back into Lyren. The Lyren checker then verifies that each written function and constant equals the authoritative rules on all inputs.

The three primitives are outside this proof. Only the comparison of the generated code on representative inputs checks them.

Each patch in `mutations/readback/` breaks the rules that were written back. `scripts/check-codegen.sh` confirms that the proof chosen for each patch fails.

## Output check

The Lyren checker compares the run results of the generated code with `spec/`. The inputs of the comparison depend on the target:

- `check_redirect`, `check_client`, `check_verifier`, `check_issue` and `decide`: all inputs
- other functions and constants derived from `spec/`: representative inputs

`codegen/cases.ts` defines the representative inputs, which all languages share.

The check fails if the comparison omits any function, constant or primitive that the generator derives from `spec/`. `judge` and `choose` of `spec/` are expanded into their callers, so the check does not compare them by name.

The checks also confirm that `generated/typescript/exchange.ts`, `generated/rust/src/exchange.rs` and `generated/blood/exchange.blood` are identical to the generator output. The following scripts confirm this:

- TypeScript: `scripts/check-codegen.sh` and `scripts/check-codegen-rules.sh`
- Rust: `scripts/check-codegen.sh` and `scripts/observe-rust.sh`
- Blood: `scripts/check-codegen.sh` and `scripts/observe-blood.sh`

Developers write `Cargo.toml`, `rust-toolchain.toml`, `src/lib.rs` and `tests/` in `generated/rust/` by hand. Developers also write `package.blood` and `exchange_tests.blood` in `generated/blood/` by hand.

See [Limitations](limitations.md) for what the checks do not guarantee.
