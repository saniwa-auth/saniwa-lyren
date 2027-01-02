use std::io::{self, Write};

use serde_json::{Value, json};

use crate::check::{ClientReport, Problem, Report, Verdict};
use crate::rules::{Basis, Finding};

pub fn write_text(report: &Report, out: &mut impl Write, err: &mut impl Write) -> io::Result<()> {
    for problem in &report.problems {
        match &problem.field {
            Some(field) => {
                writeln!(err, "error: {}: {field}: {}", problem.file, problem.message)?;
            }
            None => writeln!(err, "error: {}: {}", problem.file, problem.message)?,
        }
    }
    for client in &report.clients {
        writeln!(
            out,
            "{} ({}): {}",
            client.file,
            client.client_id.as_str(),
            client.verdict.name()
        )?;
        for finding in &client.findings {
            writeln!(
                out,
                "  {}: {}: {} [{}]",
                finding.severity.name(),
                finding.field,
                finding.message,
                finding.rule
            )?;
            writeln!(out, "    basis: {}", basis_text(&finding.basis))?;
        }
        for member in &client.not_judged {
            writeln!(out, "  not judged: {member}")?;
        }
    }
    let count = |verdict: Verdict| {
        report.clients.iter().filter(|client| client.verdict == verdict).count()
    };
    let total = report.clients.len();
    writeln!(
        out,
        "{total} {}: {} accepted, {} warned, {} refused",
        if total == 1 { "client" } else { "clients" },
        count(Verdict::Accepted),
        count(Verdict::Warned),
        count(Verdict::Refused)
    )
}

pub fn write_json(report: &Report, out: &mut impl Write) -> io::Result<()> {
    let value = json!({
        "format_version": 1,
        "result": report.result(),
        "problems": report.problems.iter().map(problem_value).collect::<Vec<_>>(),
        "clients": report.clients.iter().map(client_value).collect::<Vec<_>>(),
    });
    writeln!(out, "{value:#}")
}

fn problem_value(problem: &Problem) -> Value {
    json!({"file": problem.file, "field": problem.field, "message": problem.message})
}

fn client_value(client: &ClientReport) -> Value {
    json!({
        "file": client.file,
        "client_id": client.client_id.as_str(),
        "result": client.verdict.name(),
        "findings": client.findings.iter().map(finding_value).collect::<Vec<_>>(),
        "not_judged": client.not_judged,
    })
}

fn finding_value(finding: &Finding) -> Value {
    json!({
        "rule": finding.rule,
        "severity": finding.severity.name(),
        "field": finding.field,
        "message": finding.message,
        "basis": basis_value(&finding.basis),
    })
}

fn basis_value(basis: &Basis) -> Value {
    match basis {
        Basis::Standard { document, section, strength, requirement, url } => json!({
            "kind": "standard",
            "document": document,
            "section": section,
            "strength": strength,
            "requirement": requirement,
            "url": url,
        }),
        Basis::ProjectDecision { reason } => {
            json!({"kind": "project_decision", "reason": reason})
        }
        Basis::Unsupported => json!({"kind": "unsupported"}),
        Basis::Configuration => json!({"kind": "configuration"}),
    }
}

fn basis_text(basis: &Basis) -> String {
    match basis {
        Basis::Standard { document, section, strength, requirement, url: _ } => {
            let text = format!("{document} section {section}, {strength}");
            match requirement {
                Some(requirement) => format!("{text}, {requirement}"),
                None => text,
            }
        }
        Basis::ProjectDecision { reason } => format!("project decision: {reason}"),
        Basis::Unsupported => {
            "unsupported by this project, not a violation of a standard".to_owned()
        }
        Basis::Configuration => "configuration in the IdP file".to_owned(),
    }
}
