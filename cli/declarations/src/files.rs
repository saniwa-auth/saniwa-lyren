use std::collections::BTreeSet;
use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use crate::check::Source;

pub fn client_sources(paths: &[PathBuf]) -> Vec<Source> {
    let mut seen = BTreeSet::new();
    let mut sources = Vec::new();
    for found in paths.iter().flat_map(|path| client_files(path)) {
        match found {
            Ok(file) => {
                // Two paths to one file must not look like two clients with one client_id.
                let repeated = fs::canonicalize(&file).is_ok_and(|real| !seen.insert(real));
                if !repeated {
                    sources.push(read_source(&file));
                }
            }
            Err(source) => sources.push(source),
        }
    }
    sources
}

fn client_files(path: &Path) -> Vec<Result<PathBuf, Source>> {
    let metadata = match fs::metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == io::ErrorKind::NotFound => {
            return vec![Err(unreadable(path, "the path does not exist"))];
        }
        Err(_) => return vec![Err(unreadable(path, "cannot read the path"))],
    };
    if !metadata.is_dir() {
        return vec![Ok(path.to_owned())];
    }
    match json_files(path) {
        Ok(files) if files.is_empty() => {
            vec![Err(unreadable(path, "the directory has no .json file"))]
        }
        Ok(files) => files.into_iter().map(Ok).collect(),
        Err(_) => vec![Err(unreadable(path, "cannot read the directory"))],
    }
}

fn json_files(directory: &Path) -> io::Result<Vec<PathBuf>> {
    let mut files = Vec::new();
    for entry in fs::read_dir(directory)? {
        let path = entry?.path();
        if path.extension().is_some_and(|extension| extension == "json") && !path.is_dir() {
            files.push(path);
        }
    }
    files.sort();
    Ok(files)
}

pub fn read_source(path: &Path) -> Source {
    Source {
        file: path.display().to_string(),
        content: fs::read(path).map_err(|_| "cannot read the file"),
    }
}

fn unreadable(path: &Path, message: &'static str) -> Source {
    Source { file: path.display().to_string(), content: Err(message) }
}
