use saniwa_lyren_exchange::{ClientId, EmptyIdentifier, NonceSlot, NonceValue, Time, UserId};
use tokio_postgres::Row;
use tokio_postgres::types::FromSql;

use super::{OperationError, Transaction};
use crate::domain::attempt::UnixSeconds;
use crate::domain::record::{
    BindingRow, CodeDigest, CodeRow, CodeRows, ColumnFlag, ColumnText, RedirectUri, S256Challenge,
    SessionDigest, SessionRow, TokenDigest, TokenRow, time_of,
};

const READ_CODE: &str = "SELECT client_id, oauth_version, client_kind, expires_at, redirect_uri, \
    code_challenge, nonce, used_token_digest FROM saniwa_authorization_code WHERE code_digest = $1";
const READ_BINDING: &str = "SELECT client_id, user_id, session_digest, signed_in_at \
    FROM saniwa_code_binding WHERE code_digest = $1";
const READ_SESSION: &str = "SELECT user_id, signed_in_at, idle_until, expires_at, ended \
    FROM saniwa_session WHERE session_digest = $1";
const READ_TOKEN: &str = "SELECT token_digest, code_digest, client_id, session_digest, \
    expires_at, revoked FROM saniwa_access_token WHERE token_digest = $1";
const READ_ISSUED: &str = "SELECT token_digest, code_digest, client_id, session_digest, \
    expires_at, revoked FROM saniwa_access_token WHERE code_digest = $1";

pub(super) async fn code_rows(
    transaction: &Transaction<'_>,
    code: &CodeDigest,
) -> Result<Option<CodeRows>, OperationError> {
    let key = code.as_bytes();
    let Some(row) = transaction.query_opt(READ_CODE, &[&key]).await? else {
        return Ok(None);
    };
    let code = code_row(&row)?;
    let binding = transaction
        .query_opt(READ_BINDING, &[&key])
        .await?
        .map(|row| binding_row(&row))
        .transpose()?;
    let session = match &binding {
        Some(binding) => {
            let session = binding.session.as_bytes();
            transaction
                .query_opt(READ_SESSION, &[&session])
                .await?
                .map(|row| session_row(&row))
                .transpose()?
        }
        None => None,
    };
    let issued = transaction
        .query(READ_ISSUED, &[&key])
        .await?
        .iter()
        .map(issued_row)
        .collect::<Result<Vec<_>, _>>()?;
    Ok(Some(CodeRows { code, binding, session, issued }))
}

pub(super) async fn token_row(
    transaction: &Transaction<'_>,
    token: &TokenDigest,
) -> Result<Option<TokenRow>, OperationError> {
    let key = token.as_bytes();
    transaction.query_opt(READ_TOKEN, &[&key]).await?.map(|row| issued_row(&row)).transpose()
}

fn code_row(row: &Row) -> Result<CodeRow, OperationError> {
    let challenge: Option<String> = column(row, 5)?;
    let nonce: Option<String> = column(row, 6)?;
    let used: Option<Vec<u8>> = column(row, 7)?;
    Ok(CodeRow {
        client: filled(ClientId::new(column(row, 0)?))?,
        version: ColumnText::new(column(row, 1)?).oauth_version()?,
        kind: ColumnText::new(column(row, 2)?).client_kind()?,
        expires_at: time(row, 3)?,
        redirect_uri: filled(RedirectUri::new(column(row, 4)?))?,
        challenge: challenge.map(S256Challenge::from_column).transpose()?,
        nonce: match nonce {
            Some(nonce) => NonceSlot::NonceOf(filled(NonceValue::new(nonce))?),
            None => NonceSlot::NoNonce,
        },
        used: used.map(|bytes| TokenDigest::from_column(&bytes)).transpose()?,
    })
}

fn binding_row(row: &Row) -> Result<BindingRow, OperationError> {
    Ok(BindingRow {
        client: filled(ClientId::new(column(row, 0)?))?,
        user: filled(UserId::new(column(row, 1)?))?,
        session: SessionDigest::from_column(column(row, 2)?)?,
        signed_in_at: time(row, 3)?,
    })
}

fn session_row(row: &Row) -> Result<SessionRow, OperationError> {
    Ok(SessionRow {
        user: filled(UserId::new(column(row, 0)?))?,
        signed_in_at: time(row, 1)?,
        idle_until: time(row, 2)?,
        expires_at: time(row, 3)?,
        end: ColumnFlag::new(column(row, 4)?).session_end(),
    })
}

fn issued_row(row: &Row) -> Result<TokenRow, OperationError> {
    Ok(TokenRow {
        token: TokenDigest::from_column(column(row, 0)?)?,
        code: CodeDigest::from_column(column(row, 1)?)?,
        client: filled(ClientId::new(column(row, 2)?))?,
        session: SessionDigest::from_column(column(row, 3)?)?,
        expires_at: time(row, 4)?,
        status: ColumnFlag::new(column(row, 5)?).token_status(),
    })
}

fn column<'a, T: FromSql<'a>>(row: &'a Row, index: usize) -> Result<T, OperationError> {
    row.try_get(index).map_err(|_| OperationError::UnreadableRow)
}

fn time(row: &Row, index: usize) -> Result<Time, OperationError> {
    Ok(time_of(UnixSeconds::new(column(row, index)?))?)
}

fn filled<T>(value: Result<T, EmptyIdentifier>) -> Result<T, OperationError> {
    value.map_err(|_| OperationError::UnreadableRow)
}
