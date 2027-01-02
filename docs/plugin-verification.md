# Plugin verification

English | [日本語](ja/plugin-verification.md)

## Overview

The modules in `plugins/lyren/` define the requirements of a plugin that stores authorization codes as Lyren types. A theorem proves the following property of every storage method that meets the requirements. In every order in which the operations of multiple requests interleave, at most one request succeeds in exchanging the same authorization code.

The Lyren checker checks a model of a storage method. The Lyren checker does not check implementations in languages such as Rust or TypeScript.

For plugin verification, the repository contains the following:

- the model of storage methods
- the requirements
- the theorem
- example storage methods and a check script
- a [Rust contract](#rust-contract) for plugins, a PostgreSQL plugin and their checks
- a [TypeScript contract](#typescript-contract) for plugins and its checks

No check connects the model to the Rust contract.

## Requirements

A storage method is a value of the type `plugin l`, where `l` is the type of the state of one request. A value of `plugin l` has four fields:

- `begin`: the first state of a request
- `next`: a function that takes the number and the state of a request and returns the next operation
- `resume`: a function that takes a state and the response to an operation and returns the next state
- `answer_of`: a function that takes a state and returns an answer

An answer is `pending`, `granted` or `refused`. The answer `granted` means that the exchange succeeded.

The requirements are the type `disciplined`, which has three conditions:

- `fresh`: the answer in the first state is not `granted`.
- `no_write`: the storage method never makes an unconditional write.
- `earned`: the answer after `resume` is `granted` only if the answer before `resume` was already `granted` or the response is `claimed`. The response `claimed` means that a conditional update succeeded.

`plugins/lyren/safety.lyr` defines the requirements as follows:

```
let {pub} disciplined : forall {l : type 0} -> plugin l -> type 0 :=
  | p -> (
    fresh : p.answer_of p.begin = granted -> 1 <= 0,
    no_write : forall (i : nat) (x : l) (v : row) -> p.next i x = write v -> 1 <= 0,
    earned : forall (x : l) (r : response) -> p.answer_of (p.resume x r) = granted ->
      either (p.answer_of x = granted) (r = claimed)
  )
```

`1 <= 0` is a false proposition, so `A -> 1 <= 0` states that `A` does not hold. `either A B` states that at least one of `A` and `B` holds.

None of the three conditions mentions concurrent execution. The conditions refer only to the fields of one storage method. The author of a storage method therefore does not need to write a proof about concurrency. The proofs in `safety.lyr` cover every execution order.

## Model

`plugins/lyren/interleaving.lyr` defines the model.

### Row and operations

The only shared storage in the model is `stored`, which is the row of one authorization code. The row has one of the following values:

- `unused`: no request has used the code.
- `used i`: request `i` has used the code.

The function `next` returns one of four operations. In the following list, `i` is the number of the request that runs the operation.

- `read`: reads the row. The response is `saw v`, which holds the current value `v` of the row.
- `write v`: writes `v` regardless of the current value of the row. The response is `wrote`.
- `claim`: changes the row to `used i` only if the row is `unused`, and then returns `claimed`. If the row is already used, `claim` does not change the row and returns `missed`.
- `rest`: does not access the row. The response is `quiet`.

`claim` corresponds to an SQL `UPDATE` that updates only an unused row.

### Execution order

The model numbers the requests with natural numbers. Every request starts in the state `begin`, and the row starts as `unused`.

The function `schedule : nat -> nat` determines which request runs each step. In one step, the request that `schedule` selects runs one operation. The model passes the response to `resume` and updates the state of the request. `run p schedule n` returns the row and the request states after `n` steps of the storage method `p`.

## Theorem

The theorem `at_most_one_winner` in `plugins/lyren/safety.lyr` proves that a storage method `p` has the property `at_most_one_ever` if `p` meets `disciplined`.

```
let {pub} at_most_one_ever : forall {l : type 0} -> plugin l -> type 0 :=
  | p ->
    forall (schedule : nat -> nat) (n delay i j : nat) ->
      p.answer_of ((run p schedule n).requests i) = granted ->
      p.answer_of ((run p schedule (later n delay)).requests j) = granted -> i = j
```

`later n delay` is the sum of `n` and `delay`. The property states that `i` and `j` are the same request if both of the following hold:

- The answer of request `i` is `granted` after `n` steps.
- The answer of request `j` is `granted` after `n + delay` steps.

`delay` is any natural number. The theorem therefore also excludes a different request that succeeds at a later time. `schedule` is any function, so the theorem applies to every execution order.

## Examples

### Conditional update

The storage method `conditional_update` in `plugins/lyren/conditional_update.lyr` meets the requirements.

A request of `conditional_update` first runs `claim`. The answer becomes `granted` if the response is `claimed`, and `refused` otherwise. After the request has an answer, the request runs only `rest`.

The module proves the following:

- `conditional_update_disciplined`: `conditional_update` meets `disciplined`.
- `conditional_update_wins_once`: at most one request of `conditional_update` succeeds.
- `conditional_update_grants`: request `0` succeeds after request `0` runs one step.

`conditional_update_grants` shows that an execution with a successful request exists.

### Read, then write

The storage method `read_then_write` in `plugins/lyren/read_then_write.lyr` does not meet the requirements. A request first reads the row. If the row is `unused`, the request runs `write (used i)` and succeeds after the request receives `wrote`. If the row is already used, the storage method refuses the request.

`write` is an unconditional write, so `read_then_write` does not meet `no_write`.

Two requests both succeed in the following order:

1. Request `0` reads the row.
2. Request `1` reads the row.
3. Request `0` writes the row.
4. Request `1` writes the row.

Both requests read `unused`, so both requests proceed to the write.

The module proves the following:

- `first_is_granted` and `second_is_granted`: requests `0` and `1` both succeed in the order above.
- `read_then_write_wins_twice`: `read_then_write` does not have the property `at_most_one_ever`.
- `read_then_write_not_disciplined`: `read_then_write` does not meet `disciplined`.

## Checks

`scripts/check-plugins.sh` checks the following:

1. Every module directly under `plugins/lyren/` passes the Lyren checker.
2. The Lyren checker rejects `plugins/lyren/rejected/read_then_write_disciplined.lyr`, which tries to prove that `read_then_write` meets `disciplined`. The checker must report only the one expected error.
3. The proof of the lemma `keeps_used` in `safety.lyr` fails after `plugins/mutations/claim-used-row.patch` changes the meaning of `claim`. With the patch, `claim` also overwrites a used row and returns `claimed`.

The script also checks the counterexample `plugins/mutations/claim-used-row.lyr` against the patched model. The counterexample shows that two requests of `conditional_update` both succeed in the patched model.

### Commands

You need the following tools:

- Lyren, which you install with `toolchain/install.sh`. The script runs the `lyr` command, so `lyr` must be on `PATH`.
- `git`
- Docker on macOS

Run the following commands from the repository root. Install Lyren first:

```sh
sh toolchain/install.sh "$HOME/lyren"
```

Run the checks on Linux x86_64:

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-plugins.sh
```

Run the checks on macOS with Docker:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-plugins.sh
```

## Rust contract

The crate in `plugins/rust/contract/` defines the contract of a plugin that stores authorization codes and tokens. The crate in `plugins/rust/postgres/` is a plugin for PostgreSQL. Both crates use the [generated Rust](code-generation-rust.md).

A plugin implements the four operations `issue`, `find`, `exchange` and `revoke` and the conversion between a grant and its stored form. A grant holds the client, the expiry time, the OAuth version, the presence of `code_challenge` and the kind of the client. A plugin must return every field as the plugin received it. The presence of `nonce` is not part of a grant, because the rules use `nonce` only when the code is issued.

The host calls `rule` for every request, so the generated rules make every decision. `rule` also calls `check_issue`, and the host refuses an issue without a required `code_challenge` with `invalid_request`.

The host repeats a storage operation up to five times per request in the following cases:

- The database aborted the operation with a serialization failure.
- The connection was lost during `find` or `revoke`. `find` only reads, and a second `revoke` of the same token has the same result as the first.

The host does not repeat `issue` or `exchange` after a lost connection, because the result of the write is unknown. The host then returns an error.

The provider accepts a plugin only with a verification record for the current sources and for the same storage type and codec type. `scripts/verify-plugin.sh` writes the record only if the build, the tests, the Kani harnesses and the conformance tests all pass. The conformance tests run against a real database and include the following:

- the results of the four operations
- a comparison with the generated rules on pseudo-random operations
- concurrent exchanges of one code
- every version, value of `code_challenge` and client kind, read back through a second connection
- codes, clients and tokens with NUL, with non-ASCII text and with 5000 bytes

### Supported configurations

`plugins/rust/contract/src/scope.rs` defines the configurations in which a record is valid. The record tool first checks the configuration. If one of the following conditions does not hold, the tool writes no record and reports that condition:

- The target is `x86_64-unknown-linux-gnu`. The CI of this repository runs the checks only on this target.
- The plugin is a member of the workspace `plugins/rust/` in the same copy of the repository as the verification script. The plugin and the contract therefore share one `Cargo.lock`.
- The plugin links the contract in `plugins/rust/contract/` of that copy, and no other package with the name `saniwa-lyren-plugin`.
- Every other package comes from crates.io or from a local directory. Git repositories and other registries are not supported.
- No two local packages have the same name.
- The directories of the local packages contain only regular files and directories. Symbolic links are not supported.

The library of the plugin must keep the default name, which Cargo derives from the package name. The storage must use a codec that `verify_codec!` names, and the macro must be called in the library of the plugin. The macro connects the codec type with the full module path of its Kani harness. A codec with the same name in another module does not compile as the codec of a storage.

A build outside these configurations still succeeds, so that the development feature works there. In such a build, `verified` returns an error with the reason. `verified` also returns an error if the target of the build is not the target in the record.

### Inputs of the record

The digest in the record covers the following inputs:

- every file of the plugin and of every local package in its dependencies. The list of packages includes the dependencies of every target and every feature of the plugin. Hidden files are included
- the `Cargo.toml` of the workspace of each of these packages
- `Cargo.lock` of the workspace of the plugin
- `rust-toolchain.toml`

The digest excludes only `.git`, `target`, `verification.record` and `.verification.record` directly under the directory of a package.

The build script of the plugin calculates the digest again with `cargo tree`. Cargo needs the packages of every target for this command. Run `cargo fetch --locked` before an offline build.

### PostgreSQL plugin

The PostgreSQL plugin stores each identifier as bytes. The key of a row is the SHA-256 hash of the identifier, and every lookup also compares the identifier itself. `create_tables` takes an advisory lock, so several processes can call it at the same time.

If the PostgreSQL plugin loses its connection, the operation returns `ConnectionLost`, and the result of a write is unknown. The plugin itself does not run the operation again. The next operation opens a new connection. If the plugin cannot open the new connection, the operation did not run, and the plugin returns the error of the connection.

### Checks of the PostgreSQL plugin

`scripts/check-plugins-rust.sh` runs the verification of the PostgreSQL plugin. The script also applies each patch in `plugins/rust/mutations/` and confirms that the checks detect the violation. The script needs Cargo, Clippy, `cargo-kani` and `git`. The script also needs a PostgreSQL server in `SANIWA_LYREN_POSTGRES` or Docker:

```sh
sh scripts/check-plugins-rust.sh
```

### Limitations of the Rust contract

The Rust contract has the following limitations:

- The checks find mistakes. The checks do not stop a malicious plugin or a forged record.
- A record applies only to builds in the workspace `plugins/rust/`. A build from another workspace can resolve other dependency versions than the verified `Cargo.lock`, and the check does not see them.
- The check does not see files that a build reads outside the directories of the local packages, or files under the excluded names.
- The check does not see a copy of the contract under another package name.
- The concurrent tests do not cover every order of operations.
- Kani checks client identifiers of up to four bytes.
- The digest does not cover `.cargo/config.toml`, environment variables such as `RUSTFLAGS` or the Cargo features that a build enables.
- The PostgreSQL plugin does not support TLS.
- The PostgreSQL plugin stores identifiers without encryption.
- The PostgreSQL plugin needs PostgreSQL 12 or later. The checks run only on PostgreSQL 16.
- The PostgreSQL plugin does not migrate existing tables.

## TypeScript contract

The directory `plugins/typescript/contract/` defines in TypeScript the same four operations as the Rust contract: `issue`, `find`, `exchange` and `revoke`. The operations return results and errors as values. The user of a plugin can choose the types of the attributes that the plugin attaches to a code and to an exchange. The function `connect` of the contract connects a plugin only if the plugin has a [verification record](#verification-record).

### Operations and retries

The host retries storage operations up to five times in total per request. After a conflict with another request, the host reads the code again up to three times.

- The host retries every operation after a serialization failure.
- The host retries `find` and `revoke` after a lost connection.
- The host does not retry `issue` or `exchange` after a lost connection, because the result of the write is unknown.

The host does not wait between retries. The Rust contract has the same limits, and the Rust host also does not wait between retries.

The host returns an error when a request exceeds a limit:

- If the request exceeds the limit of reads after conflicts, the host returns the error `contention`.
- If the request exceeds the limit of retries, the host returns the last storage error and the stage in which the error occurred. The stage is find, write or revocation.

The caller must not treat such an error as a success or as a refusal. The caller must answer with a server error. If a request reaches the limit during the revocation, the token can remain valid. When the same code is presented again, the host tries the revocation again.

The contract has two forms of storage:

- `Storage`: the operations are asynchronous.
- `TransactionStorage`: the operations run inside a synchronous transaction of the caller. If an operation returns an error, the caller must roll back the transaction.

When the generated rules detect a replay of a code, the host revokes the token. The result that the host returns depends on the form of storage:

- `Storage`: the host returns the result `revoked`, which is a refusal with a revocation, only after the revocation succeeds.
- `TransactionStorage`: when the host returns, the transaction of the caller has not yet committed the revocation. The host therefore returns the result `revocation_to_commit`, which differs in kind from the ordinary refusal `refused`. The refusal is in the field `refusalAfterCommit`, so the type check rejects code that reads it as an ordinary refusal. The caller must commit the transaction before the caller answers with the refusal. If the caller rolls back the transaction, the rollback cancels the revocation and the token stays valid.

The host uses only a code that the content of an issue or an exchange contains. The decision function returns no code, and the host attaches the code to the record. The decision function therefore cannot create a record for a different code.

The function `separately` runs each operation of a `TransactionStorage` in one transaction. `separately` requires an argument that is a function to convert a database exception into a `StorageError`. The conversion function must return `serialization` only if the transaction wrote nothing. The conversion function must return `connection_lost` if the result of the commit is unknown. If the conversion function cannot convert an exception, the caller of `separately` receives the exception unchanged.

### Retention of rows

A plugin may delete an unused code after the code expires. The host exchanges neither an expired code nor a code that does not exist.

A plugin must keep the records of a used code and of its token until the time at which the token is no longer accepted. When the code is presented again, the host uses the used code to find the token and revokes the token.

The expiry time of the token determines this time, and the expiry time of the code does not. The types of the contract do not hold the expiry time of a token. The user of the plugin therefore passes the expiry time of the token to the plugin as an attribute. If the user cannot pass this expiry time, the plugin must not delete these rows.

A plugin must not delete the record of a token before the plugin deletes the record of the code. If the plugin deletes the record of the token first, the revocation on a replay results in `token_not_recorded`, and the host returns an error.

### Comparison with the Rust contract

| Guarantee | Rust | TypeScript |
| --- | --- | --- |
| Results of the four operations | tested | tested |
| Concurrent exchanges of one code | tested | tested |
| Every order of the operations of two exchanges | not checked | tested |
| Concurrent issues of one code | not checked | tested |
| Transitions of the host | checked within bounds (Kani) | tested |
| Conversion of every grant to its stored form | checked within bounds (Kani) | tested with samples |
| Connection only with a record | yes | yes |
| Comparison of the record with the sources | connection | bundle |

In Rust, the build script of the plugin calculates the hash of the inputs, and the program compares this hash with the record when it connects. In TypeScript, the program does not compare the hash when it connects. The demo compares the hash before wrangler bundles the Worker.

The TypeScript contract has no check that corresponds to the Kani harnesses. Every check of the TypeScript contract is a test on selected inputs, and no test confirms a property for all inputs. The documentation and the reports of results therefore describe the TypeScript guarantees as "tested", not as "checked". TypeScript does not check types at run time. Code that uses a type assertion or `any` can therefore bypass the types of the contract.

### Conformance tests

To run the conformance tests, pass to `conform` a function that opens a connection to the plugin and the conversion between a grant and the attributes of the plugin. The tests include the following:

- the results of the operations
- a comparison with the generated rules
- concurrent issues of the same code
- every order of the operations of two exchanges
- concurrent exchanges
- a replay during an exchange
- the boundary of the expiry time, and reading again through another connection
- identifiers of codes and of tokens with NUL, with non-ASCII text and with 5000 characters
- identifiers of codes and of tokens that differ only in letter case, trailing whitespace or Unicode normalization, which the plugin must treat as different identifiers

The tests that confirm that rows remain use an expiry time far in the future. A plugin that deletes expired rows can therefore run these tests. The conformance tests close every connection that the tests open.

In a test of concurrent requests, serialization failures can continue until a request reaches the limit of retries. The conformance tests count such a request as `unsettled`, not as a violation. The conformance tests also test the stored state in this case. The conformance tests report a violation if every attempt has an `unsettled` request.

The conformance tests can compare attributes that consist of primitives, plain objects, arrays and typed arrays. The conformance tests report any other value, such as a `Date`, a `Map` or a `Set`, as a violation.

The tests of this repository confirm that the conformance tests detect the broken implementations in `plugins/typescript/contract/testing/broken.ts`.

### Verification record

The function `connect` in `plugins/typescript/contract/verified.ts` accepts only a plugin that `Verified.of` has accepted. `Verified.of` returns an error in the following cases:

- There is no record.
- The record cannot be read.
- The configuration in the record is not the [supported configuration](#supported-configuration).
- The record names another plugin.
- The record lacks an item of the conformance tests, repeats an item or has fewer runs of an item than the default number.

The verification writes a record only if every item of the conformance tests completes the default number of runs without a violation and without an `unsettled` request.

The function `connectUnverified` in `plugins/typescript/contract/development.ts` connects a plugin without a record for development and tests. `connectUnverified` returns a different type from the type that `connect` returns. `demo/check-layout.sh` rejects an import of `development.ts` by the demo Worker.

To write the record, run `pnpm verify:plugin` in `demo/`. `pnpm build` also runs this command as its last step. The command runs the conformance tests inside a Durable Object on workerd and writes `demo/worker/generated/code-storage.verification.json`. The command deletes the previous record first, so a failed verification leaves no record.

`node scripts/verify-plugin.ts check` compares the record with the current sources and configuration. `build.command` in `demo/worker/wrangler.jsonc` runs this comparison. Wrangler therefore compares them before it bundles the Worker for `pnpm dev` and for a deployment.

The hash in the record covers the following inputs:

- every file that relative imports reach from `demo/verification/worker.ts`, including that file
- `demo/verification/wrangler.jsonc`
- `demo/pnpm-lock.yaml`
- `demo/scripts/verify-plugin.ts`

`node scripts/verify-plugin.ts inputs` lists these files. The verification fails if the script cannot follow an import, such as a dynamic `import()`. The verification also fails if `demo/worker/wrangler.jsonc` and `demo/verification/wrangler.jsonc` have different compatibility settings.

### Supported configuration

The value `SUPPORTED` in `plugins/typescript/contract/scope.ts` defines the only configuration in which a record is valid:

- the runtime workerd, version 1.20261217.1
- the compatibility date 2026-12-01
- the compatibility flag `nodejs_compat`
- the storage of a Durable Object that uses SQLite

The verification writes no record in any other configuration. `connect` also requires a plugin whose storage is a `TransactionStorage`. A plugin with the asynchronous `Storage` can run the conformance tests, but a record does not apply to the plugin, and `connect` cannot connect the plugin.

### Durable Object plugin

`demo/worker/plugins/authorization-code.ts` is a plugin that stores authorization codes and tokens in the SQLite database of a Durable Object. `demo/worker/app/provider/code-storage.ts` gives the plugin the conversion between codes and rows. Every operation of the plugin is synchronous, and no operation has an `await` between a read and a write. Another request therefore cannot interrupt an operation. In the demo, the operations run in the same transaction as the other writes of the issue or the exchange. If an operation returns an error, the demo rolls back the transaction.

`demo/scripts/check-plugin-mutations.sh` applies each patch in `plugins/typescript/mutations/` to a copy of the code and confirms that the conformance tests detect the error. The patches introduce errors into the plugin or into the conversion in `code-storage.ts`.

### Checks

Run the following commands from the repository root. The checks need neither Lyren nor a database.

```sh
pnpm install --frozen-lockfile
pnpm typecheck
sh scripts/check-plugins-typescript.sh
```

To verify the Durable Object plugin and to run the mutation check, run the following commands in `demo/`. The commands need Node.js 24 or later, pnpm and `git`. `pnpm verify:plugin` does not need Lyren. `pnpm build`, which also runs the verification, needs Lyren.

```sh
pnpm install --frozen-lockfile
pnpm verify:plugin
sh scripts/check-plugin-mutations.sh
```

### Limits of the TypeScript contract

The TypeScript contract has the following limits:

- The test of every order covers only the orders in which one operation finishes before the next operation starts. Only the tests of concurrent issues and exchanges examine an interruption in the middle of an operation, and these tests do not examine every interruption.
- A time is an integer up to 2^53-1.
- The tests do not use identifiers that contain an unpaired surrogate. A plugin that converts identifiers to UTF-8 for storage can store different identifiers as the same value.
- The conformance tests do not test a process or a database that stops in the middle of an operation.
- The conformance tests do not test the conditions of retention by letting time pass. The conformance tests only confirm that used rows with an expiry time far in the future remain. They do not detect a plugin that deletes a used code at the expiry time of the code. The tests of each plugin must cover this case.
- The tests do not detect a malicious plugin.
- The conformance tests do not test the conversion function that the caller passes to `separately`.
- The conformance tests do not test that the caller commits the transaction after the result `revocation_to_commit`.
- No check connects the Lyren model to the TypeScript contract.
- A record shows the result of the conformance tests on workerd on a local machine or in CI. The checks cannot confirm the version of workerd that Cloudflare runs in production.
- The demo compares the hash of the sources only before wrangler bundles the Worker. At run time, `Verified.of` checks only the record, its configuration, the plugin name and the items. `Verified.of` does not compare the hash of the sources.
- The record has no signature. The checks do not detect a forged record.
- `Verified.of` identifies a plugin only by its name. `Verified.of` cannot distinguish two different plugins with the same name.
- All connections that the conformance tests open on workerd belong to one Durable Object. The conformance tests therefore do not read a code or a token again after a restart. The demo tests on workerd confirm that sessions remain after a restart, but no test reads a code or a token again after a restart.
- The hash does not cover `demo/worker/app/provider/authorization-code.ts`, which passes the judgements of the issue and the exchange to the storage contract. The tests of the demo test these judgements.
- The caller is responsible for rolling back the whole transaction. The conformance tests run each operation in a separate transaction and do not test a transaction that holds several operations.
- The mutation check runs the conformance tests on `node:sqlite`, not on workerd. Only the mutation `revoke-does-nothing` also runs on workerd.

## Limitations

The following limitations apply to the Lyren model.

- The model assumes that no other operation interrupts a single operation. This assumption includes the conditional update `claim`.
- The checks do not confirm that the model corresponds to a database or an implementation.
- The model has only one authorization code.
- The requirements forbid every unconditional write. The theorem therefore does not cover a storage method that writes correctly in another way.
- The model does not include the expiry of authorization codes or the records of tokens.
- The theorem does not prove that some request eventually succeeds.
