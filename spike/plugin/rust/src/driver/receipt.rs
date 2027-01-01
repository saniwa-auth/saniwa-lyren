#[derive(Debug)]
pub struct ClaimReceipt {
    _private: (),
}

impl ClaimReceipt {
    pub(super) fn from_updated_rows(rows: u64) -> Option<Self> {
        (rows == 1).then_some(Self { _private: () })
    }

    #[cfg(kani)]
    pub(crate) fn for_verification() -> Self {
        Self { _private: () }
    }
}
