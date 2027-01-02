use std::collections::BTreeSet;
use std::net::SocketAddr;
use std::path::{Component, Path, PathBuf};

use serde::Deserialize;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct BaseDirectory(PathBuf);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct NotAnAbsoluteDirectory;

impl BaseDirectory {
    pub fn new(path: PathBuf) -> Result<Self, NotAnAbsoluteDirectory> {
        let valid = path.is_absolute() && !has_parent(&path);
        valid.then_some(Self(path)).ok_or(NotAnAbsoluteDirectory)
    }
}

#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct FileName(String);

impl FileName {
    fn parse(text: String) -> Result<Self, SettingsError> {
        let valid = !matches!(text.as_str(), "" | "." | "..") && !text.contains(['/', '\\']);
        valid.then_some(Self(text)).ok_or(SettingsError::InvalidFileName)
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

pub struct Settings {
    idp: PathBuf,
    clients: Vec<PathBuf>,
    listen: SocketAddr,
    client_secrets_directory: PathBuf,
    server_secrets_directory: PathBuf,
    signing_key: FileName,
    published_keys: Vec<FileName>,
}

impl Settings {
    pub fn idp(&self) -> &Path {
        &self.idp
    }

    pub fn clients(&self) -> &[PathBuf] {
        &self.clients
    }

    pub fn listen(&self) -> SocketAddr {
        self.listen
    }

    pub fn client_secrets_directory(&self) -> &Path {
        &self.client_secrets_directory
    }

    pub fn server_secrets_directory(&self) -> &Path {
        &self.server_secrets_directory
    }

    pub fn signing_key(&self) -> &FileName {
        &self.signing_key
    }

    pub fn published_keys(&self) -> &[FileName] {
        &self.published_keys
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SettingsError {
    NotAnObject,
    Invalid { line: usize, column: usize },
    EmptyPath,
    NoClients,
    ListenAddress,
    ParentDirectory,
    OverlappingSecretDirectories,
    InvalidFileName,
    RepeatedKey,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Members {
    idp: String,
    clients: Vec<String>,
    listen: Option<String>,
    client_secrets_directory: String,
    server_secrets_directory: String,
    signing_key: String,
    #[serde(default)]
    published_keys: Vec<String>,
}

pub fn parse(bytes: &[u8], directory: &BaseDirectory) -> Result<Settings, SettingsError> {
    if bytes.iter().find(|byte| !byte.is_ascii_whitespace()) != Some(&b'{') {
        return Err(SettingsError::NotAnObject);
    }
    let members: Members = serde_json::from_slice(bytes).map_err(|error| {
        SettingsError::Invalid { line: error.line(), column: error.column() }
    })?;

    if members.clients.is_empty() {
        return Err(SettingsError::NoClients);
    }
    let idp = resolve(directory, &members.idp)?;
    let clients = members
        .clients
        .iter()
        .map(|path| resolve(directory, path))
        .collect::<Result<Vec<_>, _>>()?;
    let listen: SocketAddr = match members.listen {
        Some(text) => text.parse().map_err(|_| SettingsError::ListenAddress)?,
        None => SocketAddr::from(([127, 0, 0, 1], 8080)),
    };
    let client_secrets_directory =
        resolve_without_parent(directory, &members.client_secrets_directory)?;
    let server_secrets_directory =
        resolve_without_parent(directory, &members.server_secrets_directory)?;
    if overlap(&client_secrets_directory, &server_secrets_directory) {
        return Err(SettingsError::OverlappingSecretDirectories);
    }
    let signing_key = FileName::parse(members.signing_key)?;
    let published_keys = members
        .published_keys
        .into_iter()
        .map(FileName::parse)
        .collect::<Result<Vec<_>, _>>()?;
    let repeated = {
        let mut names = BTreeSet::from([&signing_key]);
        !published_keys.iter().all(|name| names.insert(name))
    };
    if repeated {
        return Err(SettingsError::RepeatedKey);
    }

    Ok(Settings {
        idp,
        clients,
        listen,
        client_secrets_directory,
        server_secrets_directory,
        signing_key,
        published_keys,
    })
}

fn resolve(directory: &BaseDirectory, text: &str) -> Result<PathBuf, SettingsError> {
    if text.is_empty() {
        return Err(SettingsError::EmptyPath);
    }
    Ok(directory.0.join(text))
}

fn has_parent(path: &Path) -> bool {
    path.components().any(|part| part == Component::ParentDir)
}

fn resolve_without_parent(
    directory: &BaseDirectory,
    text: &str,
) -> Result<PathBuf, SettingsError> {
    if has_parent(Path::new(text)) {
        return Err(SettingsError::ParentDirectory);
    }
    resolve(directory, text)
}

fn overlap(one: &Path, other: &Path) -> bool {
    let (one, other) = (lexical(one), lexical(other));
    one.starts_with(&other) || other.starts_with(&one)
}

fn lexical(path: &Path) -> PathBuf {
    path.components().filter(|part| *part != Component::CurDir).collect()
}

#[cfg(test)]
mod tests {
    use std::net::SocketAddr;
    use std::path::{Path, PathBuf};

    use serde_json::{Value, json};

    use super::{BaseDirectory, NotAnAbsoluteDirectory, Settings, SettingsError, parse};

    fn members() -> Value {
        json!({
            "idp": "idp.json",
            "clients": ["clients", "/srv/more"],
            "client_secrets_directory": "client-values",
            "server_secrets_directory": "server-values",
            "signing_key": "current.pem",
        })
    }

    fn with(name: &str, value: Value) -> Value {
        let mut changed = members();
        changed[name] = value;
        changed
    }

    fn parse_in(directory: &str, value: &Value) -> Result<Settings, SettingsError> {
        let directory = BaseDirectory::new(PathBuf::from(directory)).unwrap();
        parse(value.to_string().as_bytes(), &directory)
    }

    fn failure(value: &Value) -> Option<SettingsError> {
        parse_in("/etc/saniwa", value).err()
    }

    #[test]
    fn resolves_relative_paths_from_the_directory_of_the_file() {
        let settings = parse_in("/etc/saniwa", &members()).unwrap();
        assert_eq!(settings.idp(), Path::new("/etc/saniwa/idp.json"));
        assert_eq!(
            settings.clients(),
            [PathBuf::from("/etc/saniwa/clients"), PathBuf::from("/srv/more")]
        );
        assert_eq!(
            settings.client_secrets_directory(),
            Path::new("/etc/saniwa/client-values")
        );
        assert_eq!(
            settings.server_secrets_directory(),
            Path::new("/etc/saniwa/server-values")
        );
        assert_eq!(settings.listen(), SocketAddr::from(([127, 0, 0, 1], 8080)));
        assert_eq!(settings.signing_key().as_str(), "current.pem");
        assert!(settings.published_keys().is_empty());
    }

    #[test]
    fn reads_the_optional_members() {
        let mut value = with("listen", json!("0.0.0.0:9000"));
        value["published_keys"] = json!(["next.pem", "previous.pem"]);
        let settings = parse_in("/etc/saniwa", &value).unwrap();
        assert_eq!(settings.listen(), SocketAddr::from(([0, 0, 0, 0], 9000)));
        assert_eq!(settings.published_keys().len(), 2);
    }

    #[test]
    fn rejects_what_is_not_the_expected_object() {
        assert_eq!(failure(&json!([])), Some(SettingsError::NotAnObject));
        for value in [with("unknown", json!(1)), with("idp", json!(null))] {
            assert!(matches!(failure(&value), Some(SettingsError::Invalid { .. })), "{value}");
        }
    }

    #[test]
    fn rejects_values_out_of_range() {
        for (value, expected) in [
            (with("clients", json!([])), SettingsError::NoClients),
            (with("clients", json!([""])), SettingsError::EmptyPath),
            (with("idp", json!("")), SettingsError::EmptyPath),
            (with("listen", json!("localhost")), SettingsError::ListenAddress),
        ] {
            assert_eq!(failure(&value), Some(expected), "{value}");
        }
    }

    #[test]
    fn rejects_a_key_that_is_not_one_file_name() {
        for name in ["", ".", "..", "a/b", "a\\b", "/current.pem"] {
            for value in [
                with("signing_key", json!(name)),
                with("published_keys", json!([name])),
            ] {
                assert_eq!(failure(&value), Some(SettingsError::InvalidFileName), "{name:?}");
            }
        }
    }

    #[test]
    fn rejects_directories_that_overlap() {
        for path in [
            "./client-values/",
            "client-values/server",
            ".",
            "client-values/./a",
            "/etc/saniwa/client-values/server",
            "/etc/./saniwa/client-values",
            "/etc",
        ] {
            let value = with("server_secrets_directory", json!(path));
            for directory in ["/etc/saniwa", "/etc/./saniwa/"] {
                assert_eq!(
                    parse_in(directory, &value).err(),
                    Some(SettingsError::OverlappingSecretDirectories),
                    "{directory:?} {path:?}"
                );
            }
        }
        let value = with("client_secrets_directory", json!("server-values/clients"));
        assert_eq!(failure(&value), Some(SettingsError::OverlappingSecretDirectories));
        for path in ["client-values-2", "/srv/server-values"] {
            assert_eq!(failure(&with("server_secrets_directory", json!(path))), None, "{path:?}");
        }
    }

    #[test]
    fn accepts_the_directory_of_the_file_next_to_an_unrelated_one() {
        let mut value = with("client_secrets_directory", json!("."));
        value["server_secrets_directory"] = json!("/srv/server-values");
        assert_eq!(failure(&value), None);
    }

    #[test]
    fn needs_an_absolute_base_directory_without_a_parent() {
        for path in ["", ".", "conf", "../conf", "/etc/../srv"] {
            assert_eq!(
                BaseDirectory::new(PathBuf::from(path)),
                Err(NotAnAbsoluteDirectory),
                "{path:?}"
            );
        }
    }

    #[test]
    fn rejects_a_parent_directory_in_either_directory() {
        for name in ["client_secrets_directory", "server_secrets_directory"] {
            for path in ["..", "../values", "keys/../client-values"] {
                let value = with(name, json!(path));
                assert_eq!(failure(&value), Some(SettingsError::ParentDirectory), "{value}");
            }
        }
    }

    #[test]
    fn rejects_a_repeated_key() {
        for published in [json!(["current.pem"]), json!(["next.pem", "next.pem"])] {
            let value = with("published_keys", published);
            assert_eq!(failure(&value), Some(SettingsError::RepeatedKey), "{value}");
        }
    }
}
