use std::fmt;

use base64::Engine as _;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use saniwa_lyren_exchange::{
    AuthorizationCode, BindingSlot, ClientId, ClientKind, Closing, CodeBinding, CodeChallenge,
    CodeState, EmptyIdentifier, Grant, IdentityState, IssueCheck, IssuedToken, LoginState,
    NonceSlot, OauthVersion, SessionId, SessionRecord, SessionSlot, Spent, State, Time, TokenId,
    TokenSlot, TokenStatus, UserId, check_issue, presence_of_nonce,
};

use crate::domain::attempt::UnixSeconds;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct UnreadableRows;

macro_rules! digest {
    ($name:ident, $id:ident) => {
        #[derive(Clone, Copy, PartialEq, Eq)]
        pub struct $name([u8; 32]);

        impl $name {
            pub fn new(digest: [u8; 32]) -> Self {
                Self(digest)
            }

            pub fn from_column(bytes: &[u8]) -> Result<Self, UnreadableRows> {
                bytes.try_into().map(Self).map_err(|_| UnreadableRows)
            }

            pub fn as_bytes(&self) -> &[u8] {
                &self.0
            }

            pub fn id(&self) -> $id {
                $id::new(URL_SAFE_NO_PAD.encode(self.0)).expect("a digest is never empty")
            }
        }

        impl fmt::Debug for $name {
            fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
                formatter.write_str(concat!(stringify!($name), "(..)"))
            }
        }
    };
}

digest!(CodeDigest, AuthorizationCode);
digest!(TokenDigest, TokenId);
digest!(SessionDigest, SessionId);

impl SessionDigest {
    pub fn of_id(session: &SessionId) -> Result<Self, UnreadableRows> {
        let bytes = URL_SAFE_NO_PAD.decode(session.as_str()).map_err(|_| UnreadableRows)?;
        Self::from_column(&bytes)
    }
}

pub fn session_to_end(closing: &Closing) -> Result<Option<SessionDigest>, UnreadableRows> {
    match closing {
        Closing::ClosesNothing => Ok(None),
        Closing::ClosesSession(session) => SessionDigest::of_id(session).map(Some),
    }
}

#[derive(Clone, PartialEq, Eq)]
pub struct RedirectUri(String);

impl RedirectUri {
    pub fn new(uri: String) -> Result<Self, EmptyIdentifier> {
        if uri.is_empty() { Err(EmptyIdentifier) } else { Ok(Self(uri)) }
    }
}

impl fmt::Debug for RedirectUri {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("RedirectUri(..)")
    }
}

#[derive(Clone, PartialEq, Eq)]
pub struct S256Challenge(String);

impl S256Challenge {
    pub fn of_sha256(digest: [u8; 32]) -> Self {
        Self(URL_SAFE_NO_PAD.encode(digest))
    }

    pub fn from_column(text: String) -> Result<Self, UnreadableRows> {
        let valid = text.len() == 43
            && text.bytes().all(|byte| byte.is_ascii_alphanumeric() || b"-_".contains(&byte));
        valid.then_some(Self(text)).ok_or(UnreadableRows)
    }
}

impl fmt::Debug for S256Challenge {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("S256Challenge(..)")
    }
}

#[derive(Clone, Copy)]
pub struct ColumnText<'a>(&'a str);

impl<'a> ColumnText<'a> {
    pub fn new(text: &'a str) -> Self {
        Self(text)
    }

    pub fn oauth_version(self) -> Result<OauthVersion, UnreadableRows> {
        match self.0 {
            "oauth_2_0" => Ok(OauthVersion::Oauth20),
            "oauth_2_1" => Ok(OauthVersion::Oauth21),
            _ => Err(UnreadableRows),
        }
    }

