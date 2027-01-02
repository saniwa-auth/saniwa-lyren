use std::collections::{BTreeMap, BTreeSet};
use std::fmt;

use saniwa_declarations::{ClientReport, Declarations, Problem, Report, SecretRef, Verdict};

const MIN_SECRET_CHARS: usize = 32;

pub struct Startup {
    declarations: Declarations,
    warnings: Vec<ClientReport>,
}

pub enum StartupRefusal {
    Problems(Vec<Problem>),
    RefusedClients(Vec<ClientReport>),
    NoDeclarations,
    NoClients,
}

impl Startup {
    pub fn judge(report: Report) -> Result<Self, StartupRefusal> {
        if !report.problems.is_empty() {
            return Err(StartupRefusal::Problems(report.problems));
        }
        let (refused, others): (Vec<_>, Vec<_>) =
            report.clients.into_iter().partition(|client| client.verdict == Verdict::Refused);
        if !refused.is_empty() {
            return Err(StartupRefusal::RefusedClients(refused));
        }
        let declarations = report.declarations.ok_or(StartupRefusal::NoDeclarations)?;
        if declarations.clients.is_empty() {
            return Err(StartupRefusal::NoClients);
        }
        let warnings =
            others.into_iter().filter(|client| client.verdict == Verdict::Warned).collect();
        Ok(Self { declarations, warnings })
    }

    pub fn declarations(&self) -> &Declarations {
        &self.declarations
    }

    pub fn warnings(&self) -> &[ClientReport] {
        &self.warnings
    }
}

pub struct ClientSecret(String);

impl ClientSecret {
    pub fn new(value: String) -> Self {
        Self(value)
    }
}

impl fmt::Debug for ClientSecret {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("ClientSecret(..)")
    }
}

pub enum SecretError {
    Missing(SecretRef),
    TooShort(SecretRef),
    Repeated { first: SecretRef, second: SecretRef },
}

impl fmt::Debug for SecretError {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Missing(name) => write!(formatter, "Missing({})", name.as_str()),
            Self::TooShort(name) => write!(formatter, "TooShort({})", name.as_str()),
            Self::Repeated { first, second } => {
                write!(formatter, "Repeated({}, {})", first.as_str(), second.as_str())
            }
        }
    }
}

pub struct ClientSecrets(BTreeMap<SecretRef, ClientSecret>);

impl ClientSecrets {
    pub fn judge(
        startup: &Startup,
        mut given: BTreeMap<SecretRef, ClientSecret>,
    ) -> Result<Self, Vec<SecretError>> {
        let required: BTreeSet<&SecretRef> = startup
            .declarations
            .clients
            .iter()
            .flat_map(|client| client.client_secret_refs())
            .collect();
        let mut found: BTreeMap<SecretRef, ClientSecret> = BTreeMap::new();
        let mut errors = Vec::new();
        for name in required {
            let Some(secret) = given.remove(name) else {
                errors.push(SecretError::Missing(name.clone()));
                continue;
            };
            if secret.0.chars().count() < MIN_SECRET_CHARS {
                errors.push(SecretError::TooShort(name.clone()));
            }
            if let Some((first, _)) = found.iter().find(|(_, other)| other.0 == secret.0) {
                errors.push(SecretError::Repeated { first: first.clone(), second: name.clone() });
            }
            found.insert(name.clone(), secret);
        }
        if errors.is_empty() { Ok(Self(found)) } else { Err(errors) }
    }

    pub fn get(&self, name: &SecretRef) -> Option<&ClientSecret> {
        self.0.get(name)
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;
    use std::path::{Path, PathBuf};

    use saniwa_declarations::{Report, SecretRef, Source, check, client_sources, read_source};
    use serde_json::{Value, json};

    use super::{ClientSecret, ClientSecrets, SecretError, Startup, StartupRefusal};

    const VALUE: &str = "test-only-value-0123456789abcdef";

    fn declarations() -> PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join("../declarations")
    }

    fn file(path: &str) -> Source {
        read_source(&declarations().join(path))
    }

    fn written(client: Value) -> Source {
        Source { file: "client.json".to_owned(), content: Ok(client.to_string().into_bytes()) }
    }

    fn report(clients: &[Source]) -> Report {
        check(&file("example/idp.json"), clients)
    }

    fn startup(clients: &[Source]) -> Startup {
        let Ok(startup) = Startup::judge(report(clients)) else {
            panic!("the declarations were refused");
        };
        startup
    }

    fn web() -> Startup {
        startup(&[file("example/clients/web.json")])
    }

    fn with_two_names() -> Startup {
        startup(&[written(json!({
            "client_id": "two-names-app",
            "client_kind": "confidential",
            "application_type": "web",
            "oauth_version": "2.1",
            "token_endpoint_auth_method": "client_secret_basic",
            "client_secret_refs": ["FIRST_TEST_NAME", "SECOND_TEST_NAME"],
            "redirect_uris": ["https://app.example.com/callback"],
        }))])
    }

