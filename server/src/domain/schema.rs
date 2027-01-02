use std::cmp::Ordering;

#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub struct SchemaVersion(i32);

impl SchemaVersion {
    pub const CURRENT: Self = Self(1);

    pub fn new(number: i32) -> Self {
        Self(number)
    }

    pub fn get(self) -> i32 {
        self.0
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RecordedVersion {
    NoTable,
    NoRow,
    Found(SchemaVersion),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SchemaError {
    NoTable,
    NoRow,
    Older(SchemaVersion),
    Newer(SchemaVersion),
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Migration {
    CreateTable,
    WriteVersion,
    UpToDate,
}

impl RecordedVersion {
    pub fn of_row(version: Option<SchemaVersion>) -> Self {
        version.map_or(Self::NoRow, Self::Found)
    }

    pub fn for_use(self) -> Result<(), SchemaError> {
        match self {
            Self::NoTable => Err(SchemaError::NoTable),
            Self::NoRow => Err(SchemaError::NoRow),
            Self::Found(version) => match version.cmp(&SchemaVersion::CURRENT) {
                Ordering::Less => Err(SchemaError::Older(version)),
                Ordering::Equal => Ok(()),
                Ordering::Greater => Err(SchemaError::Newer(version)),
            },
        }
    }

    pub fn for_migration(self) -> Result<Migration, SchemaError> {
        match self {
            Self::NoTable => Ok(Migration::CreateTable),
            Self::NoRow => Ok(Migration::WriteVersion),
            Self::Found(_) => self.for_use().map(|()| Migration::UpToDate),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{Migration, RecordedVersion, SchemaError, SchemaVersion};

    #[test]
    fn uses_only_the_current_version() {
        let older = SchemaVersion::new(0);
        let newer = SchemaVersion::new(2);
        for (recorded, expected) in [
            (RecordedVersion::NoTable, Err(SchemaError::NoTable)),
            (RecordedVersion::of_row(None), Err(SchemaError::NoRow)),
            (RecordedVersion::Found(older), Err(SchemaError::Older(older))),
            (RecordedVersion::of_row(Some(SchemaVersion::CURRENT)), Ok(())),
            (RecordedVersion::Found(newer), Err(SchemaError::Newer(newer))),
        ] {
            assert_eq!(recorded.for_use(), expected, "{recorded:?}");
        }
    }

    #[test]
    fn migrates_only_what_has_no_version() {
        let older = SchemaVersion::new(0);
        let newer = SchemaVersion::new(2);
        for (recorded, expected) in [
            (RecordedVersion::NoTable, Ok(Migration::CreateTable)),
            (RecordedVersion::NoRow, Ok(Migration::WriteVersion)),
            (RecordedVersion::Found(SchemaVersion::CURRENT), Ok(Migration::UpToDate)),
            (RecordedVersion::Found(older), Err(SchemaError::Older(older))),
            (RecordedVersion::Found(newer), Err(SchemaError::Newer(newer))),
        ] {
            assert_eq!(recorded.for_migration(), expected, "{recorded:?}");
        }
    }
}
