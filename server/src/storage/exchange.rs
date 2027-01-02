use super::{Committed, Database, Operation, OperationError, Transaction, one_row, rows};
use crate::domain::attempt::{ConstraintName, Repetition, UnixSeconds};
use crate::domain::exchange::{
    ExchangeDecision, ExchangeFailure, ExchangeInput, ExchangeOutcome, FollowUp, NewToken,
    Revocation, decide_exchange, follow_up,
};
use crate::domain::record::TokenDigest;

const TOKEN_KEY: &str = "saniwa_access_token_pkey";

const SPEND_CODE: &str = "UPDATE saniwa_authorization_code SET used_token_digest = $1 \
    WHERE code_digest = $2 AND used_token_digest IS NULL";
const ADD_TOKEN: &str = "INSERT INTO saniwa_access_token \
    (token_digest, code_digest, client_id, session_digest, expires_at, revoked) \
    VALUES ($1, $2, $3, $4, $5, false)";
const REVOKE_TOKEN: &str =
    "UPDATE saniwa_access_token SET revoked = true WHERE token_digest = $1";

pub struct ExchangeCode {
    input: ExchangeInput,
    retried: [ConstraintName; 1],
}

impl ExchangeCode {
    pub fn new(input: ExchangeInput) -> Self {
        Self { input, retried: [ConstraintName::new(TOKEN_KEY)] }
    }
}

impl Operation for ExchangeCode {
    type Output = ExchangeOutcome;

    fn retried_constraints(&self) -> &[ConstraintName] {
        &self.retried
    }

    async fn run(
        &self,
        transaction: &Transaction<'_>,
        now: UnixSeconds,
    ) -> Result<ExchangeOutcome, OperationError> {
        match judge(transaction, &self.input, now).await? {
            ExchangeDecision::Issue(issue) => {
                add(transaction, &issue.token).await?;
                Ok(ExchangeOutcome::Issued(issue.claims))
            }
            ExchangeDecision::Revoke { token, reply } => {
                revoke(transaction, &token).await?;
                Ok(ExchangeOutcome::Refused(reply))
            }
            ExchangeDecision::Refuse(reply) => Ok(ExchangeOutcome::Refused(reply)),
            ExchangeDecision::Misconfigured => Ok(ExchangeOutcome::Misconfigured),
        }
    }
}

pub struct RevokeReplayed<'a>(pub &'a ExchangeInput);

impl Operation for RevokeReplayed<'_> {
    type Output = Revocation;

    fn repetition(&self) -> Repetition {
        Repetition::AfterReconnect
    }

    async fn run(
        &self,
        transaction: &Transaction<'_>,
        now: UnixSeconds,
    ) -> Result<Revocation, OperationError> {
        match judge(transaction, self.0, now).await? {
            ExchangeDecision::Revoke { token, .. } => {
                revoke(transaction, &token).await?;
                Ok(Revocation::Revoked)
            }
            ExchangeDecision::Issue(_)
            | ExchangeDecision::Refuse(_)
            | ExchangeDecision::Misconfigured => Ok(Revocation::NotReplayed),
        }
    }
}

pub async fn exchange_code(
    database: &Database,
    exchange: &ExchangeCode,
) -> Result<Committed<ExchangeOutcome>, ExchangeFailure> {
    let error = match database.execute(exchange).await {
        Ok(exchanged) => return Ok(exchanged),
        Err(error) => error,
    };
    match follow_up(&error) {
        FollowUp::Nothing => Err(ExchangeFailure::without_revocation(error)),
        FollowUp::RevokeReplayed => {
            let revoked = database.execute(&RevokeReplayed(&exchange.input)).await;
            Err(ExchangeFailure::after_revocation(error, revoked.map(Committed::into_inner)))
        }
    }
}

async fn judge(
    transaction: &Transaction<'_>,
    input: &ExchangeInput,
    now: UnixSeconds,
) -> Result<ExchangeDecision, OperationError> {
    let found = rows::code_rows(transaction, &input.code).await?;
    let taken = match found {
        Some(_) => rows::token_row(transaction, &input.token).await?,
        None => None,
    };
    Ok(decide_exchange(input, found.as_ref(), taken.as_ref(), now)?)
}

// The update comes first, so that a concurrent exchange of this code ends in a conflict.
async fn add(transaction: &Transaction<'_>, new: &NewToken) -> Result<(), OperationError> {
    let token = new.token.as_bytes();
    let code = new.code.as_bytes();
    let client = new.client.as_str();
    let session = new.session.as_bytes();
    let expires_at = new.expires_at.get();
    one_row(transaction.execute(SPEND_CODE, &[&token, &code]).await?)?;
    transaction.execute(ADD_TOKEN, &[&token, &code, &client, &session, &expires_at]).await?;
    Ok(())
}

async fn revoke(
    transaction: &Transaction<'_>,
    token: &TokenDigest,
) -> Result<(), OperationError> {
    let key = token.as_bytes();
    one_row(transaction.execute(REVOKE_TOKEN, &[&key]).await?)
}
