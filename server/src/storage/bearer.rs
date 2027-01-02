use saniwa_lyren_exchange::Bearer;

use super::{Operation, OperationError, Transaction, rows};
use crate::domain::attempt::UnixSeconds;
use crate::domain::bearer::{TokenLookup, decide_bearer};
use crate::domain::record::TokenDigest;

pub struct JudgeAccessToken(pub TokenDigest);

impl Operation for JudgeAccessToken {
    type Output = Bearer;

    async fn run(
        &self,
        transaction: &Transaction<'_>,
        now: UnixSeconds,
    ) -> Result<Bearer, OperationError> {
        let lookup = match rows::token_row(transaction, &self.0).await? {
            Some(token) => {
                let rows = rows::code_rows(transaction, &token.code).await?.map(Box::new);
                TokenLookup::Recorded { code: token.code, rows }
            }
            None => TokenLookup::Unknown,
        };
        Ok(decide_bearer(&self.0, &lookup, now)?)
    }
}
