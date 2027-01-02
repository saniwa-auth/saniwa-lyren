# @saniwa-auth/oauth

The package contains rules for one part of OAuth: the decision to issue an authorization code, the exchange of the code for a token, and the revocation of the token when the code is used again. The code is generated from rules that are written in [Lyren](https://github.com/lyren-lang/lyren), and proofs about those rules are checked by machine.

**This package has not been published yet.** The package is not an authorization server.

## Usage

The package has one function for the decision and one for the state. `rule` takes a state and a command and returns a reply and at most one event. `apply` takes a state and an event and returns the next state.

```ts
import { deepStrictEqual, strictEqual } from "node:assert/strict";
import {
  apply,
  authorizationCode,
  clientId,
  initial,
  rule,
  stateTokensAt,
  time,
  tokenId,
  type Command,
  type Parsed,
  type Reply,
  type State,
} from "@saniwa-auth/oauth";

const accept = <Value>(parsed: Parsed<Value>): Value => {
  if (parsed.kind === "rejected") throw new Error("invalid value");
  return parsed.value;
};

const step = (state: State, command: Command): { state: State; reply: Reply } => {
  const { reply, outcome } = rule(state, command);
  return { state: outcome.kind === "happened" ? apply(state, outcome.value) : state, reply };
};

const code = accept(authorizationCode("code-1"));
const client = accept(clientId("client-1"));
const token = accept(tokenId("token-1"));

const issued = step(initial, {
  kind: "issue_code",
  value: {
    code,
    client,
    expiresAt: accept(time(60)),
    version: "oauth_2_1",
    challenge: "with_challenge",
    kind: "public",
    nonce: "without_nonce",
  },
});
strictEqual(issued.reply, "accepted");

// The host compares redirect_uri and code_verifier before it calls the rules.
const exchange: Command = {
  kind: "exchange_code",
  value: {
    code,
    client,
    token,
    authentication: "no_credentials",
    redirect: "no_redirect_uri",
    verifier: "verifier_matches",
  },
};
const exchanged = step(issued.state, exchange);
strictEqual(exchanged.reply, "accepted");

// A second use of the code is refused, and the issued token is revoked.
const replayed = step(exchanged.state, exchange);
strictEqual(replayed.reply, "invalid_grant");
deepStrictEqual(stateTokensAt(replayed.state.tokens, token), {
  kind: "token_of",
  value: { code, client, status: "revoked" },
});
```

## What the library does not guarantee

- The proofs cover the Lyren rules, not the generated code. Checks compare the generated `rule` and `apply` with the rules on representative inputs only.
- The library does not handle HTTP, authorization requests, sign-in, sessions, ID tokens or refresh tokens.
- The library does not store anything. The state lives in memory, and the library does not make concurrent requests safe.

The program that calls the library is the host. The host is responsible for the following:

- Authenticate the client, and compare `redirect_uri` and `code_verifier` with the values of the authorization request.
- Create codes and tokens that an attacker cannot guess, and never use a value twice.
- Supply the expiry time of each code and keep the clock of the state up to date.
- Mark a code as used with an atomic conditional update, so that two requests cannot exchange the same code. See [Plugin verification](https://github.com/saniwa-auth/saniwa-lyren/blob/main/docs/plugin-verification.md).
- Refuse revoked and expired tokens when a token is used.

[Limitations](https://github.com/saniwa-auth/saniwa-lyren/blob/main/docs/limitations.md) has the full list.

## Versions

The libraries for all languages share one version, and the same version contains the same rules. In `0.y.z`, a change of `y` is incompatible. A change of a decision for the same input is incompatible even if the types stay the same, and this includes security fixes. An automatic update within `0.y` therefore does not deliver such a fix. `RULES_DIGEST` identifies the rules that the library was generated from. See [Libraries](https://github.com/saniwa-auth/saniwa-lyren/blob/main/docs/libraries.md#versions).

## License

MIT
