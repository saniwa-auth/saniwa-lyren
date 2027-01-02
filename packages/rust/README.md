# saniwa-oauth

The package contains rules for one part of OAuth: the decision to issue an authorization code, the exchange of the code for a token, the revocation of the token when the code is used again, and the decision to accept an access token. The code is generated from rules that are written in [Lyren](https://github.com/lyren-lang/lyren), and proofs about those rules are checked by machine.

**This package has not been published yet.** The package is not an authorization server.

## Usage

For authorization codes, `rule` takes a state and a command and returns a reply and at most one event. `apply` takes a state and an event and returns the next state.

Access tokens have a second state, which starts as `initial_access`. `grant_access` decides whether the session and the expiry time of a token can be recorded, and `apply_grant` records them. `judge_access` decides whether a token is accepted.

```rust
use saniwa_oauth::*;

fn step(state: State, command: &Command) -> Result<(State, Reply), TimeOverflow> {
    let verdict = rule(&state, command);
    let next = match &verdict.outcome {
        Outcome::NoEvent => state,
        Outcome::Happened(event) => apply(&state, event)?,
    };
    Ok((next, verdict.reply))
}

fn main() {
    let code = AuthorizationCode::new("code-1".to_owned()).expect("not empty");
    let client = ClientId::new("client-1".to_owned()).expect("not empty");
    let token = TokenId::new("token-1".to_owned()).expect("not empty");
    let session = SessionId::new("session-1".to_owned()).expect("not empty");

    let issue = Command::IssueCode(Issuance {
        code: code.clone(),
        client: client.clone(),
        expires_at: Time::new(60),
        version: OauthVersion::Oauth21,
        challenge: CodeChallenge::WithChallenge,
        kind: ClientKind::Public,
        nonce: NoncePresence::WithoutNonce,
    });
    let (state, reply) = step(initial(), &issue).expect("the clock does not advance");
    assert_eq!(reply, Reply::Accepted);

    // The host compares redirect_uri and code_verifier before it calls the rules.
    let exchange = Command::ExchangeCode(Presentation {
        code,
        client,
        token: token.clone(),
        authentication: ClientAuthentication::NoCredentials,
        redirect: RedirectMatch::NoRedirectUri,
        verifier: VerifierMatch::VerifierMatches,
    });
    let (state, reply) = step(state, &exchange).expect("the clock does not advance");
    assert_eq!(reply, Reply::Accepted);

    // The host supplies the status of each session.
    let mut access = initial_access();
    access.sessions.insert(session.clone(), SessionStatus::SessionOngoing);
    let grant = AccessGrant {
        token: token.clone(),
        session,
        expires_at: Time::new(600),
        longest: Duration::new(3600),
    };
    let outcome = grant_access(&state, &access, &grant).expect("the times are small");
    let access = apply_grant(&access, &outcome);
    assert_eq!(judge_access(&state, &access, &token), AccessReply::AccessAccepted);

    // A second use of the code is refused, and the issued token is revoked.
    let (state, reply) = step(state, &exchange).expect("the clock does not advance");
    assert_eq!(reply, Reply::InvalidGrant);
    assert_eq!(judge_access(&state, &access, &token), AccessReply::InvalidToken);
}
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
- Record the session and the expiry time of each access token with `grant_access` and `apply_grant`. Supply the longest lifetime that it allows and the status of each session.
- Call `judge_access` each time a token is used, and refuse the token unless the reply accepts it.

[Limitations](https://github.com/saniwa-auth/saniwa-lyren/blob/main/docs/limitations.md) has the full list.

## Versions

The libraries for all languages share one version, and the same version contains the same rules. In `0.y.z`, a change of `y` is incompatible. A change of a decision for the same input is incompatible even if the types stay the same, and this includes security fixes. An automatic update within `0.y` therefore does not deliver such a fix. `RULES_DIGEST` identifies the rules that the library was generated from. See [Libraries](https://github.com/saniwa-auth/saniwa-lyren/blob/main/docs/libraries.md#versions).

## License

MIT
