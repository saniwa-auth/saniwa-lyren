use saniwa_lyren_plugin::rules::{
    ClientId, ClientKind, CodeChallenge, CodeState, Grant, OauthVersion, Spent, Time, TokenId,
};
use saniwa_lyren_plugin::{CorruptValue, GrantCodec};

pub struct GrantColumns {
    // Identifiers are bytes, because TEXT cannot hold NUL.
    pub(crate) client_id: Vec<u8>,
    pub(crate) expires_at: i64,
    pub(crate) version: i16,
    pub(crate) with_challenge: bool,
    pub(crate) public_client: bool,
}

pub struct PostgresCodec;

impl GrantCodec for PostgresCodec {
    type Stored = GrantColumns;

    fn encode(grant: &Grant) -> GrantColumns {
        let Grant {
            client,
            expires_at,
            version,
            challenge,
            kind,
        } = grant;
        GrantColumns {
            client_id: client.as_str().as_bytes().to_vec(),
            // BIGINT keeps all 64 bits; SQL never compares this column.
            expires_at: expires_at.get().cast_signed(),
            version: match version {
                OauthVersion::Oauth20 => 20,
                OauthVersion::Oauth21 => 21,
            },
            with_challenge: match challenge {
                CodeChallenge::WithChallenge => true,
                CodeChallenge::WithoutChallenge => false,
            },
            public_client: match kind {
                ClientKind::Public => true,
                ClientKind::Confidential => false,
            },
        }
    }

    fn decode(stored: &GrantColumns) -> Result<Grant, CorruptValue> {
        let GrantColumns {
            client_id,
            expires_at,
            version,
            with_challenge,
            public_client,
        } = stored;
        Ok(Grant {
            client: ClientId::new(text(client_id.clone())?).map_err(|_| CorruptValue)?,
            expires_at: Time::new(expires_at.cast_unsigned()),
            version: match version {
                20 => OauthVersion::Oauth20,
                21 => OauthVersion::Oauth21,
                _ => return Err(CorruptValue),
            },
            challenge: if *with_challenge {
                CodeChallenge::WithChallenge
            } else {
                CodeChallenge::WithoutChallenge
            },
            kind: if *public_client {
                ClientKind::Public
            } else {
                ClientKind::Confidential
            },
        })
    }
}

pub(crate) fn text(bytes: Vec<u8>) -> Result<String, CorruptValue> {
    String::from_utf8(bytes).map_err(|_| CorruptValue)
}

pub(crate) fn decode_code(
    stored: &GrantColumns,
    used_by: Option<Vec<u8>>,
) -> Result<CodeState, CorruptValue> {
    let granted = PostgresCodec::decode(stored)?;
    Ok(match used_by {
        None => CodeState::Unused(granted),
        Some(token) => CodeState::Used(Spent {
            granted,
            token: TokenId::new(text(token)?).map_err(|_| CorruptValue)?,
        }),
    })
}

saniwa_lyren_plugin::verify_codec!(PostgresCodec);
