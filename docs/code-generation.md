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

The Lyren checker exports the checked terms through `lyr check --dependent --export`. The terms are the expressions that make up the definitions of the rules. From the Lyren sources, the generator reads only the names of public declarations, the imports, the definitions of the records and the type names of the constants.

Each stage of the generator is a separate executable. `main_lower.lyr` writes an intermediate representation as text, and the later stages read this text. The source of each executable is in `codegen/lyren/`. `SPEC` is the directory of the rules, `WORK` is a working directory and `PROGRAM` is a file that holds the intermediate representation.

- `main_modules.lyr SPEC WORK`: prepares in `WORK` the modules that are passed to the checker
- `main_lower.lyr EXPORT [BASE SPEC]`: writes the intermediate representation to standard output. With `BASE` and `SPEC`, it uses the definitions in the sources in `SPEC` and the declarations in `codegen/lyren/representation.lyr`. `BASE` is the export of `representation_base.lyr`. Without `BASE` and `SPEC`, it reads one export without these definitions and declarations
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

The Lyren rules represent identifiers, times and durations as natural numbers. A natural number alone does not show which kind of value it is. The generator therefore combines the definitions in the sources in `spec/` with the declarations in `codegen/lyren/representation.lyr`.

The generator reads the name of each record and the names, order and types of its fields from the sources in `spec/`. It accepts only the following field types:

- `nat`: a number
- a name: a value of the type with that name
- `nat -> name`: a table from a number to a value of the type with that name

A person writes the following seven declarations in `codegen/lyren/representation.lyr`:

- `number_meanings`: the kind of each numeric field, by field name
- `key_meanings`: the kind of the keys of each table field, by field name
- `constructor_meanings`: the kind of the number that a constructor of a sum type holds, by constructor name
- `empty_values`: the value for missing keys of each table whose record has no initial constant
- `primitives`: the functions that the generator replaces with fixed implementations
- `measured_functions`: the kinds of the parameters of the functions that take numbers
- `expanded_functions`: the functions that the generator expands into their callers

Fields with the same name have the same kind in all records. A number has one of the following kinds:

- `authorization_code`
- `client_id`
- `token_id`
- `nonce_value`
- `session_id`
- `user_id`
- `login_id`
- `logout_id`
- `browser_id`
- `attempt_source`
- `attempt_pair`
- `time_meaning`
- `duration_meaning`
- `count_meaning`
- `round_meaning`

`attempt_source` and `attempt_pair` are kinds of identifiers, and their generated types are `AttemptSource` and `AttemptPair`. `count_meaning` is a number of attempts or a limit on it, and its generated type is `Count`. `round_meaning` is the round of an attempt record, and its generated type is `Round`.

The generator treats the following functions as primitives:

- `match_client`: tests whether identifiers match
- `timeliness_at`: compares times
- `match_number`: tests whether two identifiers of one kind, or two rounds, match. Each call takes the kind from its first argument
- `put`: updates a table
- `room_under`: tests whether a count is less than a limit
- `one_fewer`: subtracts 1 from a count and keeps a count of 0

The generator derives the following from `spec/`, so `representation.lyr` does not list them:

- the functions and constants to generate: every public function and constant, except the primitives and the expanded functions
- the initial states: the public constants whose type is a record that has tables. The initial state gives the value for missing keys. A record has at most one such constant

The generator reports an error in the following cases:

- A numeric field, a table field, a numeric parameter or a number that a constructor holds has no declared kind.
- A record field has a type that the generator does not accept.
- `number_meanings` or `key_meanings` has an entry that no record uses.
- `constructor_meanings` names a constructor that no sum type has, or a constructor that holds no number.
- `representation.lyr` names a function that `spec/` does not contain.
- A table has no value for missing keys, neither from an initial constant nor from `empty_values`.
- A record has more than one initial constant.
- `empty_values` names a table that no record has, or a table of a record that has an initial constant, or a value that is not a constructor without an argument of the value type of the table.
- A constant table in a rule gives another value than the value for missing keys.
- A rule passes anything other than an identifier or a round to `match_number`.
- A rule compares identifiers of different kinds.
- A rule orders identifiers or calculates with them.
- A rule uses a number of one kind as a number of another kind, such as a time as a duration or a round as a count.
- A rule writes a number other than 0 as a count or a round.

