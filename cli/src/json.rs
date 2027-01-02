use std::collections::BTreeSet;
use std::fmt;

use serde::de::{Deserialize, Deserializer, MapAccess, SeqAccess, Visitor};

pub enum Json {
    Null,
    Bool(bool),
    Integer(u64),
    OtherNumber,
    String(String),
    Array(Vec<Json>),
    Object(Vec<(String, Json)>),
}

pub struct Document {
    pub value: Json,
    pub duplicates: Vec<String>,
}

pub struct SyntaxError {
    pub line: usize,
    pub column: usize,
}

pub fn parse(bytes: &[u8]) -> Result<Document, SyntaxError> {
    // The message of a serde_json error can quote the input, so only the position is kept.
    let value: Json = serde_json::from_slice(bytes)
        .map_err(|error| SyntaxError { line: error.line(), column: error.column() })?;
    let mut duplicates = Vec::new();
    collect_duplicates(&value, "", &mut duplicates);
    Ok(Document { value, duplicates })
}

fn collect_duplicates(value: &Json, location: &str, found: &mut Vec<String>) {
    match value {
        Json::Array(items) => {
            for (index, item) in items.iter().enumerate() {
                collect_duplicates(item, &format!("{location}[{index}]"), found);
            }
        }
        Json::Object(members) => {
            let mut seen = BTreeSet::new();
            for (name, member) in members {
                let escaped = name.escape_debug().to_string();
                let path = if location.is_empty() {
                    escaped
                } else {
                    format!("{location}.{escaped}")
                };
                if !seen.insert(name.as_str()) {
                    found.push(path.clone());
                }
                collect_duplicates(member, &path, found);
            }
        }
        _ => {}
    }
}

impl<'de> Deserialize<'de> for Json {
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        deserializer.deserialize_any(JsonVisitor)
    }
}

// serde_json::Value keeps only the last of two members with one name, so it cannot be used.
struct JsonVisitor;

impl<'de> Visitor<'de> for JsonVisitor {
    type Value = Json;

    fn expecting(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("a JSON value")
    }

    fn visit_unit<E>(self) -> Result<Json, E> {
        Ok(Json::Null)
    }

    fn visit_bool<E>(self, value: bool) -> Result<Json, E> {
        Ok(Json::Bool(value))
    }

    fn visit_u64<E>(self, value: u64) -> Result<Json, E> {
        Ok(Json::Integer(value))
    }

    fn visit_i64<E>(self, value: i64) -> Result<Json, E> {
        Ok(u64::try_from(value).map_or(Json::OtherNumber, Json::Integer))
    }

    fn visit_f64<E>(self, _: f64) -> Result<Json, E> {
        Ok(Json::OtherNumber)
    }

    fn visit_str<E>(self, value: &str) -> Result<Json, E> {
        Ok(Json::String(value.to_owned()))
    }

    fn visit_string<E>(self, value: String) -> Result<Json, E> {
        Ok(Json::String(value))
    }

    fn visit_seq<A: SeqAccess<'de>>(self, mut sequence: A) -> Result<Json, A::Error> {
        let mut items = Vec::new();
        while let Some(item) = sequence.next_element()? {
            items.push(item);
        }
        Ok(Json::Array(items))
    }

    fn visit_map<A: MapAccess<'de>>(self, mut map: A) -> Result<Json, A::Error> {
        let mut members = Vec::new();
        while let Some(member) = map.next_entry::<String, Json>()? {
            members.push(member);
        }
        Ok(Json::Object(members))
    }
}

#[cfg(test)]
mod tests {
    use super::{Json, parse};

    #[test]
    fn finds_duplicate_member_names_at_every_depth() {
        let text = br#"{"a": 1, "a": 2, "b": [{"c\n": 1, "c\n": 2}]}"#;
        let found = parse(text).map(|document| document.duplicates);
        assert!(found.is_ok_and(|found| found == ["a", "b[0].c\\n"]));
    }

    #[test]
    fn keeps_only_unsigned_integers() {
        let value = |text: &str| parse(text.as_bytes()).map(|document| document.value);
        assert!(matches!(value("60"), Ok(Json::Integer(60))));
        for text in ["60.0", "6e1", "-1", "18446744073709551616"] {
            assert!(matches!(value(text), Ok(Json::OtherNumber)), "{text}");
        }
    }

    #[test]
    fn reports_the_position_of_a_syntax_error() {
        let error = parse(b"{\n  \"a\": }").err();
        assert!(error.is_some_and(|error| error.line == 2 && error.column > 0));
    }
}
