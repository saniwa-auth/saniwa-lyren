use saniwa_lyren_exchange::*;

pub fn usage(state: &State, client: &ClientId) {
    let _ = state_codes_at(&state.codes, client);
}
