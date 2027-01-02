use std::collections::BTreeMap;
use std::collections::btree_map::Entry;

use crate::declaration::{self, ClientId, FieldProblem, IdpDeclaration};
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
    pub not_judged: Vec<&'static str>,
}

pub struct Report {
    pub problems: Vec<Problem>,
    pub clients: Vec<ClientReport>,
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
    let idp = check_idp(idp, &mut problems);
    let mut reports = Vec::new();
    let mut first_files: BTreeMap<ClientId, &str> = BTreeMap::new();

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
        match reading.declaration {
            Err(found) => extend(&mut problems, source, found),
            // Which of two equal member names was meant is unknown, so nothing is judged.
            Ok(_) if !document.duplicates.is_empty() => {}
            Ok(client) => match rules::judge(&client, idp.as_ref()) {
                Ok(findings) => reports.push(ClientReport {
                    file: source.file.clone(),
                    client_id: client.client_id().clone(),
                    verdict: verdict(&findings),
                    findings,
                    not_judged: if client.has_post_logout_redirect_uris() {
                        vec!["post_logout_redirect_uris"]
                    } else {
                        Vec::new()
                    },
                }),
                Err(rules::Disagreement) => problems.push(Problem {
                    file: source.file.clone(),
                    field: None,
                    message: "internal error: the reasons differ from the judgement of the rules"
                        .to_owned(),
                }),
            },
        }
    }

    Report { problems, clients: reports }
}

pub fn exit_code(report: &Report, deny_warnings: bool) -> u8 {
    if !report.problems.is_empty() {
        return 2;
    }
    let fails = |client: &ClientReport| match client.verdict {
        Verdict::Refused => true,
        Verdict::Warned => deny_warnings,
        Verdict::Accepted => false,
    };
    u8::from(report.clients.iter().any(fails))
}

fn check_idp(source: &Source, problems: &mut Vec<Problem>) -> Option<IdpDeclaration> {
    let document = load(source, problems)?;
    match declaration::read_idp(&document.value) {
        Ok(idp) => document.duplicates.is_empty().then_some(idp),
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
    use super::{Source, check, exit_code};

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
        assert_eq!(exit_code(&report, false), 2);
    }
}
