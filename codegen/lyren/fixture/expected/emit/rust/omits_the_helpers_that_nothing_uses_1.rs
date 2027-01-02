// Generated from spec/ by codegen/lyren/main_rust.lyr. Do not edit.

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Side {
    SideValue,
}

#[must_use]
pub fn pick(side: &Side) -> Side {
    *side
}
