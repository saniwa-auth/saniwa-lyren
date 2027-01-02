# saniwa-lyren

English | [日本語](README.ja.md)

The purpose of this project is to make it possible to build an OpenID Provider that combines conformance to the standards with freedom of implementation.

saniwa-lyren is an experiment toward that goal. It writes the rules of an authorization server directly in [Lyren](https://github.com/lyren-lang/lyren), proves properties of the rules in the same language, and generates implementations from them. The Lyren rules are authoritative.

## Status

The rules mainly cover one part of OAuth: the exchange of an authorization code for a token. The handling of `redirect_uri` and whether PKCE can be omitted follow OAuth 2.0 or the OAuth 2.1 draft, as recorded when the code is issued. The rules also decide whether an access token is accepted, but no code is generated for this part yet.

Available now:

- Rules for the code exchange and machine-checked proofs about them
- TypeScript and Rust generated from the rules

Planned, but not available yet:

- **A working authorization server.** You cannot use saniwa-lyren as an authorization server or an OpenID Provider yet.
- Rules specific to OpenID Connect, such as ID tokens
- Rules for authorization requests, sessions, sign-in and logout
- Libraries of the generated code, and a CLI for verification
- Generated code for Blood

The [roadmap](https://github.com/saniwa-auth/saniwa-lyren/issues/27) lists the planned work and its order.

The proofs apply to the Lyren rules, not to the generated code. The check scripts compare the generated state transitions with the rules on representative inputs only, so agreement on every input is not guaranteed. See [Limitations](docs/limitations.md) for the full list.

## Proven properties

- A code is exchanged at most once.
- When a replay of a used code is recorded, every token issued from that code is revoked.
- A request from a client other than the one that received the code changes nothing.
- A request that presents an expired, unused code changes nothing.
- An access token that is revoked, has expired or belongs to an ended session is refused.

A separate model covers concurrent requests. In this model, at most one request succeeds in exchanging the same code for every storage method that meets the stated requirements. The model assumes that nothing interrupts a conditional update, and the proof does not cover storage implementations. See [Plugin verification](docs/plugin-verification.md).

[Properties](docs/properties.md) lists the main theorems and their conditions.

## How it works

![Flow of generation and verification: a person compares the standards with propositions, Lyren checks that proofs about the rules show the propositions, the generator, written in TypeScript, turns the rules into TypeScript and Rust, and Lyren compares the generator's reading and the generated output with the rules.](docs/images/flow.svg)

The rules in `spec/` are the source of truth. The generator in `codegen/` is a TypeScript program that runs on Node.js. It reads the rules that the Lyren checker exports and writes TypeScript and Rust.

The results are checked as follows:

- **Conformance:** propositions state what the standards require, and proofs show that the rules satisfy them. So far, each of them covers only a part of its requirement. A person compares the propositions with the standards. See [Standards](docs/standards.md).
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

## Documentation

- [Properties](docs/properties.md): the model and the proven theorems
- [Rules](docs/rules.md): the structure of the rules, replies and decisions
- [Verification](docs/verification.md): the checks of the rules and the mutation tests
- [Plugin verification](docs/plugin-verification.md): the model of storage methods, the requirements and the theorem
- [Standards](docs/standards.md): the requirements of the standards, their propositions and the conformance tables
- [Code generation](docs/code-generation.md): the generator and its checks
- [TypeScript code generation](docs/code-generation-typescript.md): types, checks and regeneration
- [Rust code generation](docs/code-generation-rust.md): API, checks and regeneration
- [Limitations](docs/limitations.md): what the model and the checks do not cover
- [Development](docs/development.md): the repository layout, commands and CI

## License

saniwa-lyren is released under the [MIT License](LICENSE).
