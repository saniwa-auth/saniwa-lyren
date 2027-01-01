# Code generation

English | [日本語](ja/code-generation.md)

This document explains how implementations are generated from the rules written in Lyren. It covers the parts that all output languages share.

## Target languages

The target languages are planned in this order:

1. Rust
2. Blood
3. TypeScript

Go and Java are left for later work. So far, only TypeScript can be generated. The following documents describe each language:

- [TypeScript code generation](code-generation-typescript.md)

## Overview

```mermaid
flowchart TD
    spec["Rules in spec/"] -->|check and export| terms["Checked terms"]
    terms --> generator["Generator codegen/main.ts"]
    declarations["Declarations in codegen/representation.ts"] --> generator
    generator --> output["Generated code"]
    generator --> readback["Rules written back into Lyren"]
    readback --> reading["Reading check: prove equality with spec/"]
    spec --> reading
    output --> comparison["Output check: compare run results with spec/"]
    spec --> comparison
```

The Lyren checker decides whether each of the two checks passes. `scripts/check-codegen.sh` runs this flow. See [Development](development.md) for the commands.

## Generator input and output

The Lyren checker exports the checked terms through `lyr check --dependent --export`. The terms are the expressions that make up the definitions of the rules. From the Lyren source, the generator reads only the names of public declarations and imports.

`codegen/main.ts` has the following subcommands. `SPEC` is the directory of the rules and `WORK` is a working directory.

- `modules SPEC WORK`: prepares in `WORK` the modules that are passed to the checker
- `typescript SPEC WORK`: generates TypeScript from the export and writes it to standard output
- `readback SPEC WORK`: writes the rules that it has read back into Lyren, as `readback.lyr` in `WORK`

`modules` copies the modules of `spec/` and adds the following two modules:

- `representation_fields.lyr`: functions that read record fields, used to export the terms of `spec/`
- `representation_base.lyr`: only the standard library imports of `spec/`, used to tell standard library declarations from those of `spec/`

`scripts/generate.sh` runs `modules`, the export and `typescript` in this order.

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

## Supported and unsupported types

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

The proof covers the functions and constants that the generator writes back. The Lyren checker verifies that each of them equals the authoritative rules on all inputs.

The three primitives are outside this proof. Only the comparison of the generated TypeScript on representative inputs checks them.

Each patch in `mutations/readback/` breaks the rules that were written back. `scripts/check-codegen.sh` confirms that the proof chosen for each patch fails.

See [Limitations](limitations.md) for what the checks do not guarantee.
