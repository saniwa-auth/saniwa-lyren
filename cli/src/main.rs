#![forbid(unsafe_code)]

mod args;
mod check;
mod declaration;
mod json;
mod report;
mod rules;
mod uri;

use std::collections::BTreeSet;
use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::process::ExitCode;

use crate::args::{Command, Format, Options, USAGE};
use crate::check::Source;

const FAILURE: u8 = 2;

fn main() -> ExitCode {
    ExitCode::from(match args::parse(std::env::args_os().skip(1)) {
        Ok(Command::Help) => help(),
        Ok(Command::CheckClients(options)) => check_clients(&options),
        Err(message) => {
            // The exit code already reports the failure when stderr is closed.
            let _ = writeln!(io::stderr().lock(), "error: {message}\n{USAGE}");
            FAILURE
        }
    })
}

fn help() -> u8 {
    let mut out = io::stdout().lock();
    match writeln!(out, "{USAGE}").and_then(|()| out.flush()) {
        Ok(()) => 0,
        Err(_) => FAILURE,
    }
}

fn check_clients(options: &Options) -> u8 {
    let idp = read_source(&options.idp);
    let clients = client_sources(&options.paths);
    let report = check::check(&idp, &clients);

    let mut out = io::stdout().lock();
    let mut err = io::stderr().lock();
    let written = match options.format {
        Format::Text => report::write_text(&report, &mut out, &mut err),
        Format::Json => report::write_json(&report, &mut out),
    };
    match written.and_then(|()| out.flush()) {
        Ok(()) => check::exit_code(&report, options.deny_warnings),
        Err(_) => {
            let _ = writeln!(err, "error: cannot write the output");
            FAILURE
        }
    }
}

fn client_sources(paths: &[PathBuf]) -> Vec<Source> {
    let mut seen = BTreeSet::new();
    let mut sources = Vec::new();
    for found in paths.iter().flat_map(|path| client_files(path)) {
        match found {
            Ok(file) => {
                // Two paths to one file must not look like two clients with one client_id.
                let repeated = fs::canonicalize(&file).is_ok_and(|real| !seen.insert(real));
                if !repeated {
                    sources.push(read_source(&file));
                }
            }
            Err(source) => sources.push(source),
        }
    }
    sources
}

fn client_files(path: &Path) -> Vec<Result<PathBuf, Source>> {
    let metadata = match fs::metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            return vec![Err(unreadable(path, "the path does not exist"))];
        }
        Err(_) => return vec![Err(unreadable(path, "cannot read the path"))],
    };
    if !metadata.is_dir() {
        return vec![Ok(path.to_owned())];
    }
    match json_files(path) {
        Ok(files) if files.is_empty() => {
            vec![Err(unreadable(path, "the directory has no .json file"))]
        }
        Ok(files) => files.into_iter().map(Ok).collect(),
        Err(_) => vec![Err(unreadable(path, "cannot read the directory"))],
    }
}

fn json_files(directory: &Path) -> io::Result<Vec<PathBuf>> {
    let mut files = Vec::new();
    for entry in fs::read_dir(directory)? {
        let path = entry?.path();
        if path.extension().is_some_and(|extension| extension == "json") && !path.is_dir() {
            files.push(path);
        }
    }
    files.sort();
    Ok(files)
}

fn read_source(path: &Path) -> Source {
    Source {
        file: path.display().to_string(),
        content: fs::read(path).map_err(|_| "cannot read the file"),
    }
}

fn unreadable(path: &Path, message: &'static str) -> Source {
    Source { file: path.display().to_string(), content: Err(message) }
}
