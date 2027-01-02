mod common;

use saniwa_lyren_plugin::conformance::assert_conforms;

use common::Area;

#[test]
fn conformance() {
    let area = Area::create();
    area.connect()
        .create_tables()
        .expect("the tables are created");
    assert_conforms(|| area.connect());
}
