# saniwa-lyren

saniwa-lyren is an experimental project that writes the rules of an OAuth 2.0 / OpenID Connect authorization server directly in [Lyren](https://github.com/lyren-lang/lyren). The project also keeps the proofs of these rules in Lyren. The Lyren rules are authoritative.

The project aims to generate implementations in various languages from these rules. So far, the repository generates TypeScript only for the decision function `decide` and for the setting: its types, its default value and the function that reads it. The generated TypeScript is in `generated/typescript/redemption.ts`. The repository does not generate the rules for states, events or replies yet.

The rules currently cover only the authorization code exchange. You cannot use saniwa-lyren as an authorization server.

## Properties

The model starts from an empty state and runs one command at a time. A command issues a code, requests an exchange or advances the clock. The theorems below are in `proofs/`.

### Every setting

- `at_most_once`: The rules exchange each code at most once.
- `replayed_tokens_are_revoked`: Once the rules record a replay of a code, every token issued from the code is revoked.
- `never_overwritten`: A later command never removes an issued token or changes its code or client.
- `expired_unused_changes_nothing`: A request with an expired and unused code changes nothing.
- `stranger_never_exchanges` and `stranger_gets_no_token`: A request from a client other than the original one exchanges nothing and issues no token.
- `stranger_unused_changes_nothing`: A request from another client with an unused code changes nothing.
- `owner_replay_is_detected`: The rules record a replay when the authenticated original client presents a used code with the matching `redirect_uri` and `code_verifier`.
- `owner_wrong_redirect_changes_nothing` and `owner_wrong_verifier_changes_nothing`: A request from the original client with a mismatched `redirect_uri` or `code_verifier` changes nothing, even for a used code.
- `accepted_only_on_exchange`: The rules accept an exchange request only if they exchange an unused code.
- `unauthenticated_gets_invalid_client`: An unauthenticated exchange request gets `invalid_client` and changes nothing.

The original client is the client that received the code.

### One setting

- `stranger_changes_nothing`: Under `reject_only`, a request from another client changes nothing.
- `reports_replay`: Under `revoke_tokens`, the rules record a replay for every authenticated request from another client with a used code.
- `stranger_replay_revokes`: Under `revoke_tokens`, an authenticated request from another client with a used code revokes the tokens issued from the code.

## Setting

One setting controls what the rules do when another client presents a used code. Neither value issues a token to that client.

- `reject_only`: The rules reject the request and keep the issued tokens. This value is the default.
- `revoke_tokens`: The rules reject the request and revoke the tokens issued from the code. The revocation requires an authenticated client.

`runtime/settings_text.lyr` describes what each value means for the user, the legitimate client and a third party. Each description names a theorem or says `not_modeled`.

## Mechanism

The rules in `spec/` take a state and a command. They return a reply and at most one event. A separate function applies the event to the state.

The reply is `accepted`, `invalid_client`, `invalid_grant` or `host_reused_number`. The last value reports that the host chose a code or token number that is already in use. It is not an error for the client.

For an exchange request, the rules call the decision function `decide`. The function takes the setting and six two-valued facts. It returns `redeem`, `report_replay`, `reject_client` or `reject_grant`.

Lyren has a `dependent` dialect for proofs and a `full` dialect for executable programs. The two dialects share no modules. `runtime/redemption.lyr` therefore rewrites `decide` by hand. The agreement check compares the two versions on all 128 inputs:

1. The program `runtime/main.lyr` evaluates the runtime decision for every input.
2. The program prints the results as a table in the `dependent` dialect.
3. The `dependent` checker verifies a proof in `conformance/` that the table agrees with `spec/`.

`scripts/check.sh` also confirms that broken rules fail:

- Each patch in `mutations/runtime/` breaks the runtime decision. The agreement check must reject the result.
- Each patch in `mutations/spec/` breaks the authoritative rules. A specific lemma must fail and a counterexample must check.

### Code generation

The Lyren checker checks `spec/redemption.lyr` and then exports the checked terms through `lyr check --dependent --export`. The generator `codegen/main.ts` reads these terms and writes TypeScript. The generator does not parse Lyren source.

The generator currently handles the following:

- types whose constructors take no argument or one argument
- functions and case analysis
- constants

The generator does not handle natural numbers, records, recursive types or `opaque` definitions. If the generator cannot handle a term, the generator reports an error and writes no output.

A separate agreement check compares the generated TypeScript with `spec/`:

1. The program `codegen/table.ts` runs the generated TypeScript on all inputs.
2. The program prints the results as a table in the `dependent` dialect.
3. The `dependent` checker verifies proofs in `conformance/` that the table agrees with `spec/`.

`codegen/table.ts` fails if the comparison omits any generated function or constant.

`scripts/check-codegen.sh` runs this agreement check. The script also confirms the following:

- The committed TypeScript in `generated/` is identical to the generator output.
- Each patch in `mutations/typescript/` breaks the generated TypeScript. The agreement check must reject the result.
- Each example in `codegen/unsupported/` passes the Lyren check. The generator must reject the example.

## Limitations

- The host supplies the results of client authentication, the `redirect_uri` comparison and the `code_verifier` check. The project does not verify how the host establishes these facts, including its string comparisons.
- The hand-written runtime code contains only the decision. The generated TypeScript contains only the decision and the setting. Neither of them handles states or events.
- The model does not describe concurrent execution.
- The model does not distinguish public clients from confidential clients.
- The host chooses each token number. The rules exchange nothing if the number is already in use.
- Neither agreement check covers the reply, because neither the runtime code nor the generated TypeScript contains the reply rules.
- The proofs are close to the capacity of the Lyren checker. Larger rules may need a different proof structure.
- `scripts/check.sh` trusts `runtime/main.lyr` and `runtime/evidence.lyr`. These programs print the table and the cited theorems. They list their input values by hand.
- `scripts/check.sh` verifies only that each cited theorem exists and checks. A person has to confirm that each description matches its theorem.
- `scripts/check-codegen.sh` trusts `codegen/table.ts`, `codegen/export.ts`, `codegen/lower.ts`, `codegen/typescript.ts` and Node.js.
- `scripts/check-codegen.sh` checks only inputs that match the declared types. The proofs do not cover what the generated TypeScript does with other values.
- The Lyren export contains no record field names, parameter names or comments. The generator therefore creates parameter names from type names.
- The Lyren export expands function calls. The generated `decide` therefore does not call `onOtherClientReplay` and instead contains the same case analysis.

## Layout

- `spec/`: authoritative settings, state model and rules
- `proofs/`: theorems about the rules and concrete examples
- `runtime/`: hand-written decision, setting descriptions and the two printing programs
- `codegen/`: TypeScript generator, its table program, its tests and unsupported examples
- `generated/`: generated TypeScript
- `conformance/`: proofs of agreement between the tables and `spec/`
- `mutations/`: patches that break the rules, the runtime decision or the generated TypeScript, and counterexamples for the broken rules
- `scripts/`: check scripts and generation script
- `toolchain/`: pinned Lyren version with install and Docker scripts

## Checks

The checks use Lyren `nightly-2026-12-31.244`. `toolchain/lyren.lock` pins this version and the SHA-256 hash of its Linux x86_64 archive. `toolchain/install.sh` downloads the archive and verifies the hash before unpacking it. GitHub Actions runs `scripts/check.sh` on every pull request and every push to `main`. GitHub Actions also runs `scripts/check-codegen.sh`, the type check and the generator tests.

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

Without arguments, `toolchain/docker.sh` runs `scripts/check.sh` in a `linux/amd64` container. The container has no network access and mounts the repository read-only.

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
```

Check the generated TypeScript on macOS with Docker:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen.sh
```

To regenerate the TypeScript, write the output to a temporary file and then move the file. A direct redirection would empty the target file before the generator runs.

Regenerate on Linux x86_64:

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/generate.sh > generated/typescript/redemption.ts.tmp &&
  mv generated/typescript/redemption.ts.tmp generated/typescript/redemption.ts
```

Regenerate on macOS with Docker:

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/generate.sh > generated/typescript/redemption.ts.tmp &&
  mv generated/typescript/redemption.ts.tmp generated/typescript/redemption.ts
```

## License

saniwa-lyren is released under the [MIT License](LICENSE).
