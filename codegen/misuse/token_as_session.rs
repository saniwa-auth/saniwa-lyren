use saniwa_lyren_exchange::*;

pub fn usage(access: &AccessState, token: &TokenId) {
    let _ = access_state_sessions_at(&access.sessions, token);
}
