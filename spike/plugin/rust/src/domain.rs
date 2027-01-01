#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct EmptyValue;

macro_rules! text_value {
    ($name:ident) => {
        #[derive(Debug, Clone, PartialEq, Eq)]
        pub struct $name(String);

        impl $name {
            pub fn parse(value: &str) -> Result<Self, EmptyValue> {
                if value.is_empty() {
                    Err(EmptyValue)
                } else {
                    Ok(Self(value.to_owned()))
                }
            }

            pub fn as_str(&self) -> &str {
                &self.0
            }
        }
    };
}

text_value!(AuthorizationCode);
text_value!(ClientId);
text_value!(TokenId);

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Time(i64);

impl Time {
    pub const fn from_unix_seconds(seconds: i64) -> Self {
        Self(seconds)
    }

    pub const fn unix_seconds(self) -> i64 {
        self.0
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Refusal {
    UnknownCode,
    OtherClient,
    Expired,
    AlreadyUsed,
    UnexpectedResponse,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Grant {
    client: ClientId,
    expires_at: Time,
}

impl Grant {
    pub fn new(client: ClientId, expires_at: Time) -> Self {
        Self { client, expires_at }
    }

    pub fn client(&self) -> &ClientId {
        &self.client
    }

    pub fn expires_at(&self) -> Time {
        self.expires_at
    }

    pub fn authorize(&self, client: &ClientId, now: Time) -> Result<(), Refusal> {
        if &self.client != client {
            Err(Refusal::OtherClient)
        } else if now >= self.expires_at {
            Err(Refusal::Expired)
        } else {
            Ok(())
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Request {
    client: ClientId,
    token: TokenId,
    now: Time,
}

impl Request {
    pub fn new(client: ClientId, token: TokenId, now: Time) -> Self {
        Self { client, token, now }
    }

    pub fn client(&self) -> &ClientId {
        &self.client
    }

    pub fn token(&self) -> &TokenId {
        &self.token
    }

    pub fn now(&self) -> Time {
        self.now
    }
}
