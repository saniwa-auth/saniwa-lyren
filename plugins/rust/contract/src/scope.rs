//! The only configurations in which a verification record is written and accepted.

use std::collections::BTreeMap;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::process::Command;

const CONTRACT: &str = env!("CARGO_PKG_NAME");

/// The targets on which the CI of this repository runs every check.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Target {
    X86_64UnknownLinuxGnu,
}

impl Target {
    fn of(os: &str, arch: &str, env: &str) -> Result<Self, OutOfScope> {
        match (os, arch, env) {
            ("linux", "x86_64", "gnu") => Ok(Self::X86_64UnknownLinuxGnu),
            _ => Err(OutOfScope::Target(format!("{arch} {os} {env}"))),
        }
    }

    /// The target for which this crate is compiled.
    pub fn current() -> Result<Self, OutOfScope> {
        let env = if cfg!(target_env = "gnu") {
            "gnu"
        } else if cfg!(target_env = "musl") {
            "musl"
        } else {
            "(other environment)"
        };
        Self::of(std::env::consts::OS, std::env::consts::ARCH, env)
    }
}

impl std::fmt::Display for Target {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        formatter.write_str(match self {
            Self::X86_64UnknownLinuxGnu => "x86_64-unknown-linux-gnu",
        })
    }
}

/// The condition that a configuration does not meet.
#[derive(Clone, PartialEq, Eq, Debug)]
pub enum OutOfScope {
    Target(String),
    Workspace {
        plugin: PathBuf,
        contract: PathBuf,
    },
    Contract {
        linked: Option<PathBuf>,
        verified: PathBuf,
    },
    PackageSource(String),
    SameName(String),
    PluginNotListed(PathBuf),
    FileKind(PathBuf),
    Undetermined(String),
}

impl std::fmt::Display for OutOfScope {
    fn fmt(&self, formatter: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Target(target) => write!(
                formatter,
                "the target is {target}, but only {} is supported",
                Target::X86_64UnknownLinuxGnu
            ),
            Self::Workspace { plugin, contract } => write!(
                formatter,
                "the plugin is in the workspace {}, but it must be in the workspace of the verified contract, {}",
                plugin.display(),
                contract.display()
            ),
            Self::Contract {
                linked: Some(linked),
                verified,
            } => write!(
                formatter,
                "the plugin links the contract in {}, but the verified contract is in {}",
                linked.display(),
                verified.display()
            ),
            Self::Contract {
                linked: None,
                verified,
            } => write!(
                formatter,
                "the plugin does not link the verified contract in {}",
                verified.display()
            ),
            Self::PackageSource(package) => write!(
                formatter,
                "the package {package} comes from neither crates.io nor an absolute local directory"
            ),
            Self::SameName(name) => write!(
                formatter,
                "two local packages have the same name, {name}"
            ),
            Self::PluginNotListed(directory) => write!(
                formatter,
                "cargo tree does not list the plugin in {}",
                directory.display()
            ),
            Self::FileKind(path) => write!(
                formatter,
                "{} is neither a regular file nor a directory",
                path.display()
            ),
            Self::Undetermined(reason) => {
                write!(formatter, "the configuration cannot be read: {reason}")
            }
        }
    }
}

impl std::error::Error for OutOfScope {}

impl From<io::Error> for OutOfScope {
    fn from(error: io::Error) -> Self {
        Self::Undetermined(error.to_string())
    }
}

#[derive(Clone, PartialEq, Eq, Debug)]
enum Source {
    CratesIo,
    Directory(PathBuf),
}

#[derive(Clone, PartialEq, Eq, Debug)]
struct Package {
    name: String,
    source: Source,
}

impl Package {
    /// Reads `NAME vVERSION[ (proc-macro)][ (SOURCE)][ (*)]`, which `cargo tree` prints for `{p}`.
    fn parse(line: &str) -> Result<Self, OutOfScope> {
        let unknown = || OutOfScope::PackageSource(line.to_owned());
        let package = line.strip_suffix(" (*)").unwrap_or(line);
        let (name, rest) = package.split_once(" v").ok_or_else(unknown)?;
        let source = rest.split_once(' ').map_or("", |(_, source)| source);
        let source = source
            .strip_prefix("(proc-macro)")
            .map_or(source, str::trim_start);
        let source = if source.is_empty() {
            Source::CratesIo
        } else {
            source
                .strip_prefix('(')
                .and_then(|source| source.strip_suffix(')'))
                .filter(|source| source.starts_with('/'))
                .map(|directory| Source::Directory(PathBuf::from(directory)))
                .ok_or_else(unknown)?
        };
        Ok(Self {
            name: name.to_owned(),
            source,
        })
    }
}

