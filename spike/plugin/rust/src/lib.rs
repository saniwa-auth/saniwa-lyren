#![forbid(unsafe_code)]

pub mod admission;
pub mod contract;
pub mod domain;
pub mod driver;
pub mod plugins;

#[cfg(kani)]
mod verification;
