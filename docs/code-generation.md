# Code generation

English | [日本語](ja/code-generation.md)

This document explains how implementations are generated from the rules written in Lyren. It covers the parts that all output languages share.

## Target languages

The target languages are planned in this order:

1. Rust
2. Blood
3. TypeScript

Go and Java are left for later work. So far, TypeScript, Rust and Blood can be generated. The following documents describe each language:

- [TypeScript code generation](code-generation-typescript.md)
- [Rust code generation](code-generation-rust.md)
- [Blood code generation](code-generation-blood.md)

## Overview

```mermaid
flowchart TD
    spec["Rules in spec/"] -->|check and export| terms["Checked terms"]
    terms --> generator["Generator codegen/lyren/"]
    declarations["Declarations in codegen/lyren/representation.lyr"] --> generator
    generator --> output["Generated code<br>TypeScript, Rust and Blood"]
    generator --> program["Declarations in JSON<br>generated/program/"]
    generator --> readback["Rules written back into Lyren"]
    readback --> reading["Reading check: prove equality with spec/"]
    spec --> reading
    output --> comparison["Output check: compare run results with spec/"]
    program --> comparison
    spec --> comparison
```

The Lyren checker decides whether each of the two checks passes. `scripts/check-codegen.sh` runs the reading check and compares `check_redirect`, `check_client`, `check_verifier`, `check_issue` and `decide` of the generated TypeScript on all inputs. `scripts/check-codegen-rules.sh` compares the generated TypeScript on representative inputs. `scripts/observe-rust.sh` and `scripts/check-rust.sh` run the output check of Rust. `scripts/observe-blood.sh` and `scripts/check-blood.sh` run the output check of Blood. See [Development](development.md) for the commands.

## Generator input and output

The generator is a program written in Lyren. It reads the export of the Lyren checker and writes TypeScript, Rust, Blood and JSON. Generation does not need Node.js.

The Lyren checker exports the checked terms through `lyr check --dependent --export`. The terms are the expressions that make up the definitions of the rules. From the Lyren source, the generator reads only the names of public declarations and imports.

Each stage of the generator is a separate executable. `main_lower.lyr` writes an intermediate representation as text, and the later stages read this text. The source of each executable is in `codegen/lyren/`. `SPEC` is the directory of the rules, `WORK` is a working directory and `PROGRAM` is a file that holds the intermediate representation.

- `main_modules.lyr SPEC WORK`: prepares in `WORK` the modules that are passed to the checker
- `main_lower.lyr EXPORT [BASE]`: writes the intermediate representation to standard output. With `BASE`, it uses the declarations in `codegen/lyren/representation.lyr`. Without `BASE`, it reads one export without these declarations
- `main_rust.lyr PROGRAM`: writes Rust to standard output
- `main_typescript.lyr PROGRAM`: writes TypeScript to standard output
- `main_blood.lyr PROGRAM`: writes Blood to standard output
- `main_json.lyr PROGRAM`: writes the declarations to standard output as JSON
- `main_readback.lyr SPEC WORK PROGRAM`: writes the rules that the generator has read back into Lyren, as `readback.lyr` in `WORK`

`main_modules.lyr` copies the modules of `spec/` and adds the following two modules:

- `representation_fields.lyr`: functions that read record fields, used to export the terms of `spec/`
- `representation_base.lyr`: only the standard library imports of `spec/`, used to tell standard library declarations from those of `spec/`

`scripts/generate.sh OUT` builds the generator, creates the exports and writes the following into the directory `OUT`:

- the generated code and the declarations in JSON, in `OUT/generated/`
- three exports of the rules, in `OUT/codegen/testdata/`
- the modules for the export, their exports and `readback.lyr`, in `OUT/work/`

