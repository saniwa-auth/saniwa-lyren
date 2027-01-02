use saniwa_lyren_exchange::*;

pub fn usage(state: &LogoutState, login: &LoginId) {
    let _ = logout_state_logouts_at(&state.logouts, login);
}
