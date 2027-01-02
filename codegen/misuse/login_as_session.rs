use saniwa_lyren_exchange::*;

pub fn usage(state: &LoginState, login: &LoginId) {
    let _ = login_state_sessions_at(&state.sessions, login);
}
