use saniwa_lyren_exchange::*;

pub fn usage(state: &State, code: &AuthorizationCode, client: &ClientId, token: &TokenId, time: &Time) {
    let _ = match_client(client, client);
    let _ = state_codes_at(&state.codes, code);
    let _ = state_tokens_at(&state.tokens, token);
    let _ = timeliness_at(time, time);
    let _ = (code.as_str(), client.as_str(), token.as_str(), time.get());
}
