# saniwa_oauth

The package contains rules for one part of OAuth: the decision to issue an authorization code, the exchange of the code for a token, the revocation of the token when the code is used again, and the decision to accept an access token. The code is generated from rules that are written in [Lyren](https://github.com/lyren-lang/lyren), and proofs about those rules are checked by machine.

**This package has not been released yet.** The package is not an authorization server.

## Installation

Blood has no central registry. Add the package from a tag of the Git repository. The following command works only after the tag exists:

```sh
blood pkg add github:saniwa-auth/saniwa-lyren@v0.1.0 --path generated/blood --name saniwa_oauth
```

The checks use Blood 0.0.30. Blood is a pre-alpha, and another version may refuse the package.

## Usage

For authorization codes, `rule` takes a state and a command and returns a reply and at most one event. `apply` takes a state and an event and returns the next state.

Access tokens have a second state, which starts as `initial_access`. `grant_access` decides whether the session and the expiry time of a token can be recorded, and `apply_grant` records them. `judge_access` decides whether a token is accepted.

```blood
namespace example

fn step(
    state: saniwa_oauth.State,
    command: saniwa_oauth.Command,
) -> (saniwa_oauth.State, saniwa_oauth.Reply) fails { saniwa_oauth.TimeOverflow } {
    let verdict = saniwa_oauth.rule(state, command)
    let next = match verdict.outcome {
        .NoEvent => state.clone(),
        .Happened(event) => saniwa_oauth.apply(state, event)?,
    }
    (next, verdict.reply)
}

pub fn main() fails { saniwa_oauth.EmptyIdentifier, saniwa_oauth.TimeOverflow } {
    let code = saniwa_oauth.AuthorizationCode.new("code-1")?
    let client = saniwa_oauth.ClientId.new("client-1")?
    let token = saniwa_oauth.TokenId.new("token-1")?
    let session = saniwa_oauth.SessionId.new("session-1")?

    let issue = saniwa_oauth.Command.IssueCode(saniwa_oauth.Issuance {
        code: code.clone(),
        client: client.clone(),
        expires_at: saniwa_oauth.Time.new(60),
        version: .Oauth21,
        challenge: .WithChallenge,
        kind: .Public,
        nonce: .WithoutNonce,
    })
    let (issued, first) = step(saniwa_oauth.initial(), issue)?
    assert first == saniwa_oauth.Reply.Accepted

    // The host compares redirect_uri and code_verifier before it calls the rules.
    let exchange = saniwa_oauth.Command.ExchangeCode(saniwa_oauth.Presentation {
        code,
        client,
        token: token.clone(),
        authentication: .NoCredentials,
        redirect: .NoRedirectUri,
        verifier: .VerifierMatches,
    })
    let (exchanged, second) = step(issued, exchange)?
    assert second == saniwa_oauth.Reply.Accepted

    // The host supplies the status of each session.
    let sessions = Map.new<saniwa_oauth.SessionId, saniwa_oauth.SessionStatus>()
    sessions.insert(session.clone(), saniwa_oauth.SessionStatus.SessionOngoing)
    let access = saniwa_oauth.AccessState { terms: Map.new(), sessions }
    let grant = saniwa_oauth.AccessGrant {
        token: token.clone(),
        session,
        expires_at: saniwa_oauth.Time.new(600),
        longest: saniwa_oauth.Duration.new(3600),
    }
    let outcome = saniwa_oauth.grant_access(exchanged, access, grant)?
    let granted = saniwa_oauth.apply_grant(access, outcome)
    let accepted = saniwa_oauth.judge_access(exchanged, granted, token)
    assert accepted == saniwa_oauth.AccessReply.AccessAccepted

    // A second use of the code is refused, and the issued token is revoked.
    let (replayed, third) = step(exchanged, exchange)?
    assert third == saniwa_oauth.Reply.InvalidGrant
    let refused = saniwa_oauth.judge_access(replayed, granted, token)
    assert refused == saniwa_oauth.AccessReply.InvalidToken
}
```

## Public API

Only the following functions are part of the public API:

- `initial`, `rule` and `apply`
- `initial_access`, `grant_access`, `apply_grant` and `judge_access`
- `state_codes_at`, `state_tokens_at`, `access_state_terms_at` and `access_state_sessions_at`
- the functions of the types, such as `ClientId.new` and `Time.get`

The types that these functions use are also part of the public API. The package also marks other functions as `pub`, such as `decide`. They can change in any version, so do not call them.

## What the library does not guarantee

- The proofs cover the Lyren rules, not the generated code. Checks compare the generated functions with the rules on representative inputs only.
- The library does not handle HTTP, authorization requests, sign-in, ID tokens or refresh tokens. It does not define how a session starts or ends.
- The library does not store anything. The state lives in memory, and the library does not make concurrent requests safe.

The program that calls the library is the host. The host is responsible for the following:

- Authenticate the client, and compare `redirect_uri` and `code_verifier` with the values of the authorization request.
- Create codes and tokens that an attacker cannot guess, and never use a value twice.
- Supply the expiry time of each code and keep the clock of the state up to date.
- Mark a code as used with an atomic conditional update, so that two requests cannot exchange the same code. See [Plugin verification](https://github.com/saniwa-auth/saniwa-lyren/blob/main/docs/plugin-verification.md).
- Record the session and the expiry time of each access token with `grant_access` and `apply_grant`. Supply the longest lifetime that it allows and the status of each session.
- Call `judge_access` each time a token is used, and refuse the token unless the reply accepts it.

[Limitations](https://github.com/saniwa-auth/saniwa-lyren/blob/main/docs/limitations.md) has the full list.

## Versions

The libraries for all languages share one version, and the same version contains the same rules. In `0.y.z`, a change of `y` is incompatible. A change of a decision for the same input is incompatible even if the types stay the same, and this includes security fixes. An automatic update within `0.y` therefore does not deliver such a fix. The Git tag identifies the rules that the library was generated from, because the repository contains the rules. See [Libraries](https://github.com/saniwa-auth/saniwa-lyren/blob/main/docs/libraries.md#versions).

## License

MIT
