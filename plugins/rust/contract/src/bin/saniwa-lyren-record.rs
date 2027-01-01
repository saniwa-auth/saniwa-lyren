#![forbid(unsafe_code)]

use std::fs;
use std::path::Path;
use std::process::ExitCode;

use saniwa_lyren_plugin::record::{Observations, RECORD_FILE, compose, digest};

const USAGE: &str =
    "usage: saniwa-lyren-record digest CRATE | write CRATE PLUGIN DIGEST OBSERVATIONS";

fn run(arguments: &[String]) -> Result<(), String> {
    let current = |crate_dir: &str| digest(Path::new(crate_dir)).map_err(|error| error.to_string());
    match arguments {
        [command, crate_dir] if command == "digest" => {
            println!("{}", current(crate_dir)?);
            Ok(())
        }
        [command, crate_dir, plugin, before, directory] if command == "write" => {
            let after = current(crate_dir)?;
            if after.to_string() != *before {
                return Err("the inputs changed during the verification".to_owned());
            }
            let read = |name: &str| {
                fs::read_to_string(Path::new(directory).join(name))
                    .map_err(|error| format!("{name}: {error}"))
            };
            let record = compose(
                plugin,
                &after,
                &Observations {
                    tools: read("tools")?,
                    test_log: read("test.log")?,
                    kani_log: read("kani.log")?,
                    conformance: read("conformance")?,
                },
            )?;
            let partial = Path::new(crate_dir).join(format!(".{RECORD_FILE}"));
            fs::write(&partial, record)
                .and_then(|()| fs::rename(&partial, Path::new(crate_dir).join(RECORD_FILE)))
                .map_err(|error| error.to_string())
        }
        _ => Err(USAGE.to_owned()),
    }
}

fn main() -> ExitCode {
    let arguments: Vec<String> = std::env::args().skip(1).collect();
    match run(&arguments) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}
