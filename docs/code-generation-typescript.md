# TypeScript code generation

English | [日本語](ja/code-generation-typescript.md)

This document explains what the generated TypeScript contains, how it is checked and how to regenerate it. See [Code generation](code-generation.md) for the parts that all languages share.

## Generated file

The generated file `generated/typescript/exchange.ts` contains the types of the rules and the following definitions:

- `decide`: the decision function
- `rule`: the function that returns a reply and at most one event
- `apply`: the function that applies an event to a state
- `initial`: the initial state
- `authorizationCode`, `clientId` and `tokenId`: the functions that create identifiers
- `time`: the function that creates a time
- `stateCodesAt`: the function that reads one entry from the table of authorization codes
- `stateTokensAt`: the function that reads one entry from the table of tokens

The file also exports the functions that `rule` and `apply` use and the implementations of the primitives.

## Branded types and integer times

The generated TypeScript uses branded types for identifiers and times:

- `AuthorizationCode`, `ClientId` and `TokenId`: separate branded string types
- `Time`: a branded integer type

A creation function validates a value and returns a result of type `Parsed`. The result is `{ kind: "ok", value }` for an accepted value and `{ kind: "rejected" }` for a rejected one. The functions reject the following values:

- an empty string as an identifier
- a time that is not a safe integer of 0 or more

`pnpm typecheck` also checks that mixing up identifiers is a type error. `codegen/identifiers.types.ts` contains this check.

## Output check

`scripts/check-codegen.sh` runs the generated TypeScript, and the Lyren checker compares the results with `spec/`. The [Output check](code-generation.md#output-check) section of Code generation explains the inputs of the comparison and the conditions for failure.

See [Limitations](limitations.md) for what the checks do not guarantee.

## Branch coverage

A test in `pnpm test` confirms that the representative inputs run every branch of the functions generated from the rules. The test excludes the branches that throw on unexpected values.

## Rejection of broken TypeScript

Each patch in `mutations/typescript/` breaks the generated TypeScript. `scripts/check-codegen.sh` confirms that the Lyren checker rejects the result.

- Patches whose names start with `rule-` or `apply-`: checked by the comparison on representative inputs
- Other patches: checked by the comparison of `decide` on all inputs

## Regeneration

Set up Lyren and Node.js as described in [Development](development.md). Run the following commands from the repository root.

Write the output to a temporary file and then move the file to its destination. A direct redirection to the destination would empty the file before the generator runs. A failed generation would therefore leave an empty file.

Regenerate on Linux x86_64:

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/generate.sh > generated/typescript/exchange.ts.tmp &&
  mv generated/typescript/exchange.ts.tmp generated/typescript/exchange.ts
```

Regenerate on macOS with Docker:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/generate.sh > generated/typescript/exchange.ts.tmp &&
  mv generated/typescript/exchange.ts.tmp generated/typescript/exchange.ts
```
