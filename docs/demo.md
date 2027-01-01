# Demo

English | [日本語](ja/demo.md)

## Overview

The demo in `demo/` consists of an OpenID Provider that runs on Cloudflare Workers and a demo client that connects to the provider. The rules of the provider are hand-written Lyren in `demo/lyren/`, together with the decision in `runtime/redemption.lyr`. The build compiles these files to Wasm.

## Scope of verification

`scripts/check.sh` checks agreement with the rules in `spec/` only for the decision on an authorization code exchange, which is `decide` in `runtime/redemption.lyr`. `demo/lyren/grant.lyr` calls this `decide`. No check compares the other rules in `demo/lyren/` with the proofs about `spec/`. These rules include the functions in `demo/lyren/grant.lyr` that build the inputs of `decide`. See [Verification](verification.md) for the agreement check.

The `generated/` directory at the repository root contains TypeScript and Rust that are generated from `spec/`. The demo does not use these files. `demo/worker/generated/` has the same name `generated`, but it is a different directory.

## Layout of `demo/worker/`

```
demo/worker/
├── generated/       build output
├── plugins/         hand-written TypeScript for storage and cryptography
├── app/             the rest of the hand-written TypeScript
│   ├── index.ts     entry point
│   ├── provider/    calls to Wasm
│   └── client/      demo client
├── public/          static files
├── cloudflare.d.ts  type declarations
└── wrangler.jsonc   Cloudflare Workers settings
```

### `generated/`

`demo/build.sh` creates `idp.wasm` and `idp.abi.json` in this directory from `demo/lyren/*.lyr` and `runtime/redemption.lyr`. Git does not track these files. Do not edit them by hand. To change the rules, edit `demo/lyren/` and run `pnpm build` in `demo/`.

### `plugins/`

The Wasm module has no imports. The module therefore cannot store data, generate random values, perform cryptography or read the current time by itself. The hand-written TypeScript in `plugins/` performs the work that relates to storage and cryptography. `app/` passes the current time to the module.

- `store.ts`: reading and writing of rows, limits on the number of rows, deletion of old rows
- `crypto.ts`: random values, hashes, signing and signature verification
- `keys.ts`: creation and storage of the signing key and the secret values
- `password.ts`: password hashing
- `durable-object.ts`: storage in the SQLite database of a Durable Object, and the Durable Object that hashes passwords

No check confirms that the code in `plugins/` meets the requirements in [Plugin verification](plugin-verification.md). Those requirements concern a model of a storage method for authorization codes.

### `app/`

`app/` contains the hand-written TypeScript that is not in `plugins/`.

- `index.ts`: the entry point, which connects the generated files and the plugins
- `provider/`: calls Wasm and passes work to the plugins
- `client/`: the demo client, which runs on the server and not in the browser
- other files: shared processing such as screens, cookies and languages

### `public/` and other files

`public/` contains static files such as CSS and images. `cloudflare.d.ts` declares the types of Cloudflare Workers and of the generated files. `wrangler.jsonc` contains the Cloudflare Workers settings.

## How the provider handles a request

1. `app/index.ts` receives the request. `enter` in `app/entry.ts` applies the rate limit and uses the path to choose between the client and the provider. For the provider, the `Provider` Durable Object in `app/index.ts` calls `handle` in `app/provider/provider.ts`.
2. `app/provider/provider.ts` calls `plan` of the Wasm module. `plan` returns the strings to hash and the rows to read. When needed, `plan` also returns a token whose signature must be verified and the data for password verification.
3. `app/provider/provider.ts` uses `plugins/crypto.ts` to compute the hashes, generate random values and verify the signature.
4. In one transaction, `app/provider/provider.ts` reads the rows with `plugins/store.ts` and calls `decide` of the Wasm module. `decide` determines the writes and the result. `app/provider/provider.ts` applies the writes with `plugins/store.ts` in the same transaction.
5. If the result requires a signature, `app/provider/provider.ts` creates the signature with `plugins/crypto.ts` and passes it to `complete` of the Wasm module. `complete` builds the response. Otherwise, the result of `decide` is the response.

For a sign-in with a password, `app/provider/provider.ts` can call `decide` twice. The first call counts the attempt and asks for the password hash. `app/provider/provider.ts` asks the Durable Object in `plugins/durable-object.ts` to compute the hash with `plugins/password.ts`. The second call of `decide` receives whether the password matched. If the hash computation fails, `app/provider/provider.ts` calls `decide` to undo the count for the pair of the username and the sender.

## Dependency direction

Inside `demo/worker/`, imports follow two rules:

- `plugins/` imports nothing from `app/` or `generated/`.
- Only `app/index.ts` imports `generated/`.

`demo/check-layout.sh` checks these rules during the build. The build fails if the code breaks either rule.
