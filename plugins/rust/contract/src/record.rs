use std::collections::BTreeSet;
use std::fmt::Write as _;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use sha2::{Digest as _, Sha256};

use crate::verified::VerificationError;

pub const RECORD_FILE: &str = "verification.record";
const HEADER: &str = "saniwa-lyren-plugin-record 1";
const CONTRACT_DIR: &str = env!("CARGO_MANIFEST_DIR");

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Class {
    Compiled,
    Tested,
    CheckedWithinBounds,
}

impl Class {
    fn label(self) -> &'static str {
        match self {
            Self::Compiled => "compiled",
            Self::Tested => "tested",
            Self::CheckedWithinBounds => "checked-within-bounds",
        }
    }
}

enum Source {
    Script(&'static str),
    Kani {
        harness: &'static str,
        bounds: &'static str,
    },
    Conformance,
}

struct Required {
    name: &'static str,
    class: Class,
    source: Source,
}

const fn kani(name: &'static str, harness: &'static str, bounds: &'static str) -> Required {
    Required {
        name,
        class: Class::CheckedWithinBounds,
        source: Source::Kani { harness, bounds },
    }
}

const fn conformance(name: &'static str) -> Required {
    Required {
        name,
        class: Class::Tested,
        source: Source::Conformance,
    }
}

const REQUIRED: &[Required] = &[
    Required {
        name: "build",
        class: Class::Compiled,
        source: Source::Script("cargo build and clippy, without the development feature"),
    },
    Required {
        name: "test",
        class: Class::Tested,
        source: Source::Script("unit, integration and doc tests, none failed, ignored or filtered"),
    },
    kani(
        "kani.codec_round_trip",
        "codec_round_trip",
        "client identifiers of 1 to 4 bytes of UTF-8, every expiry time, version, code challenge value and client kind",
    ),
    kani(
        "kani.host_success_needs_exchange",
        "host_success_needs_exchange",
        "the host loop with its production limits, every sequence of judgements and storage results, 2 record values",
    ),
    kani(
        "kani.host_replay_needs_revocation",
        "host_replay_needs_revocation",
        "the host loop with its production limits, every sequence of judgements and storage results, 2 record values",
    ),
    kani(
        "kani.host_transitions",
        "host_transitions",
        "one step from every state with every budget; every reply and event of a verdict with fixed identifiers",
    ),
    conformance("conformance.operations"),
    conformance("conformance.sequential"),
    conformance("conformance.concurrent_exchange"),
    conformance("conformance.replay_during_exchange"),
    conformance("conformance.expiry_and_reread"),
];

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Digest(String);

impl Digest {
    #[must_use]
    pub fn new(value: impl Into<String>) -> Self {
        Self(value.into())
    }
}

impl std::fmt::Display for Digest {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(&self.0)
    }
}

struct Inputs {
    files: Vec<(String, PathBuf)>,
    directories: Vec<PathBuf>,
}

impl Inputs {
    fn of(crate_dir: &Path) -> io::Result<Self> {
        let contract = fs::canonicalize(CONTRACT_DIR)?;
        let rules = fs::canonicalize(contract.join("../../../generated/rust"))?;
        let crate_dir = fs::canonicalize(crate_dir)?;
        let mut inputs = Self {
            files: Vec::new(),
            directories: Vec::new(),
        };
        inputs.walk("plugin", &crate_dir, true)?;
        inputs.walk("contract", &contract, true)?;
        inputs.walk("rules", &rules, true)?;
        for name in ["Cargo.lock", "rust-toolchain.toml"] {
            let found = crate_dir
                .ancestors()
                .map(|directory| directory.join(name))
                .find(|path| path.is_file())
                .ok_or_else(|| {
                    io::Error::new(
                        io::ErrorKind::NotFound,
                        format!("no {name} above the crate"),
                    )
                })?;
            inputs.files.push((name.to_owned(), found));
        }
        inputs.files.sort();
        Ok(inputs)
    }

    fn walk(&mut self, label: &str, directory: &Path, root: bool) -> io::Result<()> {
        for entry in fs::read_dir(directory)? {
            let entry = entry?;
            let name = entry.file_name();
            let name = name.to_str().ok_or_else(|| {
                io::Error::new(io::ErrorKind::InvalidData, "a file name is not UTF-8")
            })?;
            if name.starts_with('.') || (root && (name == "target" || name == RECORD_FILE)) {
                continue;
            }
            let path = entry.path();
            let label = format!("{label}/{name}");
            if fs::metadata(&path)?.is_dir() {
                self.directories.push(path.clone());
                self.walk(&label, &path, false)?;
            } else {
                self.files.push((label, path));
            }
        }
        Ok(())
    }

