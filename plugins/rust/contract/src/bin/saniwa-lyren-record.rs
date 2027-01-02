#![forbid(unsafe_code)]

use std::fs;
use std::path::Path;
use std::process::ExitCode;

use saniwa_lyren_plugin::record::{
    Digest, Observations, PARTIAL_RECORD_FILE, RECORD_FILE, compose, digest,
};
use saniwa_lyren_plugin::scope::InScope;

const USAGE: &str =
    "usage: saniwa-lyren-record digest CRATE | write CRATE DIGEST OBSERVATIONS";

fn current(crate_dir: &str) -> Result<(InScope, Digest), String> {
    InScope::establish(Path::new(crate_dir))
        .and_then(|scope| {
            let digest = digest(&scope)?;
            Ok((scope, digest))
        })
        .map_err(|error| format!("the plugin cannot be verified: {error}"))
}

fn run(arguments: &[String]) -> Result<(), String> {
    match arguments {
        [command, crate_dir] if command == "digest" => {
            println!("{}", current(crate_dir)?.1);
            Ok(())
        }
        [command, crate_dir, before, directory] if command == "write" => {
            let (scope, after) = current(crate_dir)?;
            if after.to_string() != *before {
                return Err("the inputs changed during the verification".to_owned());
            }
            let read = |name: &str| {
                fs::read_to_string(Path::new(directory).join(name))
                    .map_err(|error| format!("{name}: {error}"))
            };
            let record = compose(
                &scope,
                &after,
                &Observations {
                    tools: read("tools")?,
                    test_log: read("test.log")?,
                    contract_kani_log: read("kani-contract.log")?,
                    plugin_kani_log: read("kani-plugin.log")?,
                    conformance: read("conformance")?,
                },
            )?;
            let partial = Path::new(crate_dir).join(PARTIAL_RECORD_FILE);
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
