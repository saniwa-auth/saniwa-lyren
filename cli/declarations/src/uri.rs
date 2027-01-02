use std::net::{Ipv4Addr, Ipv6Addr};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Scheme {
    Https,
    Http,
    WithPeriod,
    WithoutPeriod,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Host {
    LoopbackAddress,
    LocalhostName,
    Other,
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct UriParts {
    pub scheme: Scheme,
    pub host: Host,
    pub has_fragment: bool,
    pub has_wildcard: bool,
}

pub fn parse(text: &str) -> Option<UriParts> {
    let (rest, fragment) = split_off(text, '#');
    let (rest, query) = split_off(rest, '?');
    let (scheme, hier_part) = rest.split_once(':')?;
    if !is_scheme(scheme)
        || !query.is_none_or(is_query_or_fragment)
        || !fragment.is_none_or(is_query_or_fragment)
    {
        return None;
    }

    let (authority, path) = match hier_part.strip_prefix("//") {
        Some(after) => {
            let (authority, path) = after.split_at(after.find('/').unwrap_or(after.len()));
            (Some(authority), path)
        }
        None => (None, hier_part),
    };
    if !is_encoded(path, |byte| is_pchar(byte) || byte == b'/') {
        return None;
    }
    let host = match authority {
        Some(authority) => Some(host_of(authority)?),
        None => None,
    };

    let scheme = classify_scheme(scheme);
    // RFC 9110 sections 4.2.1 and 4.2.2 make a host mandatory for these two schemes.
    if matches!(scheme, Scheme::Https | Scheme::Http) && host.is_none_or(str::is_empty) {
        return None;
    }

    Some(UriParts {
        scheme,
        host: host.map_or(Host::Other, classify_host),
        has_fragment: fragment.is_some(),
        has_wildcard: text.contains('*'),
    })
}

fn split_off(text: &str, delimiter: char) -> (&str, Option<&str>) {
    match text.split_once(delimiter) {
        Some((head, tail)) => (head, Some(tail)),
        None => (text, None),
    }
}

fn host_of(authority: &str) -> Option<&str> {
    let (userinfo, rest) = authority.split_once('@').unwrap_or(("", authority));
    if !is_encoded(userinfo, |byte| is_unreserved(byte) || is_sub_delim(byte) || byte == b':') {
        return None;
    }
    let (host, port) = match rest.strip_prefix('[') {
        Some(literal) => {
            let (address, after) = literal.split_once(']')?;
            if address.parse::<Ipv6Addr>().is_err() && !is_ip_future(address) {
                return None;
            }
            let port = if after.is_empty() { "" } else { after.strip_prefix(':')? };
            (&rest[..address.len() + 2], port)
        }
        None => {
            let (name, port) = rest.split_once(':').unwrap_or((rest, ""));
            if !is_encoded(name, |byte| is_unreserved(byte) || is_sub_delim(byte)) {
                return None;
            }
            (name, port)
        }
    };
    is_port(port).then_some(host)
}

fn classify_scheme(scheme: &str) -> Scheme {
    if scheme.eq_ignore_ascii_case("https") {
        Scheme::Https
    } else if scheme.eq_ignore_ascii_case("http") {
        Scheme::Http
    } else if scheme.contains('.') {
        Scheme::WithPeriod
    } else {
        Scheme::WithoutPeriod
    }
}

fn classify_host(host: &str) -> Host {
    let address = host.strip_prefix('[').and_then(|literal| literal.strip_suffix(']'));
    let loopback = match address {
        Some(address) => address.parse::<Ipv6Addr>().is_ok_and(|address| address.is_loopback()),
        None => host.parse::<Ipv4Addr>().is_ok_and(|address| address.is_loopback()),
    };
    if loopback {
        Host::LoopbackAddress
    } else if host.eq_ignore_ascii_case("localhost") {
        Host::LocalhostName
    } else {
        Host::Other
    }
}

fn is_scheme(scheme: &str) -> bool {
    let mut bytes = scheme.bytes();
    bytes.next().is_some_and(|byte| byte.is_ascii_alphabetic())
        && bytes.all(|byte| byte.is_ascii_alphanumeric() || b"+-.".contains(&byte))
}

fn is_ip_future(address: &str) -> bool {
    let Some((version, tail)) =
        address.strip_prefix(['v', 'V']).and_then(|after| after.split_once('.'))
    else {
        return false;
    };
    !version.is_empty()
        && version.bytes().all(|byte| byte.is_ascii_hexdigit())
        && !tail.is_empty()
        && tail.bytes().all(|byte| is_unreserved(byte) || is_sub_delim(byte) || byte == b':')
}

fn is_port(port: &str) -> bool {
    port.is_empty() || (port.bytes().all(|byte| byte.is_ascii_digit()) && port.parse::<u16>().is_ok())
}

fn is_query_or_fragment(text: &str) -> bool {
    is_encoded(text, |byte| is_pchar(byte) || byte == b'/' || byte == b'?')
}

fn is_encoded(text: &str, allowed: impl Fn(u8) -> bool) -> bool {
    let mut bytes = text.bytes();
    while let Some(byte) = bytes.next() {
        let valid = if byte == b'%' {
            bytes.next().is_some_and(|digit| digit.is_ascii_hexdigit())
                && bytes.next().is_some_and(|digit| digit.is_ascii_hexdigit())
        } else {
            allowed(byte)
        };
        if !valid {
            return false;
        }
    }
    true
}

fn is_pchar(byte: u8) -> bool {
    is_unreserved(byte) || is_sub_delim(byte) || byte == b':' || byte == b'@'
}

fn is_unreserved(byte: u8) -> bool {
    byte.is_ascii_alphanumeric() || b"-._~".contains(&byte)
}

fn is_sub_delim(byte: u8) -> bool {
    b"!$&'()*+,;=".contains(&byte)
}

#[cfg(test)]
mod tests {
    use serde_json::{Value, json};

    use super::{Host, Scheme, UriParts, parse};

    fn described(parts: Option<UriParts>) -> Value {
        let Some(parts) = parts else {
            return json!("relative_uri");
        };
        let scheme = match parts.scheme {
            Scheme::Https => "https_scheme",
            Scheme::Http => "http_scheme",
            Scheme::WithPeriod => "scheme_with_period",
            Scheme::WithoutPeriod => "scheme_without_period",
        };
        let host = match parts.host {
            Host::LoopbackAddress => "loopback_address",
            Host::LocalhostName => "localhost_name",
            Host::Other => "other_host",
        };
        let fragment = if parts.has_fragment { "with_fragment" } else { "without_fragment" };
        let wildcard = if parts.has_wildcard { "with_wildcard" } else { "without_wildcard" };
        json!({"scheme": scheme, "host": host, "fragment": fragment, "wildcard": wildcard})
    }

    #[test]
    fn classifies_every_uri_of_the_shared_table() {
        let table: Value = serde_json::from_str(include_str!(concat!(
            env!("CARGO_MANIFEST_DIR"),
            "/../../declarations/testdata/uris.json"
        )))
        .unwrap();
        let rows = table.as_array().unwrap();
        assert!(!rows.is_empty());
        for row in rows {
            let uri = row["uri"].as_str().unwrap();
            assert_eq!(described(parse(uri)), row["expected"], "{uri:?}");
        }
    }
}