    fn digest(&self) -> io::Result<Digest> {
        let mut hasher = Sha256::new();
        for (label, path) in &self.files {
            let content = fs::read(path)?;
            for part in [label.as_bytes(), &content] {
                hasher.update((part.len() as u64).to_le_bytes());
                hasher.update(part);
            }
        }
        let mut text = String::from("sha256:");
        for byte in hasher.finalize() {
            let _ = write!(text, "{byte:02x}");
        }
        Ok(Digest(text))
    }
}

pub fn digest(crate_dir: &Path) -> io::Result<Digest> {
    Inputs::of(crate_dir)?.digest()
}

/// A build without a record still succeeds; only `verified` then fails.
pub fn build_script() {
    let (Some(crate_dir), Some(out_dir)) = (
        std::env::var_os("CARGO_MANIFEST_DIR").map(PathBuf::from),
        std::env::var_os("OUT_DIR").map(PathBuf::from),
    ) else {
        panic!("record::build_script only runs in a build script");
    };
    let record = crate_dir.join(RECORD_FILE);
    println!("cargo::rerun-if-changed={}", record.display());
    let digest = Inputs::of(&crate_dir).and_then(|inputs| {
        let directories: BTreeSet<_> = inputs.directories.iter().collect();
        for path in inputs.files.iter().map(|(_, path)| path).chain(directories) {
            println!("cargo::rerun-if-changed={}", path.display());
        }
        inputs.digest()
    });
    let digest = digest.unwrap_or_else(|error| {
        println!("cargo::warning=the inputs of the verification cannot be read: {error}");
        Digest::new("unavailable")
    });
    let content = match fs::read(&record) {
        Ok(bytes) => Some(String::from_utf8_lossy(&bytes).into_owned()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => None,
        Err(_) => Some(String::new()),
    };
    let embedded = format!("({content:?}, {:?})", digest.0);
    if let Err(error) = fs::write(out_dir.join("saniwa_lyren_record.rs"), embedded) {
        panic!("cannot write the embedded record: {error}");
    }
}

pub(crate) fn check(
    record: Option<&str>,
    plugin: &str,
    digest: &Digest,
) -> Result<(), VerificationError> {
    let mut lines = record.ok_or(VerificationError::NoRecord)?.lines();
    if lines.next() != Some(HEADER) {
        return Err(VerificationError::UnreadableRecord);
    }
    let named = lines
        .next()
        .and_then(|line| line.strip_prefix("plugin "))
        .ok_or(VerificationError::UnreadableRecord)?;
    if named != plugin {
        return Err(VerificationError::OtherPlugin);
    }
    let recorded = lines
        .next()
        .and_then(|line| line.strip_prefix("digest "))
        .ok_or(VerificationError::UnreadableRecord)?;
    if recorded != digest.0 {
        return Err(VerificationError::StaleRecord);
    }
    let passed: BTreeSet<&str> = lines
        .filter_map(|line| line.split_once(" | ").map(|(head, _)| head))
        .collect();
    for required in REQUIRED {
        let head = format!("item {} passed {}", required.name, required.class.label());
        if !passed.contains(head.as_str()) {
            return Err(VerificationError::MissingItem(required.name));
        }
    }
    Ok(())
}

pub struct Observations {
    pub tools: String,
    pub test_log: String,
    pub kani_log: String,
    pub conformance: String,
}

fn check_tests(log: &str) -> Result<(), String> {
    let mut summaries = 0;
    for line in log.lines().filter(|line| line.contains("test result:")) {
        summaries += 1;
        for expected in [
            "test result: ok.",
            " 0 failed;",
            " 0 ignored;",
            " 0 filtered out",
        ] {
            if !line.contains(expected) {
                return Err(format!("a test failed or did not run: {line}"));
            }
        }
    }
    if summaries == 0 {
        return Err("no test ran".to_owned());
    }
    Ok(())
}

fn passed_harnesses(log: &str) -> Result<BTreeSet<&str>, String> {
    let mut passed = BTreeSet::new();
    let mut current = None;
    for line in log.lines() {
        if let Some(rest) = line.strip_prefix("Checking harness ") {
            current = Some(rest.trim_end_matches('.'));
        } else if line.contains("VERIFICATION:- ") {
            if !line.contains("VERIFICATION:- SUCCESSFUL") {
                return Err(format!(
                    "Kani failed: {}",
                    current.unwrap_or("unknown harness")
                ));
            }
            if let Some(harness) = current.take() {
                passed.insert(harness);
            }
        } else if line.contains("cover properties satisfied") {
            let mut counts = line
                .split_whitespace()
                .filter_map(|word| word.parse::<u32>().ok());
            if counts.next() != counts.next() {
                return Err(format!(
                    "Kani could not reach a case of {}",
                    current.unwrap_or("a harness")
                ));
            }
        }
    }
    Ok(passed)
}

pub fn compose(plugin: &str, digest: &Digest, seen: &Observations) -> Result<String, String> {
    check_tests(&seen.test_log)?;
    let harnesses = passed_harnesses(&seen.kani_log)?;
    let mut record = format!("{HEADER}\nplugin {plugin}\ndigest {digest}\n");
    for tool in seen.tools.lines() {
        let _ = writeln!(record, "tool {tool}");
    }
    for line in seen.conformance.lines() {
        if let Some(engine) = line.strip_prefix("engine | ") {
            let _ = writeln!(record, "tool {engine}");
        }
    }
    for required in REQUIRED {
        let detail = match required.source {
            Source::Script(detail) => detail,
            Source::Kani { harness, bounds } => {
                let suffix = format!("::{harness}");
                if !harnesses
                    .iter()
                    .any(|path| *path == harness || path.ends_with(&suffix))
                {
                    return Err(format!("the Kani harness {harness} did not run"));
                }
                bounds
            }
            Source::Conformance => {
                let head = format!("{} passed | ", required.name);
                seen.conformance
                    .lines()
                    .find_map(|line| line.strip_prefix(&head))
                    .ok_or_else(|| format!("{} did not run", required.name))?
            }
        };
        let _ = writeln!(
            record,
            "item {} passed {} | {detail}",
            required.name,
            required.class.label()
        );
    }
    Ok(record)
}

#[cfg(test)]
mod tests {
    use super::*;

    const PASSED_TESTS: &str =
        "test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out";

    fn observations() -> Observations {
        let mut kani_log = String::new();
        let mut conformance = String::from("engine | Memory 1\n");
        for required in REQUIRED {
            match required.source {
                Source::Script(_) => {}
                Source::Kani { harness, .. } => {
                    let _ = write!(
                        kani_log,
                        "Checking harness m::{harness}...\nVERIFICATION:- SUCCESSFUL\n"
                    );
                }
                Source::Conformance => {
                    let _ = writeln!(conformance, "{} passed | 1 trial", required.name);
                }
            }
        }
        Observations {
            tools: "rustc 1".to_owned(),
            test_log: PASSED_TESTS.to_owned(),
            kani_log,
            conformance,
        }
    }

    fn composed() -> String {
        match compose("p", &Digest::new("d"), &observations()) {
            Ok(record) => record,
            Err(error) => panic!("{error}"),
        }
    }

    #[test]
    fn only_a_complete_current_record_of_the_plugin_is_accepted() {
        let record = composed();
        let digest = Digest::new("d");
        assert_eq!(check(Some(&record), "p", &digest), Ok(()));
        assert_eq!(check(None, "p", &digest), Err(VerificationError::NoRecord));
        assert_eq!(
            check(Some(&record), "q", &digest),
            Err(VerificationError::OtherPlugin)
        );
        assert_eq!(
            check(Some(&record), "p", &Digest::new("e")),
            Err(VerificationError::StaleRecord)
        );
        for required in REQUIRED {
            let missing: Vec<_> = record
                .lines()
                .filter(|line| !line.starts_with(&format!("item {} ", required.name)))
                .collect();
            assert_eq!(
                check(Some(&missing.join("\n")), "p", &digest),
                Err(VerificationError::MissingItem(required.name))
            );
        }
    }

    #[test]
    fn no_record_without_every_result() {
        let digest = Digest::new("d");
        let rejected = |change: fn(&mut Observations)| {
            let mut seen = observations();
            change(&mut seen);
            assert!(compose("p", &digest, &seen).is_err());
        };
        rejected(|seen| seen.test_log.clear());
        rejected(|seen| seen.test_log = seen.test_log.replace("0 ignored", "1 ignored"));
        rejected(|seen| seen.test_log = seen.test_log.replace("0 filtered", "1 filtered"));
        rejected(|seen| seen.kani_log.clear());
        rejected(|seen| seen.kani_log = seen.kani_log.replacen("SUCCESSFUL", "FAILED", 1));
        rejected(|seen| {
            seen.kani_log
                .push_str(" ** 0 of 1 cover properties satisfied\n")
        });
        rejected(|seen| seen.conformance.clear());
    }
}
