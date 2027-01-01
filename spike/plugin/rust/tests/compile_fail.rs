#[test]
fn success_cannot_be_built_without_a_receipt() {
    trybuild::TestCases::new().compile_fail("tests/ui/*.rs");
}
