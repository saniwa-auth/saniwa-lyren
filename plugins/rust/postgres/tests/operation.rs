mod common;

use std::sync::Barrier;
use std::thread;
use std::time::Duration;

use postgres::{Client, NoTls};
use saniwa_lyren_plugin::rules::{AuthorizationCode, CodeState};
use saniwa_lyren_plugin::{Cause, Storage, StorageError};
use saniwa_lyren_plugin_postgres::PostgresStorage;

use common::Area;

const PROCESSES: usize = 8;

#[test]
fn concurrent_create_tables() {
    for _ in 0..20 {
        let area = Area::create();
        let mut pool: Vec<_> = (0..PROCESSES).map(|_| area.connect()).collect();
        let barrier = Barrier::new(PROCESSES);
        thread::scope(|scope| {
            let handles: Vec<_> = pool
                .iter_mut()
                .map(|storage| {
                    let barrier = &barrier;
                    scope.spawn(move || {
                        barrier.wait();
                        storage.create_tables()
                    })
                })
                .collect();
            for handle in handles {
                assert_eq!(handle.join().expect("the thread ends"), Ok(()));
            }
        });
    }
}

#[test]
fn a_lost_connection_is_reported_once_and_then_replaced() {
    let area = Area::create();
    area.connect()
        .create_tables()
        .expect("the tables are created");
    let mut config = area.config();
    config.application_name(&area.schema);
    let mut storage = PostgresStorage::connect(&config).expect("the connection opens");
    let code = AuthorizationCode::new("code".to_owned()).expect("not empty");
    assert_eq!(storage.find(&code), Ok(CodeState::Absent));

    let mut admin = area.server.connect(NoTls).expect("the database is reachable");
    terminate(&mut admin, &area.schema);

    assert_eq!(storage.find(&code), Err(StorageError::ConnectionLost));
    assert_eq!(storage.find(&code), Ok(CodeState::Absent));
}

fn run(admin: &mut Client, statement: &str) {
    admin.batch_execute(statement).expect("the statement runs");
}

fn terminate(admin: &mut Client, application: &str) {
    let terminated = admin
        .query(
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE application_name = $1",
            &[&application],
        )
        .expect("the backend is terminated");
    assert_eq!(terminated.len(), 1);
    let mut left = 1_i64;
    for _ in 0..500 {
        left = admin
            .query_one(
                "SELECT count(*) FROM pg_stat_activity WHERE application_name = $1",
                &[&application],
            )
            .expect("the activity is read")
            .get(0);
        if left == 0 {
            break;
        }
        thread::sleep(Duration::from_millis(10));
    }
    assert_eq!(left, 0);
}

#[test]
fn a_failed_reconnection_keeps_its_cause() {
    let area = Area::create();
    let name = &area.schema;
    let mut admin = area.server.connect(NoTls).expect("the database is reachable");
    run(&mut admin, &format!("CREATE DATABASE {name}"));
    let mut config = area.server.clone();
    config.dbname(name).application_name(name);
    let mut storage = PostgresStorage::connect(&config).expect("the connection opens");
    storage.create_tables().expect("the tables are created");
    run(&mut admin, &format!("ALTER DATABASE {name} ALLOW_CONNECTIONS false"));
    terminate(&mut admin, name);

    let code = AuthorizationCode::new("code".to_owned()).expect("not empty");
    assert_eq!(storage.find(&code), Err(StorageError::ConnectionLost));
    let refused = StorageError::Failed(Cause::new("SQLSTATE 55000"));
    assert_eq!(storage.find(&code), Err(refused));
    run(&mut admin, &format!("ALTER DATABASE {name} ALLOW_CONNECTIONS true"));
    assert_eq!(storage.find(&code), Ok(CodeState::Absent));
    drop(storage);
    run(&mut admin, &format!("DROP DATABASE {name} WITH (FORCE)"));
}