struct Facts {
    plugin: PathBuf,
    plugin_workspace: PathBuf,
    contract: PathBuf,
    contract_workspace: PathBuf,
    packages: Vec<Package>,
}

/// A supported placement of the plugin, the contract and the local packages.
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Layout {
    plugin: String,
    directory: PathBuf,
    workspace: PathBuf,
    local_packages: BTreeMap<String, PathBuf>,
}

impl Layout {
    fn decide(facts: Facts) -> Result<Self, OutOfScope> {
        if facts.plugin_workspace != facts.contract_workspace {
            return Err(OutOfScope::Workspace {
                plugin: facts.plugin_workspace,
                contract: facts.contract_workspace,
            });
        }
        let mut local_packages = BTreeMap::new();
        for Package { name, source } in facts.packages {
            let directory = match source {
                Source::CratesIo => None,
                Source::Directory(directory) => Some(directory),
            };
            if name == CONTRACT && directory.as_ref() != Some(&facts.contract) {
                return Err(OutOfScope::Contract {
                    linked: directory,
                    verified: facts.contract,
                });
            }
            let Some(directory) = directory else {
                continue;
            };
            match local_packages.get(&name) {
                Some(known) if *known != directory => return Err(OutOfScope::SameName(name)),
                Some(_) => {}
                None => {
                    local_packages.insert(name, directory);
                }
            }
        }
        if !local_packages.contains_key(CONTRACT) {
            return Err(OutOfScope::Contract {
                linked: None,
                verified: facts.contract,
            });
        }
        let plugin = local_packages
            .iter()
            .find(|(_, directory)| **directory == facts.plugin)
            .map(|(name, _)| name.clone())
            .ok_or_else(|| OutOfScope::PluginNotListed(facts.plugin.clone()))?;
        Ok(Self {
            plugin,
            directory: facts.plugin,
            workspace: facts.plugin_workspace,
            local_packages,
        })
    }

    pub(crate) fn read(plugin: &Path, contract: &Path) -> Result<Self, OutOfScope> {
        let plugin = fs::canonicalize(plugin)?;
        let contract = fs::canonicalize(contract)?;
        let tree = cargo(
            &[
                "tree",
                "--locked",
                "--target",
                "all",
                "--all-features",
                "--prefix",
                "none",
                "--format",
                "{p}",
            ],
            &plugin,
        )?;
        let packages = tree
            .lines()
            .filter(|line| !line.is_empty())
            .map(|line| {
                let Package { name, source } = Package::parse(line)?;
                let source = match source {
                    Source::CratesIo => Source::CratesIo,
                    Source::Directory(path) => Source::Directory(fs::canonicalize(path)?),
                };
                Ok(Package { name, source })
            })
            .collect::<Result<_, OutOfScope>>()?;
        Self::decide(Facts {
            plugin_workspace: workspace_manifest(&plugin)?,
            contract_workspace: workspace_manifest(&contract)?,
            plugin,
            contract,
            packages,
        })
    }

    /// The contract is the one that is compiled into the caller.
    pub(crate) fn of(plugin: &Path) -> Result<Self, OutOfScope> {
        Self::read(plugin, Path::new(env!("CARGO_MANIFEST_DIR")))
    }

    pub(crate) fn plugin(&self) -> &str {
        &self.plugin
    }

    pub(crate) fn directory(&self) -> &Path {
        &self.directory
    }

    pub(crate) fn workspace(&self) -> &Path {
        &self.workspace
    }

    pub(crate) fn local_packages(&self) -> &BTreeMap<String, PathBuf> {
        &self.local_packages
    }
}

/// Evidence that a configuration is supported. A record can be made only from this value.
#[derive(Clone, PartialEq, Eq, Debug)]
pub struct InScope {
    target: Target,
    layout: Layout,
}

impl InScope {
    pub fn establish(plugin: &Path) -> Result<Self, OutOfScope> {
        Ok(Self {
            target: Target::current()?,
            layout: Layout::of(plugin)?,
        })
    }

    pub(crate) fn target(&self) -> Target {
        self.target
    }

    pub(crate) fn layout(&self) -> &Layout {
        &self.layout
    }
}

fn cargo(arguments: &[&str], directory: &Path) -> io::Result<String> {
    let program = std::env::var_os("CARGO").unwrap_or_else(|| "cargo".into());
    let output = Command::new(program)
        .args(arguments)
        .arg("--manifest-path")
        .arg(directory.join("Cargo.toml"))
        .output()?;
    if !output.status.success() {
        return Err(io::Error::other(
            String::from_utf8_lossy(&output.stderr).into_owned(),
        ));
    }
    String::from_utf8(output.stdout).map_err(io::Error::other)
}

