use saniwa_lyren_exchange::*;

pub fn usage(state: &AttemptState, source: &AttemptSource) {
    let _ = attempt_state_pairs_at(&state.pairs, source);
}