    pub fn client_kind(self) -> Result<ClientKind, UnreadableRows> {
        match self.0 {
            "confidential" => Ok(ClientKind::Confidential),
            "public" => Ok(ClientKind::Public),
            _ => Err(UnreadableRows),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SessionEnd {
    Open,
    Ended,
}

#[derive(Clone, Copy)]
pub struct ColumnFlag(bool);

impl ColumnFlag {
    pub fn new(flag: bool) -> Self {
        Self(flag)
    }

    pub fn session_end(self) -> SessionEnd {
        if self.0 { SessionEnd::Ended } else { SessionEnd::Open }
    }

    pub fn token_status(self) -> TokenStatus {
        if self.0 { TokenStatus::Revoked } else { TokenStatus::Active }
    }
}

pub fn time_of(seconds: UnixSeconds) -> Result<Time, UnreadableRows> {
    u64::try_from(seconds.get()).map(Time::new).map_err(|_| UnreadableRows)
}

pub struct CodeRow {
    pub client: ClientId,
    pub version: OauthVersion,
    pub kind: ClientKind,
    pub expires_at: Time,
    pub redirect_uri: RedirectUri,
    pub challenge: Option<S256Challenge>,
    pub nonce: NonceSlot,
    pub used: Option<TokenDigest>,
}

impl CodeRow {
    fn challenge_presence(&self) -> CodeChallenge {
        match self.challenge {
            Some(_) => CodeChallenge::WithChallenge,
            None => CodeChallenge::WithoutChallenge,
        }
    }

    fn state(&self) -> CodeState {
        let granted = Grant {
            client: self.client.clone(),
            expires_at: self.expires_at,
            version: self.version,
            challenge: self.challenge_presence(),
            kind: self.kind,
        };
        match self.used {
            None => CodeState::Unused(granted),
            Some(token) => CodeState::Used(Spent { granted, token: token.id() }),
        }
    }
}

pub struct BindingRow {
    pub client: ClientId,
    pub user: UserId,
    pub session: SessionDigest,
    pub signed_in_at: Time,
}

pub struct SessionRow {
    pub user: UserId,
    pub signed_in_at: Time,
    pub idle_until: Time,
    pub expires_at: Time,
    pub end: SessionEnd,
}

impl SessionRow {
    // Neither the exchange nor the judgement of a token reads the consents.
    fn slot(&self) -> SessionSlot {
        match self.end {
            SessionEnd::Open => SessionSlot::SessionRunning(SessionRecord {
                user: self.user.clone(),
                signed_in_at: self.signed_in_at,
                idle_until: self.idle_until,
                expires_at: self.expires_at,
                consents: Default::default(),
            }),
            SessionEnd::Ended => SessionSlot::SessionFinished,
        }
    }
}

pub struct TokenRow {
    pub token: TokenDigest,
    pub code: CodeDigest,
    pub client: ClientId,
    pub session: SessionDigest,
    pub expires_at: Time,
    pub status: TokenStatus,
}

impl TokenRow {
    fn slot(&self) -> TokenSlot {
        TokenSlot::TokenOf(IssuedToken {
            code: self.code.id(),
            client: self.client.clone(),
            status: self.status,
        })
    }
}

pub struct CodeRows {
    pub code: CodeRow,
    pub binding: Option<BindingRow>,
    pub session: Option<SessionRow>,
    pub issued: Vec<TokenRow>,
}

#[derive(Clone, Copy)]
pub struct Linked<'a> {
    pub binding: &'a BindingRow,
    pub issued: Option<&'a TokenRow>,
}

impl CodeRows {
    pub fn linked(&self, code: &CodeDigest) -> Result<Linked<'_>, UnreadableRows> {
        let binding = self.binding.as_ref().ok_or(UnreadableRows)?;
        let issue = check_issue(
            &self.code.version,
            &self.code.kind,
            &self.code.challenge_presence(),
            &presence_of_nonce(&self.code.nonce),
        );
        if issue != IssueCheck::IssueAllowed || binding.client != self.code.client {
            return Err(UnreadableRows);
        }
        let issued = match (self.code.used, self.issued.as_slice()) {
            (None, []) => None,
            (Some(token), [row])
                if row.token == token
                    && row.code == *code
                    && row.client == self.code.client
                    && row.session == binding.session =>
            {
                Some(row)
            }
            _ => return Err(UnreadableRows),
        };
        Ok(Linked { binding, issued })
    }
}

pub struct Recorded {
    pub identity: IdentityState,
    pub login: LoginState,
}

impl Recorded {
    pub fn new(
        clock: Time,
        code: &CodeDigest,
        rows: Option<&CodeRows>,
        taken: Option<&TokenRow>,
    ) -> Result<Self, UnreadableRows> {
        let linked = rows.map(|rows| rows.linked(code)).transpose()?;
        let codes = rows.map(|rows| (code.id(), rows.code.state())).into_iter().collect();
        let nonces = rows.map(|rows| (code.id(), rows.code.nonce.clone())).into_iter().collect();
        let tokens = linked
            .and_then(|linked| linked.issued)
            .into_iter()
            .chain(taken)
            .map(|row| (row.token.id(), row.slot()))
            .collect();
        let bindings = linked
            .map(|linked| {
                let binding = CodeBinding {
                    client: linked.binding.client.clone(),
                    user: linked.binding.user.clone(),
                    session: linked.binding.session.id(),
                    signed_in_at: linked.binding.signed_in_at,
                };
                (code.id(), BindingSlot::BoundTo(binding))
            })
            .into_iter()
            .collect();
        let sessions = linked
            .zip(rows.and_then(|rows| rows.session.as_ref()))
            .map(|(linked, session)| (linked.binding.session.id(), session.slot()))
            .into_iter()
            .collect();
        Ok(Self {
            identity: IdentityState { current: State { clock, codes, tokens }, nonces },
            login: LoginState { sessions, logins: Default::default(), bindings },
        })
    }
}

#[cfg(test)]
mod tests {
    use saniwa_lyren_exchange::{ClientKind, Closing, OauthVersion, SessionId, Time, TokenStatus};

