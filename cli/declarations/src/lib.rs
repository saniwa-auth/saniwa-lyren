#![forbid(unsafe_code)]

mod check;
mod declaration;
mod digest;
mod files;
mod json;
mod rules;
mod uri;

pub use check::{ClientReport, Declarations, Problem, Report, Source, Verdict, check};
pub use declaration::{ClientDeclaration, ClientId, IdpDeclaration, Issuer, SecretRef};
pub use digest::{ClientDigest, Digests, VERSION as DIGEST_VERSION};
pub use files::{client_sources, read_source};
pub use rules::{Basis, Finding, Level};
