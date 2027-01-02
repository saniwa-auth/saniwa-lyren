use saniwa_lyren_exchange::*;

pub fn usage(state: &LoginState, browser: &BrowserId) {
    let _ = login_state_logins_at(&state.logins, browser);
}
