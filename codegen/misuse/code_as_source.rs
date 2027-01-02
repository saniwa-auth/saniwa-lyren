use saniwa_lyren_exchange::*;

pub fn usage(state: &AttemptState, code: &AuthorizationCode) {
    let _ = attempt_state_sources_at(&state.sources, code);
}
