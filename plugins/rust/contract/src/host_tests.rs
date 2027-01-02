use std::collections::{BTreeMap, VecDeque};

use saniwa_lyren_exchange::{
    AuthorizationCode, ClientAuthentication, ClientId, ClientKind, CodeChallenge, CodeState,
    ExchangeRecord, Grant, OauthVersion, Presentation, RedirectMatch, ReplayRecord, Spent, Time,
    TokenId, VerifierMatch,
};

use crate::flow::{HostError, Refusal, Stage};
use crate::host::{Exchange, exchange};
use crate::storage::{Cause, Exchanged, Issued, Revocation, Storage, StorageError};

#[derive(Default)]
struct Scripted {
    codes: BTreeMap<AuthorizationCode, CodeState>,
    failed_finds: VecDeque<StorageError>,
    exchanges: VecDeque<Result<Exchanged, StorageError>>,
    revocations: VecDeque<Result<Revocation, StorageError>>,
    revoked: u32,
}

impl Storage for Scripted {
    fn issue(&mut self, code: &AuthorizationCode, grant: &Grant) -> Result<Issued, StorageError> {
        self.codes
            .insert(code.clone(), CodeState::Unused(grant.clone()));
        Ok(Issued::Saved)
    }

    fn find(&mut self, code: &AuthorizationCode) -> Result<CodeState, StorageError> {
        if let Some(error) = self.failed_finds.pop_front() {
            return Err(error);
        }
        Ok(self.codes.get(code).cloned().unwrap_or(CodeState::Absent))
    }

    fn exchange(&mut self, record: &ExchangeRecord) -> Result<Exchanged, StorageError> {
        let result = self
            .exchanges
            .pop_front()
            .unwrap_or(Ok(Exchanged::Exchanged));
        if result == Ok(Exchanged::Exchanged) {
            self.codes.insert(
                record.code.clone(),
                CodeState::Used(Spent {
                    granted: record.granted.clone(),
                    token: record.token.clone(),
                }),
            );
        }
        result
    }

    fn revoke(&mut self, _: &ReplayRecord) -> Result<Revocation, StorageError> {
        let result = self
            .revocations
            .pop_front()
            .unwrap_or(Ok(Revocation::Revoked));
        if result == Ok(Revocation::Revoked) {
            self.revoked += 1;
        }
        result
    }
}

fn code() -> AuthorizationCode {
    AuthorizationCode::new("code".to_owned()).unwrap_or_else(|_| unreachable!())
}

fn present(storage: &mut Scripted) -> Result<Exchange, HostError> {
    let presentation = Presentation {
        code: code(),
        client: ClientId::new("client".to_owned()).unwrap_or_else(|_| unreachable!()),
        token: TokenId::new("token".to_owned()).unwrap_or_else(|_| unreachable!()),
        authentication: ClientAuthentication::Authenticated,
        redirect: RedirectMatch::SameRedirectUri,
        verifier: VerifierMatch::VerifierMatches,
    };
    exchange(storage, Time::new(0), &presentation)
}

fn issued() -> Scripted {
    let mut storage = Scripted::default();
    let grant = Grant {
        client: ClientId::new("client".to_owned()).unwrap_or_else(|_| unreachable!()),
        expires_at: Time::new(1),
        version: OauthVersion::Oauth20,
        challenge: CodeChallenge::WithChallenge,
        kind: ClientKind::Confidential,
    };
    assert_eq!(storage.issue(&code(), &grant), Ok(Issued::Saved));
    storage
}

fn spent() -> Scripted {
    let mut storage = issued();
    assert!(matches!(present(&mut storage), Ok(Exchange::Granted(_))));
    storage
}

fn serializations<T: Clone>(count: usize) -> VecDeque<Result<T, StorageError>> {
    std::iter::repeat_n(Err(StorageError::Serialization), count).collect()
}

fn lost_connections(count: usize) -> VecDeque<StorageError> {
    std::iter::repeat_n(StorageError::ConnectionLost, count).collect()
}

