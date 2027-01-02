use saniwa_lyren_exchange::*;

pub fn usage(record: &SessionRecord, user: &UserId) {
    let _ = session_record_consents_at(&record.consents, user);
}
