use saniwa_lyren_exchange::*;

pub fn usage(state: &State, token: &TokenId) {
    let _ = state_codes_at(&state.codes, token);
}
