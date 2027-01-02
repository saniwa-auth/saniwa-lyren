use std::collections::BTreeSet;
use std::fmt::Write as _;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::process::Command;

use sha2::{Digest as _, Sha256};

use crate::verified::VerificationError;

pub const RECORD_FILE: &str = "verification.record";
const HEADER: &str = "saniwa-lyren-plugin-record 1";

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
    CodecKani {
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
    Required {
        name: "kani.codec_round_trip",
        class: Class::CheckedWithinBounds,
        source: Source::CodecKani {
            bounds: "client identifiers of 1 to 4 bytes of UTF-8, every expiry time, version, code challenge value and client kind",
        },
    },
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
    conformance("conformance.identifiers"),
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

fn cargo(arguments: &[&str], manifest: &Path) -> io::Result<String> {
    let program = std::env::var_os("CARGO").unwrap_or_else(|| "cargo".into());
    let output = Command::new(program)
        .args(arguments)
        .arg("--manifest-path")
        .arg(manifest)
        .output()?;
    if !output.status.success() {
        return Err(io::Error::other(
            String::from_utf8_lossy(&output.stderr).into_owned(),
        ));
    }
    String::from_utf8(output.stdout).map_err(io::Error::other)
}

/// The packages that the build of the crate takes from local directories, by name and version.
fn local_packages(manifest: &Path) -> io::Result<BTreeSet<(String, PathBuf)>> {
    let tree = cargo(
        &["tree", "--locked", "--prefix", "none", "--format", "{p}"],
        manifest,
    )?;
    Ok(tree
        .lines()
        .filter_map(|line| {
            let line = line.strip_suffix(" (*)").unwrap_or(line);
            let (before, source) = line.strip_suffix(')')?.split_once(" (/")?;
            let name = before.strip_suffix(" (proc-macro)").unwrap_or(before);
            Some((name.to_owned(), PathBuf::from(format!("/{source}"))))
        })
        .collect())
}

fn workspace_manifest(manifest: &Path) -> io::Result<PathBuf> {
    let found = cargo(
        &["locate-project", "--workspace", "--message-format", "plain"],
        manifest,
    )?;
    Ok(PathBuf::from(found.trim_end()))
}

impl Inputs {
    fn of(crate_dir: &Path) -> io::Result<Self> {
        let crate_dir = fs::canonicalize(crate_dir)?;
        let manifest = crate_dir.join("Cargo.toml");
        let mut inputs = Self {
            files: Vec::new(),
            directories: Vec::new(),
        };
        for (package, directory) in local_packages(&manifest)? {
            inputs.walk(&format!("package/{package}"), &directory, true)?;
            let workspace = workspace_manifest(&directory.join("Cargo.toml"))?;
            inputs
                .files
                .push((format!("workspace/{package}/Cargo.toml"), workspace));
        }
        let mut lock = workspace_manifest(&manifest)?;
        lock.set_file_name("Cargo.lock");
        inputs.files.push(("Cargo.lock".to_owned(), lock));
        let toolchain = crate_dir
            .ancestors()
            .map(|directory| directory.join("rust-toolchain.toml"))
            .find(|path| path.is_file())
            .ok_or_else(|| {
                io::Error::new(
                    io::ErrorKind::NotFound,
                    "no rust-toolchain.toml above the crate",
                )
            })?;
        inputs
            .files
            .push(("rust-toolchain.toml".to_owned(), toolchain));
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
    storage: &str,
    codec: &str,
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
    for (prefix, expected) in [("storage ", storage), ("codec ", codec)] {
        let checked = lines
            .next()
            .and_then(|line| line.strip_prefix(prefix))
            .ok_or(VerificationError::UnreadableRecord)?;
        if checked != expected {
            return Err(VerificationError::OtherType);
        }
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

/// The one type that the conformance tests reported under this label.
fn tested<'a>(conformance: &'a str, label: &str) -> Result<&'a str, String> {
    let prefix = format!("{label} | ");
    let types: BTreeSet<&str> = conformance
        .lines()
        .filter_map(|line| line.strip_prefix(&prefix))
        .collect();
    match (types.len(), types.first()) {
        (1, Some(name)) => Ok(name),
        _ => Err(format!(
            "the conformance tests must run on exactly one {label} type, not {types:?}"
        )),
    }
}

pub fn compose(plugin: &str, digest: &Digest, seen: &Observations) -> Result<String, String> {
    check_tests(&seen.test_log)?;
    let harnesses = passed_harnesses(&seen.kani_log)?;
    let storage = tested(&seen.conformance, "storage")?;
    let codec = tested(&seen.conformance, "codec")?;
    let codec_name = codec.rsplit("::").next().unwrap_or(codec);
    let ran = |harness: &str| {
        let suffix = format!("::{harness}");
        if harnesses
            .iter()
            .any(|path| *path == harness || path.ends_with(&suffix))
        {
            Ok(())
        } else {
            Err(format!("the Kani harness {harness} did not run"))
        }
    };
    let mut record = format!(
        "{HEADER}\nplugin {plugin}\ndigest {digest}\nstorage {storage}\ncodec {codec}\n"
    );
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
            Source::Script(detail) => detail.to_owned(),
            Source::Kani { harness, bounds } => {
                ran(harness)?;
                bounds.to_owned()
            }
            Source::CodecKani { bounds } => {
                ran(&format!("{codec_name}::codec_round_trip"))?;
                format!("{codec}: {bounds}")
            }
            Source::Conformance => {
                let head = format!("{} passed | ", required.name);
                seen.conformance
                    .lines()
                    .find_map(|line| line.strip_prefix(&head))
                    .ok_or_else(|| format!("{} did not run", required.name))?
                    .to_owned()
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
        let mut conformance = String::from("engine | Memory 1\nstorage | m::S\ncodec | m::C\n");
        for required in REQUIRED {
            match required.source {
                Source::Script(_) => {}
                Source::Kani { harness, .. } => {
                    let _ = write!(
                        kani_log,
                        "Checking harness m::{harness}...\nVERIFICATION:- SUCCESSFUL\n"
                    );
                }
                Source::CodecKani { .. } => {
                    kani_log.push_str(
                        "Checking harness m::saniwa_lyren_kani::C::codec_round_trip...\nVERIFICATION:- SUCCESSFUL\n",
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

    fn checked(
        record: Option<&str>,
        plugin: &str,
        digest: &Digest,
    ) -> Result<(), VerificationError> {
        check(record, plugin, digest, "m::S", "m::C")
    }

    #[test]
    fn only_a_complete_current_record_of_the_plugin_is_accepted() {
        let record = composed();
        let digest = Digest::new("d");
        assert_eq!(checked(Some(&record), "p", &digest), Ok(()));
        assert_eq!(
            checked(None, "p", &digest),
            Err(VerificationError::NoRecord)
        );
        assert_eq!(
            checked(Some(&record), "q", &digest),
            Err(VerificationError::OtherPlugin)
        );
        assert_eq!(
            checked(Some(&record), "p", &Digest::new("e")),
            Err(VerificationError::StaleRecord)
        );
        for (storage, codec) in [("m::Other", "m::C"), ("m::S", "m::Other")] {
            assert_eq!(
                check(Some(&record), "p", &digest, storage, codec),
                Err(VerificationError::OtherType)
            );
        }
        for required in REQUIRED {
            let missing: Vec<_> = record
                .lines()
                .filter(|line| !line.starts_with(&format!("item {} ", required.name)))
                .collect();
            assert_eq!(
                checked(Some(&missing.join("\n")), "p", &digest),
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
        rejected(|seen| seen.kani_log = seen.kani_log.replace("::C::", "::Other::"));
        rejected(|seen| seen.conformance = seen.conformance.replace("storage | ", "unnamed | "));
        rejected(|seen| seen.conformance.push_str("storage | m::Other\n"));
        rejected(|seen| seen.conformance.push_str("codec | m::Other\n"));
        rejected(|seen| seen.kani_log = seen.kani_log.replacen("SUCCESSFUL", "FAILED", 1));
        rejected(|seen| {
            seen.kani_log
                .push_str(" ** 0 of 1 cover properties satisfied\n")
        });
        rejected(|seen| seen.conformance.clear());
    }

    struct Scratch(PathBuf);

    impl Scratch {
        fn write(&self, file: &str, content: &str) {
            let path = self.0.join(file);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, content).unwrap();
        }
    }

    impl Drop for Scratch {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn the_digest_covers_the_workspace_manifest_and_local_dependencies() {
        let root = Scratch(
            std::env::temp_dir().join(format!("saniwa-lyren-digest-{}", std::process::id())),
        );
        let workspace = "[workspace]\nresolver = \"3\"\nmembers = [\"plugin\"]\n";
        let package = |name: &str| {
            format!("[package]\nname = \"{name}\"\nversion = \"0.0.0\"\nedition = \"2024\"\n")
        };
        root.write("Cargo.toml", workspace);
        root.write(
            "Cargo.lock",
            "# This file is automatically @generated by Cargo.\n# It is not intended for manual editing.\n\
             version = 4\n\n[[package]]\nname = \"helper\"\nversion = \"0.0.0\"\n\n\
             [[package]]\nname = \"plugin\"\nversion = \"0.0.0\"\ndependencies = [\n \"helper\",\n]\n",
        );
        root.write("rust-toolchain.toml", "");
        let dependency = "\n[dependencies]\nhelper = { path = \"../helper\" }\n";
        root.write("plugin/Cargo.toml", &(package("plugin") + dependency));
        root.write("plugin/src/lib.rs", "");
        root.write("helper/Cargo.toml", &package("helper"));
        root.write("helper/src/lib.rs", "");
        let current = || digest(&root.0.join("plugin")).unwrap();

        let verified = current();
        assert_eq!(current(), verified);
        root.write("helper/src/lib.rs", "// changed\n");
        assert_ne!(current(), verified);
        root.write("helper/src/lib.rs", "");
        assert_eq!(current(), verified);
        let profile = "\n[profile.release]\nopt-level = 1\n";
        root.write("Cargo.toml", &format!("{workspace}{profile}"));
        assert_ne!(current(), verified);
    }
}
