use std::time::{SystemTime, UNIX_EPOCH};

use postgres::{Config, NoTls};
use saniwa_lyren_plugin::conformance::assert_conforms;
use saniwa_lyren_plugin_postgres::PostgresStorage;

// An empty schema of its own, so that every run starts from an empty storage area.
struct Area {
    server: Config,
    schema: String,
}

impl Area {
    fn create() -> Self {
        let server: Config = std::env::var("SANIWA_LYREN_POSTGRES")
            .expect("set SANIWA_LYREN_POSTGRES to a connection string of a test database")
            .parse()
            .expect("SANIWA_LYREN_POSTGRES is not a connection string");
        let nanoseconds = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("the clock is after 1970")
            .as_nanos();
        let schema = format!("saniwa_conformance_{}_{nanoseconds}", std::process::id());
        server
            .connect(NoTls)
            .expect("the test database is reachable")
            .batch_execute(&format!("CREATE SCHEMA {schema}"))
            .expect("the schema is created");
        Self { server, schema }
    }

    fn connect(&self) -> PostgresStorage {
        let mut config = self.server.clone();
        config.options(&format!("-c search_path={}", self.schema));
        PostgresStorage::connect(&config).expect("the test database accepts a connection")
    }
}

impl Drop for Area {
    fn drop(&mut self) {
        if let Ok(mut client) = self.server.connect(NoTls) {
            let _ = client.batch_execute(&format!("DROP SCHEMA {} CASCADE", self.schema));
        }
    }
}

#[test]
fn conformance() {
    let area = Area::create();
    area.connect()
        .create_tables()
        .expect("the tables are created");
    assert_conforms(|| area.connect());
}
