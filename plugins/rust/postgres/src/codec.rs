use saniwa_lyren_plugin::rules::{ClientId, CodeState, Grant, OauthVersion, Spent, Time, TokenId};
use saniwa_lyren_plugin::{CorruptValue, GrantCodec};

pub struct GrantColumns {
    pub(crate) client_id: String,
    pub(crate) expires_at: i64,
    pub(crate) version: i16,
}

pub struct PostgresCodec;

impl GrantCodec for PostgresCodec {
    type Stored = GrantColumns;

    fn encode(grant: &Grant) -> GrantColumns {
        let Grant {
            client,
            expires_at,
            version,
        } = grant;
        GrantColumns {
            client_id: client.as_str().to_owned(),
            // BIGINT keeps all 64 bits; SQL never compares this column.
            expires_at: expires_at.get().cast_signed(),
            version: match version {
                OauthVersion::Oauth20 => 20,
                OauthVersion::Oauth21 => 21,
            },
        }
    }

    fn decode(stored: &GrantColumns) -> Result<Grant, CorruptValue> {
        let GrantColumns {
            client_id,
            expires_at,
            version,
        } = stored;
        Ok(Grant {
            client: ClientId::new(client_id.clone()).map_err(|_| CorruptValue)?,
            expires_at: Time::new(expires_at.cast_unsigned()),
            version: match version {
                20 => OauthVersion::Oauth20,
                21 => OauthVersion::Oauth21,
                _ => return Err(CorruptValue),
            },
        })
    }
}

pub(crate) fn decode_code(
    stored: &GrantColumns,
    used_by: Option<String>,
) -> Result<CodeState, CorruptValue> {
    let granted = PostgresCodec::decode(stored)?;
    Ok(match used_by {
        None => CodeState::Unused(granted),
        Some(token) => CodeState::Used(Spent {
            granted,
            token: TokenId::new(token).map_err(|_| CorruptValue)?,
        }),
    })
}

saniwa_lyren_plugin::verify_codec!(PostgresCodec);
