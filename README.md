# saniwa-lyren

saniwa-lyren is an experimental project that writes the rules of an OAuth 2.0 / OpenID Connect authorization server directly in [Lyren](https://github.com/lyren-lang/lyren). The project aims to keep both the proofs and the implementation in Lyren.

The project has so far tried its agreement check on only one small decision in the authorization code exchange. The decision takes three two-valued facts and returns one of three outcomes. You cannot use saniwa-lyren as an authorization server.

## Mechanism

Lyren has a `dependent` dialect for proofs and a `full` dialect for executable programs. The two dialects share no modules. The project therefore writes the decision twice. The definition in `spec/` is authoritative.

The agreement check compares the two versions as follows:

1. The executable program `runtime/main.lyr` evaluates the runtime decision for every input.
2. The program prints the results as a table in the `dependent` dialect.
3. The `dependent` checker verifies a proof that the table agrees with `spec/` on every input.

Each patch in `mutations/` breaks the runtime decision. `scripts/check.sh` applies each patch separately. The script fails unless the checker rejects every patched version with a type mismatch.

## Limitations

- The project does not verify how a server establishes the input facts. Examples are string comparison and time calculation.
- The agreement check trusts `runtime/main.lyr`. This program produces the table that the checker reads.
- The program lists the input values by hand. If you add a value to a runtime input type but not to that list, the check never compares the value.
- The project has not yet proved properties that span multiple states. One example is that a server exchanges a code at most once.

## Layout

- `spec/`: authoritative definition of the decision
- `runtime/`: executable decision and table program
- `conformance/`: proof of agreement between the table and the definition
- `mutations/`: patches that break the runtime decision
- `scripts/`: check script
- `toolchain/`: pinned Lyren version with install and Docker scripts

## Checks

The checks use Lyren `nightly-2026-12-31.244`. `toolchain/lyren.lock` pins this version and the SHA-256 hash of its Linux x86_64 archive. `toolchain/install.sh` downloads the archive and verifies the hash before unpacking it.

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

`toolchain/docker.sh` runs `scripts/check.sh` in a `linux/amd64` container. The container has no network access and mounts the repository read-only.

## License

saniwa-lyren is released under the [MIT License](LICENSE).
