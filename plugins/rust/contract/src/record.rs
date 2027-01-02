use std::collections::BTreeSet;
use std::fmt::Write as _;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use sha2::{Digest as _, Sha256};

use crate::scope::{InScope, Layout, OutOfScope, Target, workspace_manifest};
use crate::verified::VerificationError;

pub const RECORD_FILE: &str = "verification.record";
const HEADER: &str = "saniwa-lyren-plugin-record 2";
/// The tool writes the record under this name first.
pub const PARTIAL_RECORD_FILE: &str = ".verification.record";
/// Every other file in the directory of a local package is an input.
const NOT_INPUTS: &[&str] = &[".git", "target", RECORD_FILE, PARTIAL_RECORD_FILE];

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
        "verification::host_success_needs_exchange",
        "the host loop with its production limits, every sequence of judgements and storage results, 2 record values",
    ),
    kani(
        "kani.host_replay_needs_revocation",
        "verification::host_replay_needs_revocation",
        "the host loop with its production limits, every sequence of judgements and storage results, 2 record values",
    ),
    kani(
        "kani.host_transitions",
        "verification::host_transitions",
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

impl Inputs {
    fn of(layout: &Layout) -> Result<Self, OutOfScope> {
        let mut inputs = Self {
            files: Vec::new(),
            directories: Vec::new(),
        };
        for (package, directory) in layout.local_packages() {
            inputs.walk(&format!("package/{package}"), directory, true)?;
            inputs.directories.push(directory.clone());
            inputs.files.push((
                format!("workspace/{package}/Cargo.toml"),
                workspace_manifest(directory)?,
            ));
        }
        inputs.files.push((
            "Cargo.lock".to_owned(),
            layout.workspace().with_file_name("Cargo.lock"),
        ));
        let toolchain = layout
            .directory()
            .ancestors()
            .map(|directory| directory.join("rust-toolchain.toml"))
            .find(|path| path.is_file())
            .ok_or_else(|| {
                OutOfScope::Undetermined("no rust-toolchain.toml above the crate".to_owned())
            })?;
        inputs
            .files
            .push(("rust-toolchain.toml".to_owned(), toolchain));
        inputs.files.sort();
        Ok(inputs)
    }

    fn walk(&mut self, label: &str, directory: &Path, root: bool) -> Result<(), OutOfScope> {
        for entry in fs::read_dir(directory)? {
            let entry = entry?;
            let path = entry.path();
            let name = entry.file_name();
            let name = name.to_str().ok_or_else(|| {
                OutOfScope::Undetermined(format!("{} is not UTF-8", path.display()))
            })?;
            if root && NOT_INPUTS.contains(&name) {
                continue;
            }
            let label = format!("{label}/{name}");
            let kind = entry.file_type()?;
            if kind.is_dir() {
                self.walk(&label, &path, false)?;
            } else if kind.is_file() {
                self.files.push((label, path));
            } else {
                return Err(OutOfScope::FileKind(path));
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

pub fn digest(scope: &InScope) -> Result<Digest, OutOfScope> {
    Ok(Inputs::of(scope.layout())?.digest()?)
}

/// A build without a record or outside the scope still succeeds; only `verified` then fails.
pub fn build_script() {
    let (Some(crate_dir), Some(out_dir)) = (
        std::env::var_os("CARGO_MANIFEST_DIR").map(PathBuf::from),
        std::env::var_os("OUT_DIR").map(PathBuf::from),
    ) else {
        panic!("record::build_script only runs in a build script");
    };
    let record = crate_dir.join(RECORD_FILE);
    println!("cargo::rerun-if-changed={}", record.display());
    let digest = Layout::of(&crate_dir).and_then(|layout| {
        let inputs = Inputs::of(&layout)?;
        let files = inputs.files.iter().map(|(_, path)| path);
        for path in files.chain(&inputs.directories) {
            println!("cargo::rerun-if-changed={}", path.display());
        }
        Ok(inputs.digest()?)
    });
    let digest = digest.map(|digest| digest.0).map_err(|error| {
        let reason = error.to_string().replace('\n', " ");
        println!("cargo::warning=this build cannot be verified: {reason}");
        // Cargo runs the script again in every build while this file does not exist.
        println!(
            "cargo::rerun-if-changed={}",
            out_dir.join("out-of-scope").display()
        );
        reason
    });
    let content = match fs::read(&record) {
        Ok(bytes) => Some(String::from_utf8_lossy(&bytes).into_owned()),
        Err(error) if error.kind() == io::ErrorKind::NotFound => None,
        Err(_) => Some(String::new()),
    };
    let embedded = format!("({content:?}, {digest:?})");
    if let Err(error) = fs::write(out_dir.join("saniwa_lyren_record.rs"), embedded) {
        panic!("cannot write the embedded record: {error}");
    }
}

pub(crate) fn check(
    record: Option<&str>,
    target: Target,
    plugin: &str,
    digest: &Digest,
    storage: &str,
    codec: &str,
) -> Result<(), VerificationError> {
    let mut lines = record.ok_or(VerificationError::NoRecord)?.lines();
    if lines.next() != Some(HEADER) {
        return Err(VerificationError::UnreadableRecord);
    }
    let checked_on = lines
        .next()
        .and_then(|line| line.strip_prefix("target "))
        .ok_or(VerificationError::UnreadableRecord)?;
    if checked_on != target.to_string() {
        return Err(VerificationError::OtherTarget);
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
    pub contract_kani_log: String,
    pub plugin_kani_log: String,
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
            if let Some(harness) = current.take()
                && !passed.insert(harness)
            {
                return Err(format!("two Kani harnesses have the same path, {harness}"));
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

/// The one value that the conformance tests reported under this label.
fn tested<'a>(conformance: &'a str, label: &str) -> Result<&'a str, String> {
    let prefix = format!("{label} | ");
    let types: BTreeSet<&str> = conformance
        .lines()
        .filter_map(|line| line.strip_prefix(&prefix))
        .collect();
    match (types.len(), types.first()) {
        (1, Some(name)) => Ok(name),
        _ => Err(format!(
            "the conformance tests must run on exactly one {label}, not {types:?}"
        )),
    }
}

pub fn compose(scope: &InScope, digest: &Digest, seen: &Observations) -> Result<String, String> {
    let plugin = scope.layout().plugin();
    let target = scope.target().to_string();
    check_tests(&seen.test_log)?;
    let contract_harnesses = passed_harnesses(&seen.contract_kani_log)?;
    let plugin_harnesses = passed_harnesses(&seen.plugin_kani_log)?;
    let tested_target = tested(&seen.conformance, "target")?;
    if tested_target != target {
        return Err(format!(
            "the conformance tests ran on another target: {tested_target}"
        ));
    }
    let storage = tested(&seen.conformance, "storage")?;
    let codec = tested(&seen.conformance, "codec")?;
    let codec_harness = tested(&seen.conformance, "harness")?;
    let library = format!("{}::", plugin.replace('-', "_"));
    // Kani prints the path of a harness without the name of its crate.
    let codec_path = codec_harness.strip_prefix(&library).ok_or_else(|| {
        format!("the harness {codec_harness} of the codec is outside the library {library}")
    })?;
    let ran = |harnesses: &BTreeSet<&str>, harness: &str| {
        if harnesses.contains(harness) {
            Ok(())
        } else {
            Err(format!("the Kani harness {harness} did not run"))
        }
    };
    let mut record = format!(
        "{HEADER}\ntarget {target}\nplugin {plugin}\ndigest {digest}\nstorage {storage}\ncodec {codec}\n"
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
                ran(&contract_harnesses, harness)?;
                bounds.to_owned()
            }
            Source::CodecKani { bounds } => {
                ran(&plugin_harnesses, codec_path)?;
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
    use crate::scope::tests::in_scope;

    const PASSED_TESTS: &str =
        "test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out";

    fn observations() -> Observations {
        let mut contract_kani_log = String::new();
        let mut plugin_kani_log = String::new();
        let mut conformance = String::from(
            "engine | Memory 1\ntarget | x86_64-unknown-linux-gnu\nstorage | p_q::S\n\
             codec | p_q::v1::C\nharness | p_q::v1::saniwa_lyren_kani::C::codec_round_trip\n",
        );
        for required in REQUIRED {
            match required.source {
                Source::Script(_) => {}
                Source::Kani { harness, .. } => {
                    let _ = write!(
                        contract_kani_log,
                        "Checking harness {harness}...\nVERIFICATION:- SUCCESSFUL\n"
                    );
                }
                Source::CodecKani { .. } => {
                    plugin_kani_log.push_str(
                        "Checking harness v1::saniwa_lyren_kani::C::codec_round_trip...\nVERIFICATION:- SUCCESSFUL\n",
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
            contract_kani_log,
            plugin_kani_log,
            conformance,
        }
    }

    fn composed() -> String {
        match compose(&in_scope(), &Digest::new("d"), &observations()) {
            Ok(record) => record,
            Err(error) => panic!("{error}"),
        }
    }

    fn checked(
        record: Option<&str>,
        plugin: &str,
        digest: &Digest,
    ) -> Result<(), VerificationError> {
        check(
            record,
            Target::X86_64UnknownLinuxGnu,
            plugin,
            digest,
            "p_q::S",
            "p_q::v1::C",
        )
    }

    #[test]
    fn only_a_complete_current_record_of_the_plugin_is_accepted() {
        let record = composed();
        let digest = Digest::new("d");
        assert_eq!(checked(Some(&record), "p-q", &digest), Ok(()));
        assert_eq!(
            checked(None, "p-q", &digest),
            Err(VerificationError::NoRecord)
        );
        assert_eq!(
            checked(Some(&record), "q", &digest),
            Err(VerificationError::OtherPlugin)
        );
        assert_eq!(
            checked(Some(&record), "p-q", &Digest::new("e")),
            Err(VerificationError::StaleRecord)
        );
        for (storage, codec) in [("p_q::Other", "p_q::v1::C"), ("p_q::S", "p_q::v2::C")] {
            assert_eq!(
                check(
                    Some(&record),
                    Target::X86_64UnknownLinuxGnu,
                    "p-q",
                    &digest,
                    storage,
                    codec
                ),
                Err(VerificationError::OtherType)
            );
        }
        let elsewhere = record.replace("target x86_64-unknown-linux-gnu", "target other");
        assert_eq!(
            checked(Some(&elsewhere), "p-q", &digest),
            Err(VerificationError::OtherTarget)
        );
        for required in REQUIRED {
            let missing: Vec<_> = record
                .lines()
                .filter(|line| !line.starts_with(&format!("item {} ", required.name)))
                .collect();
            assert_eq!(
                checked(Some(&missing.join("\n")), "p-q", &digest),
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
            assert!(compose(&in_scope(), &digest, &seen).is_err());
        };
        rejected(|seen| seen.test_log.clear());
        rejected(|seen| seen.test_log = seen.test_log.replace("0 ignored", "1 ignored"));
        rejected(|seen| seen.test_log = seen.test_log.replace("0 filtered", "1 filtered"));
        rejected(|seen| seen.contract_kani_log.clear());
        rejected(|seen| seen.plugin_kani_log.clear());
        rejected(|seen| {
            seen.plugin_kani_log = seen.plugin_kani_log.replace("::C::", "::Other::")
        });
        rejected(|seen| seen.plugin_kani_log = seen.plugin_kani_log.replace("v1::", "v2::"));
        rejected(|seen| seen.plugin_kani_log = seen.plugin_kani_log.repeat(2));
        rejected(|seen| seen.conformance = seen.conformance.replace("| p_q::v1", "| other::v1"));
        rejected(|seen| seen.conformance = seen.conformance.replace("linux-gnu", "linux-musl"));
        rejected(|seen| seen.conformance = seen.conformance.replace("storage | ", "unnamed | "));
        rejected(|seen| seen.conformance.push_str("storage | m::Other\n"));
        rejected(|seen| seen.conformance.push_str("codec | m::Other\n"));
        rejected(|seen| seen.conformance.push_str("harness | m::Other\n"));
        rejected(|seen| {
            seen.contract_kani_log = seen.contract_kani_log.replacen("SUCCESSFUL", "FAILED", 1)
        });
        rejected(|seen| {
            seen.plugin_kani_log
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

    const WORKSPACE: &str = "[workspace]\nresolver = \"3\"\nmembers = [\"contract\", \"plugin\"]\n";

    /// A workspace whose plugin takes `helper` only on Windows.
    fn workspace(name: &str) -> Scratch {
        let root = Scratch(
            std::env::temp_dir().join(format!("saniwa-lyren-{name}-{}", std::process::id())),
        );
        let package = |name: &str| {
            format!("[package]\nname = \"{name}\"\nversion = \"0.0.0\"\nedition = \"2024\"\n")
        };
        root.write("Cargo.toml", WORKSPACE);
        root.write(
            "Cargo.lock",
            "# This file is automatically @generated by Cargo.\n# It is not intended for manual editing.\n\
             version = 4\n\n[[package]]\nname = \"helper\"\nversion = \"0.0.0\"\n\n\
             [[package]]\nname = \"plugin\"\nversion = \"0.0.0\"\n\
             dependencies = [\n \"helper\",\n \"saniwa-lyren-plugin\",\n]\n\n\
             [[package]]\nname = \"saniwa-lyren-plugin\"\nversion = \"0.0.0\"\n",
        );
        root.write("rust-toolchain.toml", "");
        let dependencies = "\n[dependencies]\nsaniwa-lyren-plugin = { path = \"../contract\" }\n\
             \n[target.'cfg(windows)'.dependencies]\nhelper = { path = \"../helper\" }\n";
        root.write("plugin/Cargo.toml", &(package("plugin") + dependencies));
        root.write("plugin/src/lib.rs", "");
        root.write("helper/Cargo.toml", &package("helper"));
        root.write("helper/src/lib.rs", "");
        root.write("contract/Cargo.toml", &package("saniwa-lyren-plugin"));
        root.write("contract/src/lib.rs", "");
        root
    }

    fn digest_in(root: &Scratch) -> Result<Digest, OutOfScope> {
        let layout = Layout::read(&root.0.join("plugin"), &root.0.join("contract"))?;
        Ok(Inputs::of(&layout)?.digest()?)
    }

    #[test]
    fn the_digest_covers_the_workspace_manifest_and_local_dependencies_of_every_target() {
        let root = workspace("digest");
        let current = || digest_in(&root).unwrap();
        let verified = current();
        assert_eq!(current(), verified);
        root.write("helper/src/lib.rs", "// changed\n");
        assert_ne!(current(), verified);
        root.write("helper/src/lib.rs", "");
        assert_eq!(current(), verified);
        let profile = "\n[profile.release]\nopt-level = 1\n";
        root.write("Cargo.toml", &format!("{WORKSPACE}{profile}"));
        assert_ne!(current(), verified);
    }

    #[test]
    fn the_digest_covers_hidden_files_but_not_the_listed_names() {
        let root = workspace("hidden");
        let current = || digest_in(&root).unwrap();
        let verified = current();
        for ignored in NOT_INPUTS {
            root.write(&format!("plugin/{ignored}"), "ignored");
        }
        assert_eq!(current(), verified);
        root.write("plugin/.sql/find.sql", "SELECT 1");
        let with_query = current();
        assert_ne!(with_query, verified);
        root.write("plugin/.sql/find.sql", "SELECT 2");
        let with_other_query = current();
        assert_ne!(with_other_query, with_query);
        root.write("plugin/src/target", "an input below the root");
        assert_ne!(current(), with_other_query);
    }

    #[cfg(unix)]
    #[test]
    fn a_symbolic_link_is_out_of_scope() {
        let root = workspace("link");
        let link = fs::canonicalize(&root.0).unwrap().join("plugin/src/linked.rs");
        std::os::unix::fs::symlink("lib.rs", &link).unwrap();
        assert_eq!(digest_in(&root), Err(OutOfScope::FileKind(link)));
    }
}
