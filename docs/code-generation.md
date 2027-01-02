# Code generation

English | [日本語](ja/code-generation.md)

This document explains how implementations are generated from the rules written in Lyren. It covers the parts that all output languages share.

## Target languages

The target languages are planned in this order:

1. Rust
2. Blood
3. TypeScript

Go and Java are left for later work. So far, TypeScript, Rust and Blood can be generated. The generator in TypeScript writes TypeScript and Rust, and the generator written in Lyren in `codegen/lyren/` writes Blood. The following documents describe each language:

- [TypeScript code generation](code-generation-typescript.md)
- [Rust code generation](code-generation-rust.md)
- [Blood code generation](code-generation-blood.md)

## Overview

```mermaid
flowchart TD
    spec["Rules in spec/"] -->|check and export| terms["Checked terms"]
    terms --> generator["Generator codegen/main.ts"]
    declarations["Declarations in codegen/representation.ts"] --> generator
    generator --> output["Generated code<br>TypeScript and Rust"]
    generator --> program["Declarations in JSON<br>generated/program/"]
    generator --> readback["Rules written back into Lyren"]
    readback --> reading["Reading check: prove equality with spec/"]
    spec --> reading
    output --> comparison["Output check: compare run results with spec/"]
    terms --> lyrenGenerator["Generator in Lyren<br>codegen/lyren/main_lower.lyr and main_blood.lyr"]
    lyrenDeclarations["Declarations in codegen/lyren/representation.lyr"] --> lyrenGenerator
    lyrenGenerator --> blood["Generated Blood<br>generated/blood/"]
    blood --> comparison
    program --> comparison
    spec --> comparison
```

The Lyren checker decides whether each of the two checks passes. `scripts/check-codegen.sh` runs the reading check and compares `check_redirect`, `check_client`, `check_verifier`, `check_issue` and `decide` of the generated TypeScript on all inputs. `scripts/check-codegen-rules.sh` compares the generated TypeScript on representative inputs. `scripts/observe-rust.sh` and `scripts/check-rust.sh` run the output check of Rust. `scripts/observe-blood.sh` and `scripts/check-blood.sh` run the output check of Blood. See [Development](development.md) for the commands.

## Generator input and output

The Lyren checker exports the checked terms through `lyr check --dependent --export`. The terms are the expressions that make up the definitions of the rules. From the Lyren source, the generator reads only the names of public declarations and imports.

`codegen/main.ts` has the following subcommands. `SPEC` is the directory of the rules and `WORK` is a working directory.

- `modules SPEC WORK`: prepares in `WORK` the modules that are passed to the checker
- `typescript SPEC WORK`: generates TypeScript from the export and writes it to standard output
- `rust SPEC WORK`: generates Rust from the export and writes it to standard output
- `readback SPEC WORK`: writes the rules that it has read back into Lyren, as `readback.lyr` in `WORK`
- `program SPEC WORK`: writes the declarations that the generator takes from the exports and `codegen/representation.ts` to standard output as JSON
- `standalone EXPORT`: writes the declarations of one export to standard output as JSON, without `codegen/representation.ts`

`modules` copies the modules of `spec/` and adds the following two modules:

- `representation_fields.lyr`: functions that read record fields, used to export the terms of `spec/`
- `representation_base.lyr`: only the standard library imports of `spec/`, used to tell standard library declarations from those of `spec/`

`scripts/generate.sh` runs `modules`, the export and the code generation in this order. The argument `typescript`, `rust` or `blood` selects the language, and the default is `typescript`. For `blood`, the script does not generate the code with `codegen/main.ts`. The script uses `lyr` to build `codegen/lyren/main_lower.lyr` and `codegen/lyren/main_blood.lyr`, and runs both programs.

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

A developer who adds a public function, constant or record to `spec/` must also declare it in this file. The generator in Lyren reads its declarations from `codegen/lyren/representation.lyr`, so the developer must make the same change in that file. The generator reports an error in the following cases:

- A declaration is missing.
- The file declares something that `spec/` does not contain.
- A rule compares identifiers of different kinds.
- A rule orders identifiers or calculates with them.

## Supported and unsupported constructs

The generator handles the following:

- sum types whose constructors take no argument or one argument
- records
- tables from a number to a value, as fields of a record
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

The check fails if the comparison omits any function, constant or primitive that the JSON declares. `judge` and `choose` of `spec/` are expanded into their callers, so the check does not compare them by name.

The check also fails if a table in a result has a key that the check does not compare. For TypeScript, the check also fails if a call changes its input.

The checks also confirm that `generated/typescript/exchange.ts`, `generated/rust/src/exchange.rs` and `generated/blood/exchange.blood` are identical to the generator output. The following scripts confirm this:

- TypeScript: `scripts/check-codegen.sh` and `scripts/check-codegen-rules.sh`
- Rust: `scripts/check-codegen.sh` and `scripts/observe-rust.sh`
- Blood: `scripts/check-codegen.sh` and `scripts/check-lyren-generator.sh`

Developers write `Cargo.toml`, `rust-toolchain.toml`, `src/lib.rs` and `tests/` in `generated/rust/` by hand. Developers also write `package.blood` and `exchange_tests.blood` in `generated/blood/` by hand.

### Declarations in JSON

The programs that compare the run results do not import the generator. They read the types, the signatures of the functions and the tables from the JSON files in `generated/program/`. The programs also derive the names in the generated code on their own, in `codegen/names.ts`. The repository commits the following files:

- `exchange.json`: the declarations of the generated code. The comparison on representative inputs and the branch coverage test read this file
- `redemption.json` and `issue.json`: the declarations of `spec/redemption.lyr` and `spec/issue.lyr`. The comparison on all inputs reads these files

The following checks detect a committed JSON file that differs from the generator output:

- `scripts/check-codegen.sh`: all three files
- `scripts/check-codegen-rules.sh` and `scripts/observe-rust.sh`: `exchange.json`
- `pnpm test`: `exchange.json` and `redemption.json`, using the exports in `codegen/testdata/`

The generator could omit a declaration from the JSON. The programs for the comparison on representative inputs therefore also check the generated code against `exchange.json`:

- TypeScript: the check fails if the module exports a value that the JSON does not declare. The functions that create identifiers and times are exceptions
- Rust: the check fails if the code has a public function that the JSON does not declare, a public item other than a function, a struct or an enum, or an unknown public method. The check also fails if the code and the JSON disagree on whether a function returns `Result`
- Blood: the check fails if the code has a public function that the JSON does not declare or an item of an unknown form. The functions that create identifiers and times and the functions that read their values are exceptions. The check also fails if the code and the JSON disagree on whether a function can fail, which the code expresses with `fails`

These checks do not compare the types, constructors, fields or parameter types in the JSON with the generated code. A public struct or enum that the JSON does not declare therefore does not make the Rust check fail.

See [Regenerating the declarations in JSON](development.md#regenerating-the-declarations-in-json) for the commands.

See [Limitations](limitations.md) for what the checks do not guarantee.
