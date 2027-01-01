use saniwa_lyren_exchange::*;

pub fn usage(state: &State, code: &AuthorizationCode) {
    let _ = state_tokens_at(&state.tokens, code);
}