    use super::{
        CodeDigest, ColumnFlag, ColumnText, RedirectUri, S256Challenge, SessionDigest, SessionEnd,
        UnreadableRows, session_to_end, time_of,
    };
    use crate::domain::attempt::UnixSeconds;

    #[test]
    fn gives_the_rules_a_digest_as_base64url_without_padding() {
        let digest = SessionDigest::new([0xfb; 32]);
        let id = digest.id();
        assert_eq!(id.as_str(), "-_v7-_v7-_v7-_v7-_v7-_v7-_v7-_v7-_v7-_v7-_s");
        assert_eq!(SessionDigest::of_id(&id), Ok(digest));
        assert_eq!(session_to_end(&Closing::ClosesSession(id)), Ok(Some(digest)));
        assert_eq!(session_to_end(&Closing::ClosesNothing), Ok(None));
        for text in ["1", "AAAA", "+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/v7+/s"] {
            let id = SessionId::new(text.to_owned()).unwrap();
            assert_eq!(SessionDigest::of_id(&id), Err(UnreadableRows), "{text}");
        }
    }

    #[test]
    fn reads_a_digest_of_32_bytes_only() {
        for length in [0, 31, 33] {
            let read = CodeDigest::from_column(&vec![1; length]);
            assert_eq!(read, Err(UnreadableRows), "{length}");
        }
        assert_eq!(CodeDigest::from_column(&[1; 32]), Ok(CodeDigest::new([1; 32])));
    }

    #[test]
    fn reads_only_the_known_values_of_a_column() {
        let read = |text| {
            let text = ColumnText::new(text);
            (text.oauth_version(), text.client_kind())
        };
        assert_eq!(read("oauth_2_0").0, Ok(OauthVersion::Oauth20));
        assert_eq!(read("oauth_2_1").0, Ok(OauthVersion::Oauth21));
        assert_eq!(read("confidential").1, Ok(ClientKind::Confidential));
        assert_eq!(read("public").1, Ok(ClientKind::Public));
        for text in ["", "Public", "oauth_3_0"] {
            assert_eq!(read(text), (Err(UnreadableRows), Err(UnreadableRows)), "{text}");
        }
        assert_eq!(ColumnFlag::new(true).session_end(), SessionEnd::Ended);
        assert_eq!(ColumnFlag::new(false).session_end(), SessionEnd::Open);
        assert_eq!(ColumnFlag::new(true).token_status(), TokenStatus::Revoked);
        assert_eq!(ColumnFlag::new(false).token_status(), TokenStatus::Active);
        assert_eq!(time_of(UnixSeconds::new(-1)), Err(UnreadableRows));
        assert_eq!(time_of(UnixSeconds::new(0)), Ok(Time::new(0)));
    }

    #[test]
    fn reads_a_challenge_of_43_base64url_characters_only() {
        let computed = S256Challenge::of_sha256([7; 32]);
        assert!(S256Challenge::from_column("A".repeat(43)).is_ok());
        for text in ["A".repeat(42), "A".repeat(44), "+".repeat(43), "=".repeat(43)] {
            assert_eq!(S256Challenge::from_column(text), Err(UnreadableRows));
        }
        assert_eq!(format!("{computed:?}"), "S256Challenge(..)");
        assert_eq!(format!("{:?}", CodeDigest::new([1; 32])), "CodeDigest(..)");
        assert!(RedirectUri::new(String::new()).is_err());
    }
}
