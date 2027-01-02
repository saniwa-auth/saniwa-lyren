use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use postgres::{Config, NoTls};
use saniwa_lyren_plugin_postgres::PostgresStorage;

static CREATED: AtomicU64 = AtomicU64::new(0);

// An empty schema of its own, so that every run starts from an empty storage area.
pub struct Area {
    pub server: Config,
    pub schema: String,
}

impl Area {
    pub fn create() -> Self {
        let server: Config = std::env::var("SANIWA_LYREN_POSTGRES")
            .expect("set SANIWA_LYREN_POSTGRES to a connection string of a test database")
            .parse()
            .expect("SANIWA_LYREN_POSTGRES is not a connection string");
        let nanoseconds = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("the clock is after 1970")
            .as_nanos();
        let number = CREATED.fetch_add(1, Ordering::Relaxed);
        let schema = format!(
            "saniwa_conformance_{}_{nanoseconds}_{number}",
            std::process::id()
        );
        server
            .connect(NoTls)
            .expect("the test database is reachable")
            .batch_execute(&format!("CREATE SCHEMA {schema}"))
            .expect("the schema is created");
        Self { server, schema }
    }

    pub fn config(&self) -> Config {
        let mut config = self.server.clone();
        config.options(&format!("-c search_path={}", self.schema));
        config
    }

    pub fn connect(&self) -> PostgresStorage {
        PostgresStorage::connect(&self.config()).expect("the test database accepts a connection")
    }
}

impl Drop for Area {
    fn drop(&mut self) {
        if let Ok(mut client) = self.server.connect(NoTls) {
            let _ = client.batch_execute(&format!("DROP SCHEMA {} CASCADE", self.schema));
        }
    }
}
