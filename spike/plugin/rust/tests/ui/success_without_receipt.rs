use saniwa_plugin_spike::contract::{Granted, Response};
use saniwa_plugin_spike::plugins::storage::Columns;

fn after_write(response: Response<Columns>) -> Option<Granted> {
    match response {
        Response::Wrote => Some(Granted::redeem()),
        _ => None,
    }
}

fn main() {}
