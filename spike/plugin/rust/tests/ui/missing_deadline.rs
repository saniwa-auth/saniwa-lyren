use saniwa_plugin_spike::domain::Grant;
use saniwa_plugin_spike::plugins::storage::Columns;

fn encode(grant: &Grant) -> Columns {
    Columns::new(grant.client().clone())
}

fn main() {}
