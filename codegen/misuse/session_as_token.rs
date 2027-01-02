use saniwa_lyren_exchange::*;

pub fn usage(access: &AccessState, session: &SessionId) {
    let _ = access_state_terms_at(&access.terms, session);
}
