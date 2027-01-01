# saniwa-lyren

English | [日本語](README.ja.md)

The purpose of this project is to make it possible to build an OpenID Provider that combines conformance to the standards with freedom of implementation.

saniwa-lyren is an experimental project that writes the rules of an OAuth 2.0 / OpenID Connect authorization server directly in [Lyren](https://github.com/lyren-lang/lyren). The project also keeps the proofs of these rules in Lyren. The Lyren rules are authoritative.

The project aims to generate implementations in several languages from these rules. The project plans the target languages in this order: Rust, Blood and TypeScript. The project leaves Go and Java for later work. So far, the repository generates Rust and TypeScript. The repository does not generate Blood yet.

The generated file `generated/typescript/exchange.ts` contains the types of the rules and the following definitions:

- `decide`: the decision function
- `check_redirect`: the function that checks `redirect_uri` for the OAuth version of the code
- `rule`: the function that returns a reply and at most one event
- `apply`: the function that applies an event to a state
- `initial`: the initial state

The generated file `generated/rust/src/exchange.rs` contains the Rust version of these types and definitions, which [Rust code generation](docs/code-generation-rust.md) describes.

The rules currently cover only the authorization code exchange. You cannot use saniwa-lyren as an authorization server.

## Properties

The model starts from an empty state and runs one command at a time. A command issues a code, requests an exchange or advances the clock. The theorems below are in `proofs/`.

- `at_most_once`: The rules exchange each code at most once.
- `replayed_tokens_are_revoked`: Once the rules record a replay of a code, every token issued from the code is revoked.
- `never_overwritten`: A later command never removes an issued token or changes its code or client.
- `expired_unused_changes_nothing`: A request with an expired and unused code changes nothing.
- `stranger_changes_nothing`: A request from a client other than the original one changes nothing, even for a used code.
- `owner_replay_is_detected`: The rules record a replay when the authenticated original client presents a used code, the `redirect_uri` check passes and the `code_verifier` matches. For a code issued under OAuth 2.1, an omitted `redirect_uri` also passes the check.
- `owner_wrong_redirect_changes_nothing` and `owner_wrong_verifier_changes_nothing`: A request from the original client with a mismatched `redirect_uri` or `code_verifier` changes nothing, even for a used code.
- `owner_omitted_redirect_is_invalid_request` and `owner_omitted_redirect_changes_nothing`: These theorems cover a request in which the original client presents a code issued under OAuth 2.0 without `redirect_uri`. If the client is authenticated, the rules return `invalid_request`. The request changes nothing, whether or not the client is authenticated.
- `accepted_only_on_exchange`: The rules accept an exchange request only if they exchange an unused code.
- `unauthenticated_gets_invalid_client`: An unauthenticated exchange request gets `invalid_client` and changes nothing.

The original client is the client that received the code.

## Mechanism

The rules in `spec/` take a state and a command. They return a reply and at most one event. A separate function applies the event to the state.

The reply is one of the following values:

- `accepted`
- `invalid_client`
- `invalid_grant`
- `invalid_request`
- `host_reused_number`

The value `host_reused_number` reports that the host chose a code or token number that is already in use. It is not an error for the client.

For an exchange request, the rules call the decision function `decide`. The function takes six facts. Five of the facts have two values. The remaining fact is the result of the `redirect_uri` check, which has three values: allowed, mismatched or missing. The function `check_redirect` derives this result from the OAuth version recorded for the code and the `redirect_uri` in the request.

The function `decide` returns one of the following results:

- `redeem`
- `report_replay`
- `reject_client`
- `reject_grant`
- `reject_request`

Lyren has a `dependent` dialect for proofs and a `full` dialect for executable programs. The two dialects share no modules. `runtime/redemption.lyr` therefore rewrites `decide` by hand. The agreement check compares the two versions on all 96 inputs:

1. The program `runtime/main.lyr` evaluates the runtime decision for every input.
2. The program prints the results as a table in the `dependent` dialect.
3. The `dependent` checker verifies a proof in `conformance/` that the table agrees with `spec/`.

`scripts/check.sh` also confirms that broken rules fail:

- Each patch in `mutations/runtime/` breaks the runtime decision. The agreement check must reject the result.
- Each patch in `mutations/spec/` breaks the authoritative rules. A specific lemma must fail and a counterexample must check.

### Differences between OAuth 2.0 and OAuth 2.1

When the rules issue a code, they record the OAuth version `oauth_2_0` or `oauth_2_1`. The rules use the recorded version when they process an exchange request. A later change to the client registration therefore does not affect an issued code.

Currently, only the handling of `redirect_uri` depends on the version. The rules require PKCE for both versions.

The rules check `redirect_uri` in a request from the authenticated original client as follows:

- If the request for an OAuth 2.0 code has no `redirect_uri`, the rules return `invalid_request` and change nothing.
- If the request for an OAuth 2.1 code has no `redirect_uri`, the rules allow the omission.
- If the request has a `redirect_uri`, the rules compare it for both versions. The rules return `invalid_grant` for a mismatch.

OAuth 2.1 is an Internet-Draft, not a published standard. The project refers to `draft-ietf-oauth-v2-1-18`. The model assumes OpenID Connect, where every authorization request contains `redirect_uri`.

### Code generation

The Lyren checker checks the modules in `spec/` and exports the checked terms through `lyr check --dependent --export`. The generator `codegen/main.ts` takes the rules from these terms and writes TypeScript and Rust. From the Lyren source, the generator reads only the names of public declarations and imports.

The checks of the generator have two stages:

1. Reading: The generator translates the rules that it has read back into Lyren. The Lyren checker verifies a proof that these rules equal the authoritative rules on all inputs.
2. Output: The check runs the generated TypeScript on representative inputs, and the Lyren checker compares each result with `spec/`. For `decide` and `check_redirect`, the check compares all inputs.

`scripts/check-codegen.sh` runs the reading check and compares `decide` and `check_redirect`. `scripts/check-codegen-rules.sh` runs the comparison on representative inputs.

The output check fails if the comparison omits a function or constant of `spec/`. A test in `pnpm test` confirms that the representative inputs run every branch of the functions generated from the rules. The test excludes the branches that throw on unexpected values.

The two scripts also confirm the following:

- The committed TypeScript in `generated/` is identical to the generator output.
- Each patch in `mutations/readback/` breaks the rules that the generator wrote back. The Lyren checker must reject the result.
- Each patch in `mutations/typescript/` breaks the generated TypeScript. The Lyren checker must reject the result.
- Each example in `codegen/unsupported/` passes the Lyren check. The generator must reject the example.

The Lyren rules represent identifiers and times as natural numbers. The generated TypeScript uses branded types instead:

- `AuthorizationCode`, `ClientId` and `TokenId` are separate branded string types.
- `Time` is a branded integer type.

`codegen/representation.ts` declares which kind of identifier or time each numeric record field and function parameter holds. A developer who adds a public function, constant or record to `spec/` must also declare it in this file. The generator reports an error in the following cases:

- A declaration is missing, or the file declares something that `spec/` does not contain.
- A rule compares identifiers of different kinds.
- A rule orders identifiers or calculates with them.

The generator handles sum types whose constructors take no argument or one argument, records, functions, case analysis and constants. The generator does not handle recursive types, type parameters, multiplication or `opaque` definitions. If the generator cannot handle a term, the generator reports an error and writes no output.

## Limitations

- The host supplies the following facts. The project does not verify how the host establishes these facts, including its string comparisons.
  - the result of client authentication
  - whether the request contained `redirect_uri`
  - the result of the `redirect_uri` comparison
  - the result of the `code_verifier` check
- The hand-written runtime code contains only the decision. The runtime agreement check therefore does not cover states, events or replies. The check compares only `decide` and does not cover `check_redirect`.
- The checks compare the generated `rule` and `apply` with `spec/` only on representative inputs. The checks do not guarantee agreement on all inputs.
- The only evidence for the TypeScript code that matches identifiers, compares times and updates tables is the comparison on combinations of small numbers.
- The checks cannot confirm that `codegen/representation.ts` assigns the correct kind of identifier to each field and parameter. A person must review these declarations.
- The generated `rule` does not call `decide`. `rule` contains the same case analysis, so the checks compare `decide` and `rule` with `spec/` separately.
- The model does not describe concurrent execution.
- The model does not distinguish public clients from confidential clients.
- The rules do not yet implement any difference in PKCE between OAuth 2.0 and OAuth 2.1.
- The model does not handle an authorization request without `redirect_uri`.
- The host chooses each token number. The rules exchange nothing if the number is already in use.
- The Lyren checker has a limited capacity. Larger rules may need a different proof structure.
- `scripts/check.sh` trusts `runtime/main.lyr`. This program prints the table and lists its input values by hand.
- `scripts/check-codegen.sh` trusts the programs in `codegen/` that read the export, write the output and compare the results. The script also trusts Node.js.
- `scripts/check-codegen.sh` checks only inputs that match the declared types. The proofs do not cover what the generated TypeScript does with other values.
- The Lyren export identifies a record field by its position. The generator takes field names from `codegen/representation.ts`. To find each position, the generator has the Lyren checker export a function that reads the field.
- The Lyren export contains no parameter names or comments. The generator therefore creates parameter names itself.
- The Lyren export expands function calls. The generator restores only some of these calls, so the generated code can repeat the case analysis of a called function.

## Layout

- `spec/`: authoritative state model and rules
- `proofs/`: theorems about the rules and concrete examples
- `runtime/`: hand-written decision and the program that prints its table
- `codegen/`: generator for TypeScript and Rust, its comparison programs, its tests, unsupported examples and misuse examples
- `generated/`: generated TypeScript and Rust
- `conformance/`: proofs of agreement between the tables and `spec/`
- `mutations/`: patches that break the rules, the runtime decision, the rules written back by the generator, the generated TypeScript or the generated Rust, and counterexamples for the broken rules
- `scripts/`: check scripts and generation script
- `toolchain/`: pinned Lyren version with install and Docker scripts

## Checks

The checks use Lyren `nightly-2026-12-31.244`. `toolchain/lyren.lock` pins this version and the SHA-256 hash of its Linux x86_64 archive. `toolchain/install.sh` downloads the archive and verifies the hash before unpacking it. GitHub Actions runs `scripts/check.sh` on every pull request and every push to `main`. GitHub Actions also runs `scripts/check-codegen.sh`, `scripts/check-codegen-rules.sh`, the type check and the generator tests.

Run the following commands from the repository root.

### Linux x86_64

You need `curl`, `git`, `sha256sum` and `tar`.

```sh
sh toolchain/install.sh "$HOME/lyren"
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check.sh
```

### macOS with Docker

You need Docker, `curl`, `tar` and either `sha256sum` or `shasum`.

```sh
sh toolchain/install.sh "$HOME/lyren"
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh
```

Without arguments, `toolchain/docker.sh` runs `scripts/check.sh` in a `linux/amd64` container. The container has no network access and mounts the repository read-only. The environment variable `LYREN_CONTAINER` changes the container name.

### Code generation checks

You need Node.js 24 or later and pnpm. Install Lyren with `toolchain/install.sh` as shown above.

Run the type check and the generator tests:

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
```

Check the generated TypeScript on Linux x86_64:

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-codegen.sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-codegen-rules.sh
```

Check the generated TypeScript on macOS with Docker:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen.sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen-rules.sh correct
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen-rules.sh mutations
```

To regenerate the TypeScript, write the output to a temporary file and then move the file. A direct redirection would empty the target file before the generator runs.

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

## License

saniwa-lyren is released under the [MIT License](LICENSE).
