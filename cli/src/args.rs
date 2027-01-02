use std::ffi::OsString;
use std::path::PathBuf;

pub const USAGE: &str =
    "usage: saniwa check-clients --idp FILE [--format text|json] [--deny-warnings] PATH...";

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Format {
    Text,
    Json,
}

pub struct Options {
    pub idp: PathBuf,
    pub format: Format,
    pub deny_warnings: bool,
    pub paths: Vec<PathBuf>,
}

pub enum Command {
    Help,
    CheckClients(Options),
}

pub fn parse(arguments: impl IntoIterator<Item = OsString>) -> Result<Command, &'static str> {
    let arguments: Vec<OsString> = arguments.into_iter().collect();
    if arguments.iter().any(|argument| matches!(argument.to_str(), Some("--help" | "-h"))) {
        return Ok(Command::Help);
    }

    let mut rest = arguments.into_iter();
    let Some(command) = rest.next() else {
        return Err("the command is missing");
    };
    if command.to_str() != Some("check-clients") {
        return Err("unknown command");
    }

    let mut idp = None;
    let mut format = None;
    let mut deny_warnings = false;
    let mut paths = Vec::new();
    while let Some(argument) = rest.next() {
        match argument.to_str() {
            Some("--idp") => {
                let Some(file) = rest.next() else {
                    return Err("--idp needs a file");
                };
                if idp.replace(PathBuf::from(file)).is_some() {
                    return Err("--idp is given more than once");
                }
            }
            Some("--format") => {
                let chosen = match rest.next().as_ref().and_then(|value| value.to_str()) {
                    Some("text") => Format::Text,
                    Some("json") => Format::Json,
                    _ => return Err("--format needs text or json"),
                };
                if format.replace(chosen).is_some() {
                    return Err("--format is given more than once");
                }
            }
            Some("--deny-warnings") => deny_warnings = true,
            _ if argument.as_encoded_bytes().starts_with(b"-") => return Err("unknown option"),
            _ => paths.push(PathBuf::from(argument)),
        }
    }

    let Some(idp) = idp else {
        return Err("--idp is missing");
    };
    if paths.is_empty() {
        return Err("no PATH is given");
    }
    Ok(Command::CheckClients(Options {
        idp,
        format: format.unwrap_or(Format::Text),
        deny_warnings,
        paths,
    }))
}

#[cfg(test)]
mod tests {
    use std::ffi::OsString;

    use super::{Command, Format, parse};

    fn arguments(line: &str) -> Vec<OsString> {
        line.split_whitespace().map(OsString::from).collect()
    }

    #[test]
    fn reads_the_options_and_the_paths() {
        let command = parse(arguments("check-clients --idp i.json --format json a b"));
        let Ok(Command::CheckClients(options)) = command else {
            panic!("the command line is valid");
        };
        assert!(options.format == Format::Json);
        assert!(!options.deny_warnings);
        assert_eq!(options.paths.len(), 2);
    }

    #[test]
    fn rejects_wrong_usage() {
        for line in [
            "",
            "check",
            "check-clients",
            "check-clients a.json",
            "check-clients --idp i.json",
            "check-clients --idp",
            "check-clients --idp i.json --idp i.json a.json",
            "check-clients --idp i.json --format yaml a.json",
            "check-clients --idp i.json --quiet a.json",
        ] {
            assert!(parse(arguments(line)).is_err(), "{line}");
        }
    }

    #[test]
    fn prints_help_for_either_flag() {
        for line in ["--help", "-h", "check-clients --help"] {
            assert!(matches!(parse(arguments(line)), Ok(Command::Help)), "{line}");
        }
    }
}
