use saniwa_plugin_spike::contract::{ClaimReceipt, Granted};

fn duplicate(receipt: &ClaimReceipt) -> ClaimReceipt {
    receipt.clone()
}

fn redeem_twice(receipt: ClaimReceipt) -> (Granted, Granted) {
    (Granted::redeem(receipt), Granted::redeem(receipt))
}

fn main() {}