const REFUSED: Result<Exchange, HostError> = Ok(Exchange::Refused(Refusal::InvalidGrant));

fn revoke_failure(error: StorageError) -> Result<Exchange, HostError> {
    Err(HostError::Storage {
        stage: Stage::Revoke,
        error,
    })
}

#[test]
fn a_replay_is_refused_only_after_its_revocation() {
    let mut storage = spent();
    assert_eq!(present(&mut storage), REFUSED);
    assert_eq!(storage.revoked, 1);
}

#[test]
fn a_revocation_that_keeps_failing_is_an_error() {
    let mut storage = spent();
    storage.revocations = serializations(5);
    assert_eq!(present(&mut storage), REFUSED);

    storage.revocations = serializations(6);
    assert_eq!(
        present(&mut storage),
        revoke_failure(StorageError::Serialization)
    );

    let failed = StorageError::Failed(Cause::new("down"));
    storage.revocations = [Err(failed.clone())].into();
    assert_eq!(present(&mut storage), revoke_failure(failed));

    storage.revocations = [Ok(Revocation::TokenNotRecorded)].into();
    assert_eq!(present(&mut storage), Err(HostError::RevocationNotRecorded));
}

#[test]
fn a_revocation_on_a_lost_connection_is_repeated() {
    let mut storage = spent();
    storage.revocations = lost_connections(5).into_iter().map(Err).collect();
    assert_eq!(present(&mut storage), REFUSED);
    assert_eq!(storage.revoked, 1);

    storage.revocations = lost_connections(6).into_iter().map(Err).collect();
    assert_eq!(
        present(&mut storage),
        revoke_failure(StorageError::ConnectionLost)
    );
    assert_eq!(storage.revoked, 1);
}

#[test]
fn a_lookup_on_a_lost_connection_is_repeated() {
    let mut storage = issued();
    storage.failed_finds = lost_connections(6);
    assert_eq!(
        present(&mut storage),
        Err(HostError::Storage {
            stage: Stage::Find,
            error: StorageError::ConnectionLost,
        })
    );
    assert!(storage.failed_finds.is_empty());

    storage.failed_finds = lost_connections(5);
    assert!(matches!(present(&mut storage), Ok(Exchange::Granted(_))));
}

#[test]
fn lookups_and_revocations_share_the_limit_of_retries() {
    let mut storage = spent();
    storage.failed_finds = lost_connections(3);
    storage.revocations = lost_connections(3).into_iter().map(Err).collect();
    assert_eq!(
        present(&mut storage),
        revoke_failure(StorageError::ConnectionLost)
    );
}

#[test]
fn an_exchange_that_keeps_failing_is_an_error() {
    let mut storage = issued();
    storage.exchanges = serializations(6);
    assert_eq!(
        present(&mut storage),
        Err(HostError::Storage {
            stage: Stage::Write,
            error: StorageError::Serialization,
        })
    );
    storage.exchanges = std::iter::repeat_n(Ok(Exchanged::CodeNotUnused), 4).collect();
    assert_eq!(present(&mut storage), Err(HostError::Contention));
}

#[test]
fn a_write_on_a_lost_connection_is_not_repeated() {
    let mut storage = issued();
    storage.exchanges = [
        Err(StorageError::ConnectionLost),
        Ok(Exchanged::Exchanged),
    ]
    .into();
    assert_eq!(
        present(&mut storage),
        Err(HostError::Storage {
            stage: Stage::Write,
            error: StorageError::ConnectionLost,
        })
    );
    assert_eq!(storage.exchanges.len(), 1);
}

#[test]
fn the_rule_answers_a_taken_token_number() {
    let mut storage = issued();
    storage.exchanges = [Ok(Exchanged::TokenTaken)].into();
    assert_eq!(
        present(&mut storage),
        Ok(Exchange::Refused(Refusal::HostReusedNumber))
    );
}