    fn names(startup: &Startup) -> Vec<SecretRef> {
        let clients = &startup.declarations().clients;
        clients.iter().flat_map(|client| client.client_secret_refs()).cloned().collect()
    }

    fn given(startup: &Startup, values: &[&str]) -> BTreeMap<SecretRef, ClientSecret> {
        names(startup)
            .into_iter()
            .zip(values)
            .map(|(name, value)| (name, ClientSecret::new((*value).to_owned())))
            .collect()
    }

    fn errors(startup: &Startup, values: &[&str]) -> Vec<SecretError> {
        let Err(errors) = ClientSecrets::judge(startup, given(startup, values)) else {
            panic!("the values were accepted");
        };
        errors
    }

    #[test]
    fn starts_with_the_example() {
        let sources = client_sources(&[declarations().join("example/clients")]);
        let startup = startup(&sources);
        assert_eq!(startup.declarations().clients.len(), 2);
        assert!(startup.warnings().is_empty());
    }

    #[test]
    fn starts_with_a_warning_and_returns_it() {
        let startup = startup(&[written(json!({
            "client_id": "localhost-app",
            "client_kind": "public",
            "application_type": "native",
            "oauth_version": "2.1",
            "token_endpoint_auth_method": "none",
            "redirect_uris": ["http://localhost/callback"],
        }))]);
        let [warned] = startup.warnings() else {
            panic!("expected one warned client");
        };
        assert_eq!(warned.client_id.as_str(), "localhost-app");
        assert!(!warned.findings.is_empty());
    }

    #[test]
    fn refuses_a_report_with_a_problem() {
        let report = report(&[file("testdata/clients/invalid/unknown-member.json")]);
        assert!(matches!(Startup::judge(report), Err(StartupRefusal::Problems(_))));
    }

    #[test]
    fn refuses_a_refused_client_although_the_declarations_are_present() {
        let report = report(&[
            file("example/clients/native.json"),
            file("testdata/clients/valid/refused-by-rules.json"),
        ]);
        assert!(report.declarations.is_some());
        let Err(StartupRefusal::RefusedClients(refused)) = Startup::judge(report) else {
            panic!("expected the refused client");
        };
        let [client] = refused.as_slice() else {
            panic!("expected one refused client");
        };
        assert_eq!(client.client_id.as_str(), "refused-app");
    }

    #[test]
    fn refuses_a_report_without_declarations() {
        let report = Report {
            problems: Vec::new(),
            clients: Vec::new(),
            digests: None,
            declarations: None,
        };
        assert!(matches!(Startup::judge(report), Err(StartupRefusal::NoDeclarations)));
    }

    #[test]
    fn refuses_no_clients() {
        assert!(matches!(Startup::judge(report(&[])), Err(StartupRefusal::NoClients)));
    }

    #[test]
    fn accepts_a_value_of_32_characters_for_each_declared_name() {
        let startup = web();
        let declared = names(&startup);
        let [name] = declared.as_slice() else {
            panic!("expected one name");
        };
        for value in [VALUE.to_owned(), "テ".repeat(32)] {
            let accepted = ClientSecrets::judge(&startup, given(&startup, &[&value]));
            assert!(accepted.is_ok_and(|accepted| accepted.get(name).is_some()));
        }
    }

    #[test]
    fn needs_no_value_without_a_declared_name() {
        let startup = startup(&[file("example/clients/native.json")]);
        assert!(ClientSecrets::judge(&startup, BTreeMap::new()).is_ok());
    }

    #[test]
    fn reports_a_missing_value() {
        assert!(matches!(
            errors(&web(), &[]).as_slice(),
            [SecretError::Missing(name)] if name.as_str() == "WEB_APP_CLIENT_SECRET"
        ));
    }

    #[test]
    fn counts_characters_and_not_bytes() {
        for value in [VALUE[1..].to_owned(), "テ".repeat(31)] {
            assert!(matches!(
                errors(&web(), &[&value]).as_slice(),
                [SecretError::TooShort(_)]
            ));
        }
    }

    #[test]
    fn reports_one_value_under_two_names() {
        assert!(matches!(
            errors(&with_two_names(), &[VALUE, VALUE]).as_slice(),
            [SecretError::Repeated { first, second }]
                if first.as_str() == "FIRST_TEST_NAME" && second.as_str() == "SECOND_TEST_NAME"
        ));
    }

    #[test]
    fn keeps_values_out_of_errors_and_debug_output() {
        let short = "test-only-short";
        let found = format!("{:?}", errors(&with_two_names(), &[short, short]));
        assert!(found.contains("FIRST_TEST_NAME"));
        assert!(!found.contains(short));
        let debug = format!("{:?}", ClientSecret::new(VALUE.to_owned()));
        assert_eq!(debug, "ClientSecret(..)");
    }
}
