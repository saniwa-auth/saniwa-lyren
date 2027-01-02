use saniwa_lyren_exchange::Closing;

use super::{OperationError, Transaction, one_row};
use crate::domain::record::session_to_end;

const END_SESSION: &str = "UPDATE saniwa_session SET ended = true WHERE session_digest = $1";

pub async fn write_closing(
    transaction: &Transaction<'_>,
    closing: &Closing,
) -> Result<(), OperationError> {
    let Some(session) = session_to_end(closing)? else {
        return Ok(());
    };
    let key = session.as_bytes();
    one_row(transaction.execute(END_SESSION, &[&key]).await?)
}