pub(crate) fn workspace_manifest(directory: &Path) -> io::Result<PathBuf> {
    let found = cargo(
        &["locate-project", "--workspace", "--message-format", "plain"],
        directory,
    )?;
    fs::canonicalize(found.trim_end())
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    fn facts(tree: &[&str]) -> Result<Facts, OutOfScope> {
        Ok(Facts {
            plugin: "/w/p".into(),
            plugin_workspace: "/w/Cargo.toml".into(),
            contract: "/w/contract".into(),
            contract_workspace: "/w/Cargo.toml".into(),
            packages: tree
                .iter()
                .map(|line| Package::parse(line))
                .collect::<Result<_, _>>()?,
        })
    }

    fn decided(tree: &[&str]) -> Result<Layout, OutOfScope> {
        facts(tree).and_then(Layout::decide)
    }

    const PLUGIN: &str = "p-q v0.1.0 (/w/p)";
    const LINKED: &str = "saniwa-lyren-plugin v0.1.0 (/w/contract)";

    pub(crate) fn in_scope() -> InScope {
        InScope {
            target: Target::X86_64UnknownLinuxGnu,
            layout: decided(&[PLUGIN, LINKED]).unwrap(),
        }
    }

    #[test]
    fn only_the_checked_target_is_in_scope() {
        assert_eq!(
            Target::of("linux", "x86_64", "gnu"),
            Ok(Target::X86_64UnknownLinuxGnu)
        );
        for (os, arch, env) in [
            ("windows", "x86_64", "msvc"),
            ("macos", "aarch64", ""),
            ("linux", "aarch64", "gnu"),
            ("linux", "x86_64", "musl"),
        ] {
            assert!(matches!(
                Target::of(os, arch, env),
                Err(OutOfScope::Target(_))
            ));
        }
    }

    #[test]
    fn every_listed_package_is_read_or_rejected() {
        let layout = decided(&[
            PLUGIN,
            "sha2 v0.11.3",
            "serde_derive v1.0.0 (proc-macro)",
            "macros v0.1.0 (proc-macro) (/w/my macros)",
            LINKED,
            "saniwa-lyren-plugin v0.1.0 (/w/contract) (*)",
        ])
        .unwrap();
        assert_eq!(layout.plugin(), "p-q");
        let local: Vec<_> = layout.local_packages().keys().collect();
        assert_eq!(local, ["macros", "p-q", "saniwa-lyren-plugin"]);
        for line in [
            r"p-q v0.1.0 (C:\w\p)",
            "a v1.0.0 (https://example.com/a#0123abcd)",
            "a v1.0.0 (registry `other`)",
            "a",
        ] {
            assert_eq!(
                decided(&[PLUGIN, LINKED, line]),
                Err(OutOfScope::PackageSource(line.to_owned()))
            );
        }
    }

    #[test]
    fn a_plugin_that_cargo_does_not_list_is_out_of_scope() {
        assert_eq!(
            decided(&[LINKED]),
            Err(OutOfScope::PluginNotListed("/w/p".into()))
        );
    }

    #[test]
    fn only_the_verified_contract_is_in_scope() {
        let rejected = |linked: Option<&str>| {
            Err(OutOfScope::Contract {
                linked: linked.map(PathBuf::from),
                verified: "/w/contract".into(),
            })
        };
        assert_eq!(decided(&[PLUGIN]), rejected(None));
        assert_eq!(
            decided(&[PLUGIN, "saniwa-lyren-plugin v0.1.0 (/other/contract)"]),
            rejected(Some("/other/contract"))
        );
        assert_eq!(
            decided(&[PLUGIN, LINKED, "saniwa-lyren-plugin v0.0.9"]),
            rejected(None)
        );
        let mut elsewhere = facts(&[PLUGIN, LINKED]).unwrap();
        elsewhere.plugin_workspace = "/other/Cargo.toml".into();
        assert!(matches!(
            Layout::decide(elsewhere),
            Err(OutOfScope::Workspace { .. })
        ));
    }

    #[test]
    fn local_packages_with_one_name_are_out_of_scope() {
        assert_eq!(
            decided(&[PLUGIN, LINKED, "a v1.0.0 (/w/a)", "a v2.0.0 (/w/b)"]),
            Err(OutOfScope::SameName("a".to_owned()))
        );
    }
}
