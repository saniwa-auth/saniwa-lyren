use saniwa_lyren_exchange::*;

pub fn usage(state: &IdentityState, nonce: &NonceValue) {
    let _ = identity_state_nonces_at(&state.nonces, nonce);
}
