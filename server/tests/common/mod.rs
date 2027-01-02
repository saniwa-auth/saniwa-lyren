#![allow(dead_code)]

use std::net::{IpAddr, Ipv4Addr};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use saniwa_server::domain::connection::{
    ConnectionSettings, DatabaseName, Endpoint, LoopbackAddress, Port, SchemaName, TimeLimits,
    UserName,
};
use saniwa_server::storage::Database;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio_postgres::{Client, Config, NoTls};

const PORT: &str = "SANIWA_SERVER_POSTGRES_PORT";

static CREATED: AtomicU64 = AtomicU64::new(0);

pub fn variable(name: &str) -> String {
    std::env::var(name)
        .unwrap_or_else(|_| panic!("set {name}, as scripts/check-server.sh does"))
}

pub fn postgres_port() -> u16 {
    variable(PORT).parse().expect("the port is a number")
}

pub fn loopback() -> Endpoint {
    let address = LoopbackAddress::new(IpAddr::V4(Ipv4Addr::LOCALHOST)).unwrap();
    Endpoint::Loopback(address)
}

pub fn settings(endpoint: Endpoint, port: u16, schema: &str) -> ConnectionSettings {
    ConnectionSettings {
        endpoint,
        port: Port::new(port).unwrap(),
        database: DatabaseName::new("postgres").unwrap(),
        user: UserName::new("postgres").unwrap(),
        password: None,
        schema: SchemaName::new(schema).unwrap(),
    }
}

pub async fn connect(port: u16, schema: &str) -> Client {
    let mut config = Config::new();
    config
        .host("127.0.0.1")
        .port(port)
        .user("postgres")
        .dbname("postgres")
        .options(format!("-c search_path={schema}"));
    let (client, connection) = config.connect(NoTls).await.expect("PostgreSQL is reachable");
    tokio::spawn(connection);
    client
}

// A schema of its own, so that the tests do not share any state.
pub struct Area {
    pub port: u16,
    pub schema: String,
}

impl Area {
    pub async fn empty() -> Self {
        let port = postgres_port();
        let nanoseconds = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let number = CREATED.fetch_add(1, Ordering::Relaxed);
        let schema = format!("saniwa_server_{}_{nanoseconds}_{number}", std::process::id());
        connect(port, &schema)
            .await
            .batch_execute(&format!("CREATE SCHEMA {schema}"))
            .await
            .expect("the schema is created");
        Self { port, schema }
    }

    pub async fn migrated() -> Self {
        let area = Self::empty().await;
        area.database().migrate().await.expect("the schema is migrated");
        area
    }

    pub async fn with_entries() -> Self {
        let area = Self::migrated().await;
        area.admin()
            .await
            .batch_execute(
                "CREATE TABLE entry (id integer NOT NULL, CONSTRAINT entry_key UNIQUE (id))",
            )
            .await
            .unwrap();
        area
    }

    pub fn database_at(&self, endpoint: Endpoint, port: u16) -> Database {
        Database::new(&settings(endpoint, port, &self.schema), TimeLimits::default()).unwrap()
    }

    pub fn database(&self) -> Database {
        self.database_at(loopback(), self.port)
    }

    pub async fn admin(&self) -> Client {
        connect(self.port, &self.schema).await
    }
}

impl Drop for Area {
    fn drop(&mut self) {
        let (port, schema) = (self.port, self.schema.clone());
        let removal = std::thread::spawn(move || {
            let runtime =
                tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
            runtime.block_on(async {
                let admin = connect(port, &schema).await;
                let _ = admin.batch_execute(&format!("DROP SCHEMA {schema} CASCADE")).await;
            });
        });
        let _ = removal.join();
    }
}

pub async fn numbers(admin: &Client, query: &str) -> Vec<i32> {
    admin.query(query, &[]).await.unwrap().iter().map(|row| row.get(0)).collect()
}

fn contains(bytes: &[u8], part: &[u8]) -> bool {
    bytes.windows(part.len()).any(|window| window == part)
}

async fn relay(mut client: TcpStream, mut server: TcpStream, armed: Arc<AtomicBool>) {
    let mut sent = [0; 8192];
    let mut answered = [0; 8192];
    loop {
        tokio::select! {
            read = client.read(&mut sent) => {
                let Ok(length @ 1..) = read else { return };
                if server.write_all(&sent[..length]).await.is_err() {
                    return;
                }
                if contains(&sent[..length], b"Q\0\0\0\x0bCOMMIT\0")
                    && armed.swap(false, Ordering::SeqCst)
                {
                    break;
                }
            }
            read = server.read(&mut answered) => {
                let Ok(length @ 1..) = read else { return };
                if client.write_all(&answered[..length]).await.is_err() {
                    return;
                }
            }
        }
    }
    // Closing before the server answers could lose the COMMIT that the test relies on.
    let mut answer = Vec::new();
    while !contains(&answer, b"C\0\0\0\x0bCOMMIT\0") {
        let Ok(length @ 1..) = server.read(&mut answered).await else { return };
        answer.extend_from_slice(&answered[..length]);
    }
}

pub async fn relay_losing_one_commit_answer(server_port: u16) -> u16 {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    let armed = Arc::new(AtomicBool::new(true));
    tokio::spawn(async move {
        loop {
            let Ok((client, _)) = listener.accept().await else { return };
            let server = TcpStream::connect(("127.0.0.1", server_port)).await.unwrap();
            tokio::spawn(relay(client, server, Arc::clone(&armed)));
        }
    });
    port
}
