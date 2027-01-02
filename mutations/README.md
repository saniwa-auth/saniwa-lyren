# Mutations

English | [日本語](README.ja.md)

This directory contains small, deliberate mistakes. The check scripts apply each mistake to a temporary copy and confirm that the check fails. Without them, a check that accepts everything would go unnoticed, because it passes in normal use. The patches are never applied to the repository itself.

## Directories

- `spec/`: mistakes in the rules. A theorem in `proofs/` must fail. This shows that the theorems are strong enough to rule out the mistake. Each `.patch` has a `.lyr` file of the same name with a counterexample, which proves that the changed rules really behave wrongly.
- `readback/`: mistakes in how the generator reads the rules. The proof that compares the result with `spec/` must fail. `drop-declaration` leaves out a constant together with its proof, and the comparison of the proved names with `generated/program/exchange.json` must find it.
- `typescript/`, `rust/` and `blood/`: mistakes in the generated code. The comparison with `spec/` must fail. Files that start with `rule-` or `apply-` change the state transitions. The other files change the individual decisions.
- `standards/`: mistakes in the declarations in `standards/` and in the generated tables, and a rule that no claim uses. `scripts/check-standards.sh` must fail.

The mutations of the plugin model are in [`plugins/mutations/`](../plugins/mutations/).

## Scripts

- `scripts/check.sh`: `spec/`
- `scripts/check-codegen.sh`: `readback/`, and the decisions in `typescript/`
- `scripts/check-codegen-rules.sh`: the state transitions in `typescript/`
- `scripts/observe-rust.sh` and `scripts/check-rust.sh`: `rust/`
- `scripts/observe-blood.sh` and `scripts/check-blood.sh`: `blood/`
- `scripts/check-standards.sh`: `standards/`

The scripts also require the expected error. A failure for another reason, such as a capacity limit of Lyren, does not count.

## When a patch no longer applies

A change to the rules or the generated code can make a patch fail to apply, and the check then stops. Recreate the patch so that it makes the same mistake in the new code. When you add a patch, also add its expected failure to the script if the script lists them by name.

See [Development](../docs/development.md) for the commands.
