use std::fmt;
use std::net::IpAddr;
use std::path::{Path, PathBuf};
use std::time::Duration;

use rustls_pki_types::CertificateDer;
use rustls_pki_types::pem::PemObject;

const MAX_SCHEMA_NAME_BYTES: usize = 63;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ConnectionError {
    SocketDirectory,
    NotLoopback,
    Host,
    Port,
    DatabaseName,
    UserName,
    SchemaName,
    Certificates,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SocketDirectory(PathBuf);

impl SocketDirectory {
    pub fn new(path: PathBuf) -> Result<Self, ConnectionError> {
        let absolute = path.is_absolute();
        absolute.then_some(Self(path)).ok_or(ConnectionError::SocketDirectory)
    }

    pub fn as_path(&self) -> &Path {
        &self.0
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct LoopbackAddress(IpAddr);

impl LoopbackAddress {
    pub fn new(address: IpAddr) -> Result<Self, ConnectionError> {
        let loopback = address.is_loopback();
        loopback.then_some(Self(address)).ok_or(ConnectionError::NotLoopback)
    }

    pub fn get(self) -> IpAddr {
        self.0
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RemoteHost(String);

impl RemoteHost {
    pub fn new(text: &str) -> Result<Self, ConnectionError> {
        let loopback = text.parse::<IpAddr>().is_ok_and(|address| address.is_loopback());
        // tokio-postgres reads a host that starts with a slash as a socket directory.
        let valid = !text.is_empty() && !text.starts_with('/') && !text.contains('\0') && !loopback;
        valid.then(|| Self(text.to_owned())).ok_or(ConnectionError::Host)
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

pub struct CaPem<'a>(&'a [u8]);

impl<'a> CaPem<'a> {
    pub fn new(bytes: &'a [u8]) -> Self {
        Self(bytes)
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct CaCertificates(Vec<CertificateDer<'static>>);

impl CaCertificates {
    pub fn from_pem(pem: CaPem<'_>) -> Result<Self, ConnectionError> {
        let certificates = CertificateDer::pem_slice_iter(pem.0)
            .collect::<Result<Vec<_>, _>>()
            .map_err(|_| ConnectionError::Certificates)?;
        let found = !certificates.is_empty();
        found.then_some(Self(certificates)).ok_or(ConnectionError::Certificates)
    }

    pub fn certificates(&self) -> &[CertificateDer<'static>] {
        &self.0
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Endpoint {
    UnixSocket(SocketDirectory),
    Loopback(LoopbackAddress),
    Remote { host: RemoteHost, trusted: CaCertificates },
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Port(u16);

impl Port {
    pub fn new(number: u16) -> Result<Self, ConnectionError> {
        (number != 0).then_some(Self(number)).ok_or(ConnectionError::Port)
    }

    pub fn get(self) -> u16 {
        self.0
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct DatabaseName(String);

impl DatabaseName {
    pub fn new(text: &str) -> Result<Self, ConnectionError> {
        named(text).map(Self).ok_or(ConnectionError::DatabaseName)
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct UserName(String);

impl UserName {
    pub fn new(text: &str) -> Result<Self, ConnectionError> {
        named(text).map(Self).ok_or(ConnectionError::UserName)
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

fn named(text: &str) -> Option<String> {
    (!text.is_empty() && !text.contains('\0')).then(|| text.to_owned())
}

#[derive(Clone)]
pub struct Password(String);

impl Password {
    pub fn new(value: String) -> Self {
        Self(value)
    }

    pub fn as_bytes(&self) -> &[u8] {
        self.0.as_bytes()
    }
}

impl fmt::Debug for Password {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("Password(..)")
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct SchemaName(String);

impl SchemaName {
    pub fn new(text: &str) -> Result<Self, ConnectionError> {
        let valid = text.len() <= MAX_SCHEMA_NAME_BYTES
            && text.starts_with(|first: char| first.is_ascii_lowercase() || first == '_')
            && text
                .bytes()
                .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit() || byte == b'_');
        valid.then(|| Self(text.to_owned())).ok_or(ConnectionError::SchemaName)
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[derive(Clone, Debug)]
pub struct ConnectionSettings {
    pub endpoint: Endpoint,
    pub port: Port,
    pub database: DatabaseName,
    pub user: UserName,
    pub password: Option<Password>,
    pub schema: SchemaName,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct TimeLimits {
    pub connect: Duration,
    pub pool_wait: Duration,
    pub statement: Duration,
    pub idle_in_transaction: Duration,
    pub attempt: Duration,
}

impl Default for TimeLimits {
    fn default() -> Self {
        Self {
            connect: Duration::from_secs(5),
            pool_wait: Duration::from_secs(5),
            statement: Duration::from_secs(5),
            idle_in_transaction: Duration::from_secs(10),
            attempt: Duration::from_secs(10),
        }
    }
}

pub struct SessionOptions(String);

impl SessionOptions {
    pub fn new(schema: &SchemaName, limits: &TimeLimits) -> Self {
        Self(format!(
            "-c search_path={} -c statement_timeout={} -c idle_in_transaction_session_timeout={}",
            schema.as_str(),
            milliseconds(limits.statement),
            milliseconds(limits.idle_in_transaction),
        ))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

// PostgreSQL reads a limit of 0 as no limit.
fn milliseconds(limit: Duration) -> u128 {
    limit.as_millis().max(1)
}

#[cfg(test)]
mod tests {
    use std::net::IpAddr;
    use std::path::PathBuf;
    use std::time::Duration;

    use super::{
        CaCertificates, CaPem, ConnectionError, DatabaseName, LoopbackAddress, Password, Port,
        RemoteHost, SchemaName, SessionOptions, SocketDirectory, TimeLimits, UserName,
    };

    fn address(text: &str) -> IpAddr {
        text.parse().unwrap()
    }

    #[test]
    fn allows_plaintext_only_to_a_loopback_address() {
        for text in ["127.0.0.1", "127.1.2.3", "::1"] {
            assert!(LoopbackAddress::new(address(text)).is_ok(), "{text}");
            assert_eq!(RemoteHost::new(text).err(), Some(ConnectionError::Host), "{text}");
        }
        for text in ["10.0.0.1", "0.0.0.0", "::ffff:127.0.0.1"] {
            assert_eq!(
                LoopbackAddress::new(address(text)).err(),
                Some(ConnectionError::NotLoopback),
                "{text}"
            );
            assert!(RemoteHost::new(text).is_ok(), "{text}");
        }
        assert!(RemoteHost::new("localhost").is_ok());
        assert!(RemoteHost::new("db.example.com").is_ok());
    }

    #[test]
    fn rejects_values_out_of_range() {
        for text in ["", "/var/run/postgresql", "a\0b"] {
            assert!(RemoteHost::new(text).is_err(), "{text:?}");
        }
        assert!(SocketDirectory::new(PathBuf::from("/var/run/postgresql")).is_ok());
        assert!(SocketDirectory::new(PathBuf::from("run")).is_err());
        assert!(Port::new(0).is_err());
        assert!(Port::new(5432).is_ok());
        for text in ["", "a\0b"] {
            assert!(DatabaseName::new(text).is_err(), "{text:?}");
            assert!(UserName::new(text).is_err(), "{text:?}");
        }
    }

    #[test]
    fn accepts_a_schema_name_that_needs_no_quotes() {
        for text in ["a", "_", "saniwa_1", &"a".repeat(63)] {
            assert!(SchemaName::new(text).is_ok(), "{text:?}");
        }
        for text in ["", "1a", "A", "aB", "a-b", "a b", "a,b", "a\"", "é", &"a".repeat(64)] {
            assert_eq!(SchemaName::new(text).err(), Some(ConnectionError::SchemaName), "{text:?}");
        }
    }

    #[test]
    fn needs_a_certificate_for_tls() {
        let certificate = "-----BEGIN CERTIFICATE-----\nAAAA\n-----END CERTIFICATE-----\n";
        assert!(CaCertificates::from_pem(CaPem::new(certificate.as_bytes())).is_ok());
        for text in ["", "no certificate", "-----BEGIN CERTIFICATE-----\nAAAA\n"] {
            assert_eq!(
                CaCertificates::from_pem(CaPem::new(text.as_bytes())).err(),
                Some(ConnectionError::Certificates),
                "{text:?}"
            );
        }
    }

    #[test]
    fn keeps_the_password_out_of_debug_output() {
        let password = Password::new("test-only-password".to_owned());
        assert_eq!(format!("{password:?}"), "Password(..)");
    }

    #[test]
    fn limits_the_session() {
        let schema = SchemaName::new("saniwa").unwrap();
        assert_eq!(
            SessionOptions::new(&schema, &TimeLimits::default()).as_str(),
            "-c search_path=saniwa -c statement_timeout=5000 \
             -c idle_in_transaction_session_timeout=10000"
        );
        let limits = TimeLimits { statement: Duration::ZERO, ..TimeLimits::default() };
        assert!(SessionOptions::new(&schema, &limits).as_str().contains("statement_timeout=1 "));
    }
}
