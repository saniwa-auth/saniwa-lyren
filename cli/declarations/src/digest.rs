use sha2::{Digest as _, Sha256};

use crate::json::Json;

// A change of the computation must change this number, or two releases would seem to differ.
pub const VERSION: u64 = 1;

pub struct ClientDigest {
    pub client_id: String,
    pub digest: String,
}

pub struct Digests {
    pub overall: String,
    pub idp: String,
    pub clients: Vec<ClientDigest>,
}

impl Digests {
    pub(crate) fn of(idp: String, mut clients: Vec<ClientDigest>) -> Self {
        clients.sort_by(|left, right| left.client_id.cmp(&right.client_id));
        let pairs = clients
            .iter()
            .map(|client| {
                Json::Object(vec![
                    ("client_id".to_owned(), Json::String(client.client_id.clone())),
                    ("digest".to_owned(), Json::String(client.digest.clone())),
                ])
            })
            .collect();
        let overall = digest(&Json::Object(vec![
            ("version".to_owned(), Json::Integer(VERSION)),
            ("idp".to_owned(), Json::String(idp.clone())),
            ("clients".to_owned(), Json::Array(pairs)),
        ]));
        Self { overall, idp, clients }
    }
}

pub(crate) fn digest(value: &Json) -> String {
    let mut text = String::new();
    write_canonical(value, &mut text);
    Sha256::digest(text.as_bytes()).iter().map(|byte| format!("{byte:02x}")).collect()
}

// RFC 8785 for the values of a valid declaration, which has no number but an integer.
fn write_canonical(value: &Json, out: &mut String) {
    match value {
        Json::Null | Json::OtherNumber => out.push_str("null"),
        Json::Bool(value) => out.push_str(if *value { "true" } else { "false" }),
        Json::Integer(value) => out.push_str(&value.to_string()),
        Json::String(text) => write_string(text, out),
        Json::Array(items) => {
            out.push('[');
            for (index, item) in items.iter().enumerate() {
                if index > 0 {
                    out.push(',');
                }
                write_canonical(item, out);
            }
            out.push(']');
        }
        Json::Object(members) => {
            let mut sorted: Vec<_> = members.iter().collect();
            sorted.sort_by(|(left, _), (right, _)| left.encode_utf16().cmp(right.encode_utf16()));
            out.push('{');
            for (index, (name, member)) in sorted.into_iter().enumerate() {
                if index > 0 {
                    out.push(',');
                }
                write_string(name, out);
                out.push(':');
                write_canonical(member, out);
            }
            out.push('}');
        }
    }
}

// The escapes of serde_json are those of RFC 8785 section 3.2.2.2.
fn write_string(text: &str, out: &mut String) {
    out.push_str(&serde_json::Value::from(text).to_string());
}

#[cfg(test)]
mod tests {
    use super::{ClientDigest, Digests, digest, write_canonical};
    use crate::json;

    const MESSY: &str = r#"{ "b": ["x", 1],  "a": "\u20ac\"\\\n\u000F\/\u007f", "c": true }"#;

    #[test]
    fn writes_the_canonical_form() {
        let document = json::parse(MESSY.as_bytes()).ok().unwrap();
        let mut text = String::new();
        write_canonical(&document.value, &mut text);
        assert_eq!(text, "{\"a\":\"€\\\"\\\\\\n\\u000f/\u{7f}\",\"b\":[\"x\",1],\"c\":true}");
        assert_eq!(
            digest(&document.value),
            "ec2cdb3518e2c6722c3ccccd87990333d7b6cf72788baaed644a87ded3ab72f6"
        );
    }

    #[test]
    fn the_order_of_the_clients_does_not_matter() {
        let client = |client_id: &str, digest: &str| ClientDigest {
            client_id: client_id.to_owned(),
            digest: digest.to_owned(),
        };
        let expected = "10bb1dc1cd0c4939a6f04b605c44ca0e85e13bd99b021fa68849465c94250102";
        for clients in [
            vec![client("a", "11"), client("b", "22")],
            vec![client("b", "22"), client("a", "11")],
        ] {
            assert_eq!(Digests::of("aa".to_owned(), clients).overall, expected);
        }
    }
}