`scripts/generate.sh --tar` writes `generated/` and `codegen/testdata/` to standard output as a tar archive. You can use it to take the files out of a container that mounts the repository read-only. Developers usually run [`scripts/codegen.sh`](development.md#generating-and-checking-code) instead.

## Representation declarations

The Lyren rules represent identifiers, times and durations as natural numbers. A natural number alone does not show which kind of value it is, so `codegen/lyren/representation.lyr` declares the kinds.

The file declares the following:

- `records`: the type of each record field
- `generated`: the functions and constants from which generation starts
- `helpers`: the functions that those call
- `primitives`: the functions that the generator replaces with fixed implementations
- `initial`: the constants of the initial states. Each record that has tables needs exactly one such constant, which gives the value for missing keys

A numeric record field or function parameter has one of the following kinds:

- `authorization_code`
- `client_id`
- `token_id`
- `session_id`
- `time_meaning`
- `duration_meaning`

The generator treats the following functions as primitives:

- `match_client`: tests whether identifiers match
- `timeliness_at`: compares times
- `put`: updates a table

A developer who adds a public function, constant or record to `spec/` must also declare it in this file. The generator reports an error in the following cases:

- A declaration is missing.
- The file declares something that `spec/` does not contain.
- A rule compares identifiers of different kinds.
- A rule orders identifiers or calculates with them.
- A rule uses a time as a duration, or a duration as a time.

## Supported and unsupported constructs

The generator handles the following:

- sum types whose constructors take no argument or one argument
- records
- tables from a number to a value, as fields of a record
- functions
- case analysis
- constants
- the addition of the number 1 or a duration to a time

The generator does not handle the following:

- recursive types
- type parameters
- multiplication
- the addition of two times, or of a number other than 1 to a time
- `opaque` definitions

If the generator cannot handle a term, it reports an error and writes no output.

`codegen/unsupported/` contains examples that pass the Lyren check but must be rejected by the generator. The first line of each example states the expected error message. The `lower-unsupported` part of `scripts/check-lyren-generator.sh` confirms that the generator rejects each example with that message and writes no output.

## Reading check

The generator writes the rules that it has read back into Lyren. The Lyren checker then verifies that each written function and constant equals the authoritative rules on all inputs. `scripts/check-codegen.sh` also confirms that the names of these proofs match the functions and constants in `generated/program/exchange.json`, so a rule that is missing from the written rules makes the check fail.

The three primitives are outside this proof. Only the comparison of the generated code on representative inputs checks them.

Each patch in `mutations/readback/` breaks the rules that were written back. `scripts/check-codegen.sh` confirms that the proof chosen for each patch fails. For the patch that leaves out a constant and its proof, it confirms that the comparison of the names reports that constant.

## Output check

The Lyren checker compares the run results of the generated code with `spec/`. The inputs of the comparison depend on the target:

- `check_redirect`, `check_client`, `check_verifier`, `check_issue` and `decide`: all inputs
- the 19 functions of `spec/registration.lyr` and `spec/request.lyr`, which judge client registrations and authorization requests: all inputs
- other functions and constants derived from `spec/`: representative inputs

`codegen/cases.ts` defines the representative inputs and the inputs of these 19 functions. All languages share them.

The check fails if the comparison omits any function, constant or primitive that the JSON declares. `judge` and `choose` of `spec/` are expanded into their callers, so the check does not compare them by name.

The check also fails if a table in a result has a key that the check does not compare. For TypeScript, the check also fails if a call changes its input.

`scripts/check-codegen.sh` also confirms that `generated/typescript/exchange.ts`, `generated/rust/src/exchange.rs` and `generated/blood/exchange.blood` are identical to the generator output. `scripts/check-codegen-rules.sh`, `scripts/observe-rust.sh` and `scripts/observe-blood.sh` read these committed files and do not run the generator.

Developers write `Cargo.toml`, `rust-toolchain.toml`, `src/lib.rs` and `tests/` in `generated/rust/` by hand. Developers also write `package.blood` and `exchange_tests.blood` in `generated/blood/` by hand.

### Declarations in JSON

The programs that compare the run results are written in TypeScript and use no code of the generator. They read the types, the signatures of the functions and the tables from the JSON files in `generated/program/`. The programs also derive the names in the generated code on their own, in `codegen/names.ts`. The repository commits the following files:

- `exchange.json`: the declarations of the generated code. The comparison on representative inputs and the branch coverage test read this file
- `redemption.json` and `issue.json`: the declarations of `spec/redemption.lyr` and `spec/issue.lyr`. The comparison on all inputs reads these files

`scripts/check-codegen.sh` detects a committed JSON file that differs from the generator output. It compares all three files.

The generator could omit a declaration from the JSON. The programs for the comparison on representative inputs therefore also check the generated code against `exchange.json`:

- TypeScript: the check fails if the module exports a value that the JSON does not declare. The functions that create identifiers and times are exceptions
- Rust: the check fails if the code has a public function that the JSON does not declare, a public item other than a function, a struct or an enum, or an unknown public method. The check also fails if the code and the JSON disagree on whether a function returns `Result`
- Blood: the check fails if the code has a public function that the JSON does not declare or an item of an unknown form. The functions that create identifiers and times and the functions that read their values are exceptions. The check also fails if the code and the JSON disagree on whether a function can fail, which the code expresses with `fails`

These checks do not compare the types, constructors, fields or parameter types in the JSON with the generated code. A public struct or enum that the JSON does not declare therefore does not make the Rust check fail.

See [Generating and checking code](development.md#generating-and-checking-code) for the command that regenerates these files.

See [Limitations](limitations.md) for what the checks do not guarantee.
