# saniwa-lyren

English | [日本語](README.ja.md)

The purpose of this project is to make it possible to build an OpenID Provider that combines conformance to the standards with freedom of implementation.

saniwa-lyren is an experiment toward that goal. It writes the rules of an authorization server directly in [Lyren](https://github.com/lyren-lang/lyren), proves properties of the rules in the same language, and generates implementations from them. The Lyren rules are authoritative.

## Status

The rules cover parts of OAuth: the decision to issue an authorization code, the exchange of the code for a token, the decision to accept an access token, and the judgement of client registrations and of the redirect of an authorization request. The decision to issue a code checks only whether PKCE can be omitted and whether the code is already in use. It does not check the rest of the authorization request. The handling of `redirect_uri` and whether PKCE can be omitted follow OAuth 2.0 or the OAuth 2.1 draft, as recorded when the code is issued. The rules also limit the lifetime of an access token. The rules also define sessions, sign-in with consent, sign-out and a limit on sign-in attempts, and the generator also generates code for these parts.

Available now:

- Rules for the issuance and the exchange of codes and for some claims of an ID token, and machine-checked proofs about them
- Rules that limit sign-in attempts of a source and of a pair of a source and a user, and machine-checked proofs about them
- TypeScript, Rust and Blood generated from the rules
- Declarations of requirements from the standards, with propositions and proofs for some of them, and conformance tables generated from the declarations
- A CLI that [checks client definitions](docs/client-definitions.md). You build it from source
- A [demo](docs/demo.md) of an OpenID Provider for evaluation. You cannot use it for production authentication. It uses the generated TypeScript to judge authorization requests, sign-in, consent, sign-out, the issuance and the exchange of codes and the acceptance of access tokens. It also uses the generated TypeScript to determine the capabilities that the server metadata of Discovery publishes. The other processing, such as building screens and checking passwords, is hand-written, and the proofs do not cover it

Planned, but not available yet:

- **A working authorization server.** You cannot use saniwa-lyren as an authorization server or an OpenID Provider yet. The [design](docs/server.md) describes the plan.
- Rules with proofs for the user, the authentication time and the session in an ID token
- Rules with proofs for the rest of authorization requests
- Publication of the libraries of the generated code. The [libraries](docs/libraries.md) are prepared but not published, so you cannot install them yet
- Releases of the CLI, and CLI commands that verify storage plugins and other implementations

The [roadmap](https://github.com/saniwa-auth/saniwa-lyren/issues/27) lists the planned work and its order.

The proofs apply to the Lyren rules, not to the generated code. The check scripts compare the generated state transitions with the rules on representative inputs only, so agreement on every input is not guaranteed. See [Limitations](docs/limitations.md) for the full list.

## Proven properties

- A code is exchanged at most once.
- When a replay of a used code is recorded, every token issued from that code is revoked.
- A request from a client other than the one that received the code changes nothing.
- A request that presents an expired, unused code changes nothing.
- An access token that is revoked, has expired or belongs to an ended session is refused.
- An ended session never becomes ongoing again.
- The sign-in rules allow no code without a signed-in user and that user's consent.
- With a window of at least 1 and unchanged limits, the rules admit no more attempts of a source in one window than its limit.

A separate model covers concurrent requests. In this model, at most one request succeeds in exchanging the same code for every storage method that meets the stated requirements. The model assumes that nothing interrupts a conditional update, and the proof does not cover storage implementations. See [Plugin verification](docs/plugin-verification.md).

[Properties](docs/properties.md) lists the main theorems and their conditions.

## How it works

![Flow of generation and verification: a person compares the standards with propositions, Lyren checks that proofs about the rules show the propositions, the generator, written in Lyren, turns the rules into TypeScript and Rust, and Lyren compares the generator's reading and the generated output with the rules.](docs/images/flow.svg)

The rules in `spec/` are the source of truth. The generator in `codegen/lyren/` is a program written in Lyren. The generator reads the rules that the Lyren checker exports and writes TypeScript, Rust and Blood.

The results are checked as follows:

- **Conformance:** propositions state what the standards require, and proofs show that the rules satisfy them. So far, each of them covers only a part of its requirement. A person compares the propositions with the standards. The design decisions of this project and the effects of its choices are also declared, and some of them have propositions and proofs. See [Standards](docs/standards.md).
- **Reading check:** Lyren proves that the rules read by the generator equal the rules in `spec/`.
- **Output check:** Lyren compares the results of the generated code with the rules. See [Code generation](docs/code-generation.md).

## Check the proofs

Run the commands from the repository root.

On macOS, you need Docker, `curl`, `tar` and either `sha256sum` or `shasum`:

```sh
sh toolchain/install.sh "$HOME/lyren"
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh
```

On Linux x86_64, you need `curl`, `git`, `sha256sum` and `tar`:

```sh
sh toolchain/install.sh "$HOME/lyren"
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check.sh
```

The mutation tests print errors on purpose. The check passes if the last line is `OK`.

These commands check the rules in `spec/` and the theorems in `proofs/`. Separate scripts check the propositions about the standards, the model of concurrent requests and the generated code. See [Development](docs/development.md) for the commands.

## Documentation

- [Properties](docs/properties.md): the model and the proven theorems
- [Rules](docs/rules.md): the structure of the rules, replies and decisions
- [Client definitions](docs/client-definitions.md): the declarations of IdP settings and clients, and the CLI that checks them
- [Verification](docs/verification.md): the checks of the rules and the mutation tests
- [Plugin verification](docs/plugin-verification.md): the model of storage methods, the requirements and the theorem
- [Standards](docs/standards.md): the requirements of the standards, the design decisions, the propositions and the conformance tables
- [Code generation](docs/code-generation.md): the generator and its checks
- [TypeScript code generation](docs/code-generation-typescript.md): types, checks and regeneration
- [Rust code generation](docs/code-generation-rust.md): API, checks and regeneration
- [Blood code generation](docs/code-generation-blood.md): API, checks and regeneration
- [Libraries](docs/libraries.md): the packages of the generated code, their versions and how to publish them
- [Demo](docs/demo.md): the OpenID Provider demo, how to run it and the scope of its verification
- [Server design](docs/server.md): the proposed design of the authorization server and its implementation order
- [Threat model](docs/threat-model.md): design of a model of attackers, browsers and several tabs
- [Limitations](docs/limitations.md): what the model and the checks do not cover
- [Development](docs/development.md): the repository layout, commands and CI

## License

saniwa-lyren is released under the [MIT License](LICENSE).
