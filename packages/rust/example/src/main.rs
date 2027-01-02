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