## Supported and unsupported constructs

The generator handles the following:

- sum types whose constructors take no argument or one argument, which can be a number
- records
- tables from a number to a value, as fields of a record, including records that other values hold
- a read of a table that the same expression has updated once
- functions
- case analysis
- constants
- the addition of the number 1 or a duration to a time
- the number 0 as a count or a round
- the addition of the number 1 to a count or a round

A rule compares a count with a limit through `room_under` and subtracts 1 from a count through `one_fewer`. An addition to a count or a round can overflow, and the generated code then fails in the same way as for a time.

The generator does not handle the following:

- recursive types
- type parameters
- multiplication
- the addition of two times, or of a number other than 1 to a time
- a number other than 0 as a count or a round
- the addition of two counts, or of a duration to a count or a round
- the subtraction of 1 from a round
- a read of a table that the same expression has updated twice or more
- `opaque` definitions

If the generator cannot handle a term, it reports an error and writes no output.

`codegen/unsupported/` contains examples that pass the Lyren check but must be rejected by the generator. The first line of each example states the expected error message. The `lower-unsupported` part of `scripts/check-lyren-generator.sh` confirms that the generator rejects each example with that message and writes no output.

## Reading check

The generator writes the rules that it has read back into Lyren. The Lyren checker then verifies that each written function and constant equals the authoritative rules on all inputs. `scripts/check-codegen.sh` also confirms that the names of these proofs match the functions and constants in `generated/program/exchange.json`, so a rule that is missing from the written rules makes the check fail.

The six primitives are outside this proof. Only the comparison of the generated code on representative inputs checks them.

