use std::process::ExitCode;

use saniwa_lyren_plugin::Provider;
use saniwa_lyren_plugin_postgres::{PostgresStorage, verified};

fn run() -> Result<(), Box<dyn std::error::Error>> {
    let config: postgres::Config = std::env::var("SANIWA_LYREN_POSTGRES")?.parse()?;
    let storage = PostgresStorage::connect(&config).map_err(|error| format!("{error:?}"))?;
    let _provider = Provider::new(verified(storage)?);
    Ok(())
}

fn main() -> ExitCode {
    match run() {
        Ok(()) => {
            println!("connected");
            ExitCode::SUCCESS
        }
        Err(error) => {
            eprintln!("not connected: {error}");
            ExitCode::FAILURE
        }
    }
}
