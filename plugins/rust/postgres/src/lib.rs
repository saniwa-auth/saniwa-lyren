//! Only a verified storage reaches the host flow:
//!
//! ```no_run
//! use saniwa_lyren_plugin::Provider;
//! use saniwa_lyren_plugin_postgres::{PostgresStorage, verified};
//!
//! let config: postgres::Config = "host=127.0.0.1 user=app".parse()?;
//! let storage = PostgresStorage::connect(&config).expect("the database is reachable");
//! let provider = Provider::new(verified(storage)?);
//! # Ok::<(), Box<dyn std::error::Error>>(())
//! ```
//!
//! The same code without `verified` does not compile:
//!
//! ```compile_fail,E0308
//! use saniwa_lyren_plugin::Provider;
//! use saniwa_lyren_plugin_postgres::PostgresStorage;
//!
//! let config: postgres::Config = "host=127.0.0.1 user=app".parse()?;
//! let storage = PostgresStorage::connect(&config).expect("the database is reachable");
//! let provider = Provider::new(storage);
//! # Ok::<(), Box<dyn std::error::Error>>(())
//! ```

#![forbid(unsafe_code)]

mod codec;
mod storage;

pub use codec::{GrantColumns, PostgresCodec};
pub use storage::PostgresStorage;

saniwa_lyren_plugin::attested!(PostgresStorage);
