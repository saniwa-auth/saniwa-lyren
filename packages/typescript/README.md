# @saniwa-auth/oauth

The package contains rules for one part of OAuth: the decision to issue an authorization code, the exchange of the code for a token, the revocation of the token when the code is used again, and the decision to accept an access token. The code is generated from rules that are written in [Lyren](https://github.com/lyren-lang/lyren), and proofs about those rules are checked by machine.

**This package has not been published yet.** The package is not an authorization server.

## Usage

For authorization codes, `rule` takes a state and a command and returns a reply and at most one event. `apply` takes a state and an event and returns the next state.

Access tokens have a second state, which starts as `initialAccess`. `grantAccess` decides whether the session and the expiry time of a token can be recorded, and `applyGrant` records them. `judgeAccess` decides whether a token is accepted.

```ts
import { strictEqual } from "node:assert/strict";
import {
  apply,
  applyGrant,
  authorizationCode,
  clientId,
  duration,
  grantAccess,
  initial,
  initialAccess,
  judgeAccess,
  rule,
  sessionId,
  time,
  tokenId,
  type AccessState,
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
const session = accept(sessionId("session-1"));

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

// The host supplies the status of each session.
const ongoing: AccessState = {
  ...initialAccess,
  sessions: new Map([[session, "session_ongoing"]]),
};
const outcome = grantAccess(exchanged.state, ongoing, {
  token,
  session,
  expiresAt: accept(time(600)),
  longest: accept(duration(3600)),
});
const access = applyGrant(ongoing, outcome);
strictEqual(judgeAccess(exchanged.state, access, token), "access_accepted");

// A second use of the code is refused, and the issued token is revoked.
const replayed = step(exchanged.state, exchange);
strictEqual(replayed.reply, "invalid_grant");
strictEqual(judgeAccess(replayed.state, access, token), "invalid_token");
```

## What the library does not guarantee

- The proofs cover the Lyren rules, not the generated code. Checks compare the generated functions with the rules on representative inputs only.
- The library does not handle HTTP, authorization requests, sign-in, ID tokens or refresh tokens. It does not define how a session starts or ends.
- The library does not store anything. The state lives in memory, and the library does not make concurrent requests safe.

The program that calls the library is the host. The host is responsible for the following:

- Authenticate the client, and compare `redirect_uri` and `code_verifier` with the values of the authorization request.
- Create codes and tokens that an attacker cannot guess, and never use a value twice.
- Supply the expiry time of each code and keep the clock of the state up to date.
- Mark a code as used with an atomic conditional update, so that two requests cannot exchange the same code. See [Plugin verification](https://github.com/saniwa-auth/saniwa-lyren/blob/main/docs/plugin-verification.md).
- Record the session and the expiry time of each access token with `grantAccess` and `applyGrant`. Supply the longest lifetime that it allows and the status of each session.
- Call `judgeAccess` each time a token is used, and refuse the token unless the reply accepts it.

[Limitations](https://github.com/saniwa-auth/saniwa-lyren/blob/main/docs/limitations.md) has the full list.

## Versions

The libraries for all languages share one version, and the same version contains the same rules. In `0.y.z`, a change of `y` is incompatible. A change of a decision for the same input is incompatible even if the types stay the same, and this includes security fixes. An automatic update within `0.y` therefore does not deliver such a fix. `RULES_DIGEST` identifies the rules that the library was generated from. See [Libraries](https://github.com/saniwa-auth/saniwa-lyren/blob/main/docs/libraries.md#versions).

## License

MIT
