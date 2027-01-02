use saniwa_lyren_exchange::*;

pub fn usage(
    state: &State,
    access: &AccessState,
    code: &AuthorizationCode,
    client: &ClientId,
    token: &TokenId,
    session: &SessionId,
    time: &Time,
    duration: &Duration,
) {
    let _ = match_client(client, client);
    let _ = state_codes_at(&state.codes, code);
    let _ = state_tokens_at(&state.tokens, token);
    let _ = timeliness_at(time, time);
    let _ = (code.as_str(), client.as_str(), token.as_str(), time.get());
    let _ = access_state_terms_at(&access.terms, token);
    let _ = access_state_sessions_at(&access.sessions, session);
    let _ = check_lifetime(time, time, duration);
    let _ = (session.as_str(), duration.get());
}
