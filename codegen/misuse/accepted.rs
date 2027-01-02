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
    record: &SessionRecord,
    login_state: &LoginState,
    user: &UserId,
    login: &LoginId,
    logout_state: &LogoutState,
    logout: &LogoutId,
    browser: &BrowserId,
    identity: &IdentityState,
    nonce: &NonceValue,
    attempts: &AttemptState,
    source: &AttemptSource,
    pair: &AttemptPair,
    made: &Count,
    round: &Round,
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
    let _ = session_record_consents_at(&record.consents, client);
    let _ = login_state_sessions_at(&login_state.sessions, session);
    let _ = login_state_logins_at(&login_state.logins, login);
    let _ = logout_state_logouts_at(&logout_state.logouts, logout);
    let _ = (match_number(logout, logout), logout.as_str());
    let _ = (match_number(user, user), match_number(login, login), match_number(browser, browser));
    let _ = (user.as_str(), login.as_str(), browser.as_str());
    let _ = (identity_state_nonces_at(&identity.nonces, code), nonce.as_str());
    let _ = attempt_state_sources_at(&attempts.sources, source);
    let _ = attempt_state_pairs_at(&attempts.pairs, pair);
    let _ = (match_number(source, source), match_number(pair, pair), match_number(round, round));
    let _ = (room_under(made, made), one_fewer(made));
    let _ = (source.as_str(), pair.as_str(), made.get(), round.get());
}