The proofs do not confirm that the declared kinds of numbers are correct. See [Limitations](limitations.md#what-the-checks-do-not-guarantee).

Each file in `mutations/readback/` describes a mutation that breaks the rules that were written back. `codegen/mutate-readback.ts` finds the declaration by its name and changes one expression in it, or removes the named declarations. The numbers of the bound variables and the position of a declaration can therefore change without an update of the file. In the expression, a name in braces such as `{b}` stands for any bound variable. The mutation fails unless the file has each declaration exactly once and the declaration contains the expression exactly once.

`scripts/check-codegen.sh` confirms that the proof chosen for each mutation fails. For the mutation that leaves out a constant and its proof, it confirms that the comparison of the names reports that constant.

## Output check

The Lyren checker compares the run results of the generated code with `spec/`. The inputs of the comparison depend on the target:

- `check_redirect`, `check_client`, `check_verifier`, `check_issue` and `decide`: all inputs
- the 23 functions of `spec/registration.lyr` and `spec/request.lyr`, which judge client registrations and authorization requests: all inputs
- other functions and constants derived from `spec/`: representative inputs

All languages share the [representative inputs](#representative-inputs).

The check fails if the comparison omits any function, constant or primitive that the JSON declares. `judge` and `choose` of `spec/` are expanded into their callers, so the check does not compare them by name.

The check also fails if a table in a result has a key that the check does not compare. For TypeScript, the check also fails if a call changes its input.

A result can hold a table inside a record or a sum type. The check program reads every such table of a result through its generated function at every compared key. The Lyren checker then replaces every table in the rule result and in the observed result by a table that gives the entry at one key, and compares the two values. A table inside another table gets its own key. The check program therefore compares every field of the value and every compared key of every table.

`match_number` is compared for every kind of identifier that the generated code uses, and for rounds.

The comparisons are split into modules of `cases_N.lyr`. A module can be beyond the capacity of the Lyren checker. `scripts/check-cases.sh` then checks the module as two halves, so no comparison is dropped.

`scripts/check-codegen.sh` also confirms that `generated/typescript/exchange.ts`, `generated/rust/src/exchange.rs` and `generated/blood/exchange.blood` are identical to the generator output. `scripts/check-codegen-rules.sh`, `scripts/observe-rust.sh` and `scripts/observe-blood.sh` read these committed files and do not run the generator.

Developers write `Cargo.toml`, `rust-toolchain.toml`, `src/lib.rs` and `tests/` in `generated/rust/` by hand. Developers also write `package.blood` and `exchange_tests.blood` in `generated/blood/` by hand.

### Representative inputs

`codegen/samples.ts` creates the representative inputs from the types and signatures in `generated/program/exchange.json`. It takes the sample numbers of each kind from `NUMBERS`, so a new kind of identifier or number needs a line there.

The automatic inputs of a function combine the chosen values of its parameters as follows:

- All combinations, if there are 64 or fewer, or if every parameter is a sum type whose constructors take no argument
- Otherwise, combinations that contain every pair of values of two parameters at least once

Records inside records multiply the number of their values. The following two limits therefore reduce the values:

- A record type with more than 64 values keeps a subset. The subset has every constructor and every number that appears at any place of any value.
- The parameters of a function get fewer values if the values would need more than 400 rows, or if the rows would need more than 1200 comparisons. The subset of each parameter still has every constructor and every number.

A record with tables, such as `state`, gets values in which every key of a table holds the same entry. The entries of such tables cover every constructor. They also include entries that differ from the first one in a single field of a sum type, such as a revoked token. Their times end at 3, and the time of the record is 2, 3 or 4. The inputs therefore include a token that is refused only because it has expired or only because it is revoked.

`codegen/cases.ts` can give hand-written inputs for a function or a table. They replace the automatic inputs of that function or table. Write them only when the automatic inputs do not reach a branch, or to detect more errors. To keep the automatic inputs too, include the result of `automaticCases(program)(name)` in the entry.

The inputs of the rules for sessions and sign-in keep the automatic inputs and add hand-written ones. The hand-written inputs cover the following situations, which the automatic inputs do not build reliably:

- a session past only its idle deadline or only its expiry, just before, at and just after that time
- a sign-in sent again, where the number of the first response equals the number of the cookie, the candidate, the spare or none of them
- a candidate that is the number of a finished session, and a candidate and a spare that are both in use
- a sign-in that ends both the session of the login and the session of the cookie
- a code and a token that differ from their session only in the user, only in the client or only in the session

The inputs of the rules for sign-in attempts also keep the automatic inputs and add hand-written ones from `codegen/attempt-cases.ts`. The automatic values do not put a count next to its limit, or a return next to the record that it names. The hand-written inputs cover the following situations:

- a source and a pair below and at their limits, and a limit of 0
- a window that ends just before, at and just after the current time
- a return whose end or round differs from the record
- a source and a pair that have different records under the same number
- a table without a record for the number

### Declarations in JSON

The programs that compare the run results are written in TypeScript and use no code of the generator. They read the types, the signatures of the functions and the tables from the JSON files in `generated/program/`. The programs also derive the names in the generated code on their own, in `codegen/names.ts`. The repository commits the following files:

- `exchange.json`: the declarations of the generated code. The comparison on representative inputs and the branch coverage test read this file
- `redemption.json` and `issue.json`: the declarations of `spec/redemption.lyr` and `spec/issue.lyr`. The comparison on all inputs reads these files

`scripts/check-codegen.sh` detects a committed JSON file that differs from the generator output. It compares all three files.

The generator could omit a declaration from the JSON. The programs for the comparison on representative inputs therefore also check the generated code against `exchange.json`:

- TypeScript: the check fails if the module exports a value that the JSON does not declare. The functions that create identifiers, times, durations, counts and rounds are exceptions
- Rust: the check fails if the code has a public function that the JSON does not declare, a public item other than a function, a struct or an enum, or an unknown public method. The check also fails if the code and the JSON disagree on whether a function returns `Result`
- Blood: the check fails if the code has a public function that the JSON does not declare or an item of an unknown form. The functions that create identifiers, times, durations, counts and rounds and the functions that read their values are exceptions. The check also fails if the code and the JSON disagree on whether a function can fail, which the code expresses with `fails`

These checks do not compare the types, constructors, fields or parameter types in the JSON with the generated code. A public struct or enum that the JSON does not declare therefore does not make the Rust check fail.

The programs for the comparison on representative inputs also read the sources in `spec/` themselves. The check fails if `exchange.json` lacks a public definition of `spec/` that is not a type. The only exceptions are `choose` and `judge`, which `codegen/inventory.ts` lists.

See [Generating and checking code](development.md#generating-and-checking-code) for the command that regenerates these files.

See [Limitations](limitations.md) for what the checks do not guarantee.
