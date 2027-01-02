use std::collections::BTreeMap;
use std::collections::btree_map::Entry;

use crate::declaration::{
    self, ClientDeclaration, ClientId, FieldProblem, IdpDeclaration, SecretRef,
};
use crate::digest::{ClientDigest, Digests, digest};
use crate::json::{self, Document};
use crate::rules::{self, Finding, Level};

pub struct Source {
    pub file: String,
    pub content: Result<Vec<u8>, &'static str>,
}

pub struct Problem {
    pub file: String,
    pub field: Option<String>,
    pub message: String,
}

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Verdict {
    Accepted,
    Warned,
    Refused,
}

impl Verdict {
    pub fn name(self) -> &'static str {
        match self {
            Self::Accepted => "accepted",
            Self::Warned => "warned",
            Self::Refused => "refused",
        }
    }
}

pub struct ClientReport {
    pub file: String,
    pub client_id: ClientId,
    pub verdict: Verdict,
    pub findings: Vec<Finding>,
}

pub struct Declarations {
    pub idp: IdpDeclaration,
    pub clients: Vec<ClientDeclaration>,
}

pub struct Report {
    pub problems: Vec<Problem>,
    pub clients: Vec<ClientReport>,
    // Both are absent if there is a problem, because the declarations are then incomplete.
    pub digests: Option<Digests>,
    pub declarations: Option<Declarations>,
}

impl Report {
    pub fn result(&self) -> &'static str {
        if self.problems.is_empty() {
            let worst = self.clients.iter().map(|client| client.verdict).max();
            worst.unwrap_or(Verdict::Accepted).name()
        } else {
            "incomplete"
        }
    }
}

pub fn check(idp: &Source, clients: &[Source]) -> Report {
    let mut problems = Vec::new();
    let (idp, idp_digest) = check_idp(idp, &mut problems).unzip();
    let mut client_digests = Vec::new();
    let mut valid_clients = Vec::new();
    let mut reports = Vec::new();
    let mut first_files: BTreeMap<ClientId, &str> = BTreeMap::new();
    let mut secret_owners: BTreeMap<SecretRef, SecretOwner> = BTreeMap::new();

    for source in clients {
        let Some(document) = load(source, &mut problems) else {
            continue;
        };
        let reading = declaration::read_client(&document.value);
        if let Some(client_id) = reading.client_id {
            match first_files.entry(client_id) {
                Entry::Occupied(first) => problems.push(Problem {
                    file: source.file.clone(),
                    field: Some("client_id".to_owned()),
                    message: format!("the same client_id is declared in {}", first.get()),
                }),
                Entry::Vacant(slot) => {
                    slot.insert(&source.file);
                }
            }
        }
        if let Ok(client) = &reading.declaration {
            check_secret_refs(source, client, &mut secret_owners, &mut problems);
        }
        match reading.declaration {
            Err(found) => extend(&mut problems, source, found),
            // Which of two equal member names was meant is unknown, so nothing is judged.
            Ok(_) if !document.duplicates.is_empty() => {}
            Ok(client) => match rules::judge(&client, idp.as_ref()) {
                Ok(findings) => {
                    client_digests.push(ClientDigest {
                        client_id: client.client_id().as_str().to_owned(),
                        digest: digest(&document.value),
                    });
                    reports.push(ClientReport {
                        file: source.file.clone(),
                        client_id: client.client_id().clone(),
                        verdict: verdict(&findings),
                        findings,
                    });
                    valid_clients.push(client);
                }
                Err(rules::Disagreement) => problems.push(Problem {
                    file: source.file.clone(),
                    field: None,
                    message: "internal error: the reasons differ from the judgement of the rules"
                        .to_owned(),
                }),
            },
        }
    }

    let digests = idp_digest
        .filter(|_| problems.is_empty())
        .map(|idp_digest| Digests::of(idp_digest, client_digests));
    let declarations = idp
        .filter(|_| problems.is_empty())
        .map(|idp| Declarations { idp, clients: valid_clients });
    Report { problems, clients: reports, digests, declarations }
}

struct SecretOwner<'a> {
    client_id: ClientId,
    file: &'a str,
}

// With a shared secret, one client could authenticate as the other.
fn check_secret_refs<'a>(
    source: &'a Source,
    client: &ClientDeclaration,
    owners: &mut BTreeMap<SecretRef, SecretOwner<'a>>,
    problems: &mut Vec<Problem>,
) {
    for (index, name) in client.client_secret_refs().iter().enumerate() {
        match owners.entry(name.clone()) {
            Entry::Occupied(owner) if owner.get().client_id != *client.client_id() => {
                problems.push(Problem {
                    file: source.file.clone(),
                    field: Some(format!("client_secret_refs[{index}]")),
                    message: format!(
                        "another client declares the same name in {}",
                        owner.get().file
                    ),
                });
            }
            Entry::Occupied(_) => {}
            Entry::Vacant(slot) => {
                slot.insert(SecretOwner {
                    client_id: client.client_id().clone(),
                    file: &source.file,
                });
            }
        }
    }
}

fn check_idp(source: &Source, problems: &mut Vec<Problem>) -> Option<(IdpDeclaration, String)> {
    let document = load(source, problems)?;
    match declaration::read_idp(&document.value) {
        Ok(idp) => {
            document.duplicates.is_empty().then(|| (idp, digest(&document.value)))
        }
        Err(found) => {
            extend(problems, source, found);
            None
        }
    }
}

fn load(source: &Source, problems: &mut Vec<Problem>) -> Option<Document> {
    let failure = |message: String| Problem { file: source.file.clone(), field: None, message };
    let bytes = match &source.content {
        Ok(bytes) => bytes,
        Err(message) => {
            problems.push(failure((*message).to_owned()));
            return None;
        }
    };
    match json::parse(bytes) {
        Ok(document) => {
            problems.extend(document.duplicates.iter().map(|field| Problem {
                file: source.file.clone(),
                field: Some(field.clone()),
                message: "duplicate member name".to_owned(),
            }));
            Some(document)
        }
        Err(error) => {
            let message =
                format!("not valid JSON (line {}, column {})", error.line, error.column);
            problems.push(failure(message));
            None
        }
    }
}

fn extend(problems: &mut Vec<Problem>, source: &Source, found: Vec<FieldProblem>) {
    problems.extend(found.into_iter().map(|problem| Problem {
        file: source.file.clone(),
        field: problem.field,
        message: problem.message.to_owned(),
    }));
}

fn verdict(findings: &[Finding]) -> Verdict {
    match findings.iter().map(|finding| finding.severity).max() {
        None => Verdict::Accepted,
        Some(Level::Warned) => Verdict::Warned,
        Some(Level::Refused) => Verdict::Refused,
    }
}

#[cfg(test)]
mod tests {
    use super::{Source, check};

    fn source(content: Result<&str, &'static str>) -> Source {
        Source {
            file: "file.json".to_owned(),
            content: content.map(|text| text.as_bytes().to_vec()),
        }
    }

    #[test]
    fn a_file_that_cannot_be_read_leaves_the_report_incomplete() {
        let report = check(&source(Err("cannot read the file")), &[]);
        assert_eq!(report.result(), "incomplete");
    }
}
