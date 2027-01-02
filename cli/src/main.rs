#![forbid(unsafe_code)]

mod args;
mod report;

use std::io::{self, Write};
use std::process::ExitCode;

use saniwa_declarations::{check, client_sources, read_source};

use crate::args::{Command, Format, Options, USAGE};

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
    let report = check(&idp, &clients);

    let mut out = io::stdout().lock();
    let mut err = io::stderr().lock();
    let written = match options.format {
        Format::Text => report::write_text(&report, &mut out, &mut err),
        Format::Json => report::write_json(&report, &mut out),
    };
    match written.and_then(|()| out.flush()) {
        Ok(()) => report::exit_code(&report, options.deny_warnings),
        Err(_) => {
            let _ = writeln!(err, "error: cannot write the output");
            FAILURE
        }
    }
}
