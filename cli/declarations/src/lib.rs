#![forbid(unsafe_code)]

mod check;
mod declaration;
mod digest;
mod files;
mod json;
mod rules;
mod uri;

pub use check::{ClientReport, Problem, Report, Source, Verdict, check};
pub use declaration::ClientId;
pub use digest::{ClientDigest, Digests, VERSION as DIGEST_VERSION};
pub use files::{client_sources, read_source};
pub use rules::{Basis, Finding, Level};
