#![cfg(feature = "development")]

use std::collections::BTreeMap;

use saniwa_lyren_plugin::development::connect_unverified;
use saniwa_lyren_plugin::rules::{
    AuthorizationCode, ClientAuthentication, ClientId, ClientKind, CodeChallenge, CodeState,
    ExchangeRecord, Grant, Issuance, NoncePresence, OauthVersion, Presentation, RedirectMatch,
    ReplayRecord, Spent, Time, TokenId, VerifierMatch,
};
use saniwa_lyren_plugin::{Exchange, Exchanged, Issue, Issued, Revocation, Storage, StorageError};

#[derive(Default)]
struct Unchecked {
    codes: BTreeMap<AuthorizationCode, CodeState>,
}

impl Storage for Unchecked {
    fn issue(&mut self, code: &AuthorizationCode, grant: &Grant) -> Result<Issued, StorageError> {
        self.codes
            .insert(code.clone(), CodeState::Unused(grant.clone()));
        Ok(Issued::Saved)
    }

    fn find(&mut self, code: &AuthorizationCode) -> Result<CodeState, StorageError> {
        Ok(self.codes.get(code).cloned().unwrap_or(CodeState::Absent))
    }

    fn exchange(&mut self, record: &ExchangeRecord) -> Result<Exchanged, StorageError> {
        let spent = Spent {
            granted: record.granted.clone(),
            token: record.token.clone(),
        };
        self.codes
            .insert(record.code.clone(), CodeState::Used(spent));
        Ok(Exchanged::Exchanged)
    }

    fn revoke(&mut self, _: &ReplayRecord) -> Result<Revocation, StorageError> {
        Ok(Revocation::Revoked)
    }
}

#[test]
fn an_unverified_storage_runs_the_same_host_flow() {
    let code = AuthorizationCode::new("code".to_owned()).expect("not empty");
    let client = ClientId::new("client".to_owned()).expect("not empty");
    let mut provider = connect_unverified(Unchecked::default());
    let issuance = Issuance {
        code: code.clone(),
        client: client.clone(),
        expires_at: Time::new(1),
        version: OauthVersion::Oauth20,
        challenge: CodeChallenge::WithChallenge,
        kind: ClientKind::Confidential,
        nonce: NoncePresence::WithoutNonce,
    };
    assert_eq!(
        provider.issue(Time::new(0), &issuance),
        Ok(Issue::Registered)
    );
    let presentation = Presentation {
        code,
        client,
        token: TokenId::new("token".to_owned()).expect("not empty"),
        authentication: ClientAuthentication::Authenticated,
        redirect: RedirectMatch::SameRedirectUri,
        verifier: VerifierMatch::VerifierMatches,
    };
    assert!(matches!(
        provider.exchange(Time::new(0), &presentation),
        Ok(Exchange::Granted(_))
    ));
}
