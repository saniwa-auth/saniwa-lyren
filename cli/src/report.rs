use std::io::{self, Write};

use saniwa_declarations::{
    Basis, ClientReport, DIGEST_VERSION, Digests, Finding, Problem, Report, Verdict,
};
use serde_json::{Value, json};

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

pub fn write_text(report: &Report, out: &mut impl Write, err: &mut impl Write) -> io::Result<()> {
    for problem in &report.problems {
        let file = printable_file(&problem.file);
        let message = printable(&problem.message);
        match &problem.field {
            Some(field) => writeln!(err, "error: {file}: {}: {message}", printable(field))?,
            None => writeln!(err, "error: {file}: {message}")?,
        }
    }
    for client in &report.clients {
        writeln!(
            out,
            "{} ({}): {}",
            printable_file(&client.file),
            printable(client.client_id.as_str()),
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
    )?;
    match &report.digests {
        Some(digests) => writeln!(out, "digest: {}", digests.overall),
        None => Ok(()),
    }
}

pub fn write_json(report: &Report, out: &mut impl Write) -> io::Result<()> {
    let value = json!({
        "format_version": 1,
        "result": report.result(),
        "problems": report.problems.iter().map(problem_value).collect::<Vec<_>>(),
        "clients": report.clients.iter().map(client_value).collect::<Vec<_>>(),
        "digests": report.digests.as_ref().map(digests_value),
    });
    // The Actions runner obeys ##[command] anywhere in a line. In JSON, # occurs only in strings.
    writeln!(out, "{}", format!("{value:#}").replace("##[", "#\\u0023["))
}

fn printable(text: &str) -> String {
    let mut escaped = String::new();
    for character in text.chars() {
        if character.is_control() || reorders_or_breaks_lines(character) {
            escaped.extend(character.escape_default());
        } else {
            escaped.push(character);
        }
    }
    escaped.replace("##[", "#\\u{23}[")
}

// The Actions runner obeys ::command:: at the start of a line, where the text output has the file.
fn printable_file(file: &str) -> String {
    printable(file).replace("::", ":\\u{3a}")
}

fn reorders_or_breaks_lines(character: char) -> bool {
    matches!(
        character,
        '\u{61c}'
            | '\u{200e}'
            | '\u{200f}'
            | '\u{2028}'..='\u{202e}'
            | '\u{2066}'..='\u{2069}'
    )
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
    })
}

fn digests_value(digests: &Digests) -> Value {
    let client = |client: &saniwa_declarations::ClientDigest| {
        json!({"client_id": client.client_id, "digest": client.digest})
    };
    json!({
        "version": DIGEST_VERSION,
        "overall": digests.overall,
        "idp": digests.idp,
        "clients": digests.clients.iter().map(client).collect::<Vec<_>>(),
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

#[cfg(test)]
mod tests {
    use saniwa_declarations::{Problem, Report};

    use super::{exit_code, printable, printable_file};

    #[test]
    fn a_problem_fails_the_check() {
        let problem = Problem {
            file: "file.json".to_owned(),
            field: None,
            message: "cannot read the file".to_owned(),
        };
        let report = Report { problems: vec![problem], clients: Vec::new(), digests: None, declarations: None };
        assert_eq!(exit_code(&report, false), 2);
    }

    #[test]
    fn escapes_what_can_forge_a_line_or_a_command() {
        assert_eq!(printable("a\r\n\u{1b}[2Kb\u{202e}"), "a\\r\\n\\u{1b}[2Kb\\u{202e}");
        assert_eq!(printable("###[error]x"), "##\\u{23}[error]x");
        assert_eq!(printable_file("::error::x:::y"), ":\\u{3a}error:\\u{3a}x:\\u{3a}:y");
    }

    #[test]
    fn keeps_ordinary_names() {
        for name in ["clients/web.json", "C:\\clients\\web app.json", "クライアント/が.json"] {
            assert_eq!(printable_file(name), name);
        }
    }
}
