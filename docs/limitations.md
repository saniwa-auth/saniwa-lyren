# Limitations

English | [日本語](ja/limitations.md)

This document lists what the model does not cover and what the checks do not guarantee. It also lists the assumptions of the checks and the constraints of the tools.

## Outside the model

- The model in `spec/` does not describe concurrent execution. [Plugin verification](plugin-verification.md) covers concurrent requests with a separate model.
- The model does not distinguish public clients from confidential clients.

## Values supplied by the host

[Rules](rules.md#host) describes the host and the values that the host supplies. The project does not verify how the host determines the following values:

- the result of client authentication
- the result of the `redirect_uri` comparison
- the result of the `code_verifier` check
- the numbers of codes and tokens

The project also does not verify the string comparisons of the host.

## What the checks do not guarantee

[Verification](verification.md), [code generation](code-generation.md) and [TypeScript code generation](code-generation-typescript.md) describe the checks.

- The hand-written runtime code contains only the decision. The runtime agreement check therefore does not cover states, events or replies.
- The checks compare the generated `rule` and `apply` with `spec/` only on representative inputs. The checks do not guarantee agreement on all inputs.
- The only evidence for the generated code that matches identifiers, compares times and updates tables is the comparison on combinations of small numbers.
- The checks cannot confirm that `codegen/representation.ts` assigns the correct kind of identifier to each field and parameter. A person must review these declarations.
- `scripts/check-codegen.sh` checks only inputs that match the declared types. The proofs do not cover what the generated TypeScript does with other values.

See [Rust code generation](code-generation-rust.md#limitations) for the limitations specific to Rust.

## Assumptions of the checks

- `scripts/check.sh` trusts `runtime/main.lyr`. This program prints the table and lists its input values by hand.
- `scripts/check-codegen.sh` trusts the programs in `codegen/` that read the export, write the output and compare the results. The script also trusts Node.js.

## Constraints of the checker and the generator

### Lyren checker

- The Lyren checker has a limited capacity. Larger rules may need a different proof structure.

### Generator

- The generated `rule` does not call `decide`. `rule` contains the same case analysis, so the checks compare `decide` and `rule` with `spec/` separately.
- The Lyren export identifies a record field by its position. The generator takes field names from `codegen/representation.ts`. To find each position, the generator has the Lyren checker export a function that reads the field.
- The Lyren export contains no parameter names or comments. The generator therefore creates parameter names itself.
- The Lyren export expands function calls. The generator restores only some of these calls, so the generated code can repeat the case analysis of a called function.
