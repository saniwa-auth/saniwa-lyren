use saniwa_lyren_exchange::*;

pub fn usage(code: &AuthorizationCode, client: &ClientId) {
    let _ = match_client(code, client);
}
