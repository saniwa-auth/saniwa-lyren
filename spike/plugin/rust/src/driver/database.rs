use postgres::{Client, Config, NoTls};

use super::ClaimReceipt;
use crate::admission::Admitted;
use crate::contract::loose::{LoosePlugin, LooseResponse};
use crate::contract::{Operation, Plugin, Record, Response, Row};
use crate::domain::{AuthorizationCode, ClientId, Request, Time, TokenId};

const STEP_LIMIT: usize = 8;

#[derive(Debug)]
pub enum DriverError {
    Database(postgres::Error),
    CorruptRow,
    TooManySteps,
}

impl From<postgres::Error> for DriverError {
    fn from(error: postgres::Error) -> Self {
        Self::Database(error)
    }
}

// The connection stays private so that no caller can wrap a claim in a transaction and roll it back.
pub struct Driver {
    client: Client,
}

impl Driver {
    pub fn connect(config: &Config) -> Result<Self, DriverError> {
        Ok(Self {
            client: config.connect(NoTls)?,
        })
    }

    pub fn create_table(&mut self) -> Result<(), DriverError> {
        self.client.batch_execute(
            "CREATE TABLE authorization_codes (
                code TEXT PRIMARY KEY,
                client_id TEXT NOT NULL,
                expires_at BIGINT,
                used_by TEXT
            )",
        )?;
        Ok(())
    }

    pub fn issue<R: Record>(
        &mut self,
        code: &AuthorizationCode,
        record: &R,
    ) -> Result<(), DriverError> {
        self.client.execute(
            "INSERT INTO authorization_codes (code, client_id, expires_at) VALUES ($1, $2, $3)",
            &[
                &code.as_str(),
                &record.client().as_str(),
                &record.deadline().map(Time::unix_seconds),
            ],
        )?;
        Ok(())
    }

    pub fn exchange<P: Plugin>(
        &mut self,
        admitted: &Admitted<P>,
        code: &AuthorizationCode,
        request: Request,
    ) -> Result<P::State, DriverError> {
        let plugin = admitted.plugin();
        let token = request.token().clone();
        let mut state = plugin.begin(request);
        for _ in 0..STEP_LIMIT {
            let response = match plugin.next(&state) {
                Operation::Rest => return Ok(state),
                Operation::Read => self.read(code)?.map_or(Response::Missed, Response::Saw),
                Operation::Write(row) => {
                    if self.write(code, &row)? {
                        Response::Wrote
                    } else {
                        Response::Missed
                    }
                }
                Operation::Claim => self
                    .claim(code, &token)?
                    .map_or(Response::Missed, Response::Claimed),
            };
            state = plugin.resume(state, response);
        }
        Err(DriverError::TooManySteps)
    }

    pub fn exchange_loose<P: LoosePlugin>(
        &mut self,
        plugin: &P,
        code: &AuthorizationCode,
        request: Request,
    ) -> Result<P::State, DriverError> {
        let token = request.token().clone();
        let mut state = plugin.begin(request);
        for _ in 0..STEP_LIMIT {
            let response = match plugin.next(&state) {
                Operation::Rest => return Ok(state),
                Operation::Read => self
                    .read(code)?
                    .map_or(LooseResponse::Missed, LooseResponse::Saw),
                Operation::Write(row) => {
                    if self.write(code, &row)? {
                        LooseResponse::Wrote
                    } else {
                        LooseResponse::Missed
                    }
                }
                Operation::Claim => self
                    .claim(code, &token)?
                    .map_or(LooseResponse::Missed, |_| LooseResponse::Claimed),
            };
            state = plugin.resume(state, response);
        }
        Err(DriverError::TooManySteps)
    }

    fn read<R: Record>(&mut self, code: &AuthorizationCode) -> Result<Option<Row<R>>, DriverError> {
        let Some(found) = self.client.query_opt(
            "SELECT client_id, expires_at, used_by FROM authorization_codes WHERE code = $1",
            &[&code.as_str()],
        )?
        else {
            return Ok(None);
        };
        let client = ClientId::parse(found.get(0)).map_err(|_| DriverError::CorruptRow)?;
        let deadline = found.get::<_, Option<i64>>(1).map(Time::from_unix_seconds);
        let record = R::from_columns(client, deadline).map_err(|_| DriverError::CorruptRow)?;
        Ok(Some(match found.get::<_, Option<&str>>(2) {
            None => Row::Unused(record),
            Some(by) => Row::Used {
                record,
                by: TokenId::parse(by).map_err(|_| DriverError::CorruptRow)?,
            },
        }))
    }

    fn write<R: Record>(
        &mut self,
        code: &AuthorizationCode,
        row: &Row<R>,
    ) -> Result<bool, DriverError> {
        let (record, used_by) = match row {
            Row::Unused(record) => (record, None),
            Row::Used { record, by } => (record, Some(by.as_str())),
        };
        let updated = self.client.execute(
            "UPDATE authorization_codes SET client_id = $2, expires_at = $3, used_by = $4 \
             WHERE code = $1",
            &[
                &code.as_str(),
                &record.client().as_str(),
                &record.deadline().map(Time::unix_seconds),
                &used_by,
            ],
        )?;
        Ok(updated == 1)
    }

    fn claim(
        &mut self,
        code: &AuthorizationCode,
        token: &TokenId,
    ) -> Result<Option<ClaimReceipt>, DriverError> {
        let updated = self.client.execute(
            "UPDATE authorization_codes SET used_by = $2 WHERE code = $1 AND used_by IS NULL",
            &[&code.as_str(), &token.as_str()],
        )?;
        Ok(ClaimReceipt::from_updated_rows(updated))
    }
}
