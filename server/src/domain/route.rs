pub struct RequestMethod<'a>(&'a str);

impl<'a> RequestMethod<'a> {
    pub fn new(text: &'a str) -> Self {
        Self(text)
    }
}

pub struct RequestPath<'a>(&'a str);

impl<'a> RequestPath<'a> {
    pub fn new(text: &'a str) -> Self {
        Self(text)
    }
}

pub struct ContentLengthField<'a>(&'a [u8]);

impl<'a> ContentLengthField<'a> {
    pub fn new(bytes: &'a [u8]) -> Self {
        Self(bytes)
    }

    fn is_zero(&self) -> bool {
        std::str::from_utf8(self.0).ok().and_then(|text| text.parse::<u64>().ok()) == Some(0)
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum TransferEncodingField {
    Absent,
    Present,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum RequestBody {
    Absent,
    Declared,
}

impl RequestBody {
    pub fn from_framing<'a>(
        transfer_encoding: TransferEncodingField,
        content_lengths: impl IntoIterator<Item = ContentLengthField<'a>>,
    ) -> Self {
        let empty = transfer_encoding == TransferEncodingField::Absent
            && content_lengths.into_iter().all(|length| length.is_zero());
        if empty { Self::Absent } else { Self::Declared }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Route {
    Jwks,
    Health,
    NotFound,
    MethodNotAllowed,
    ContentTooLarge,
}

impl Route {
    pub fn of(method: RequestMethod<'_>, path: RequestPath<'_>, body: RequestBody) -> Self {
        if body == RequestBody::Declared {
            return Self::ContentTooLarge;
        }
        let found = match path.0 {
            "/jwks" => Self::Jwks,
            "/healthz" => Self::Health,
            _ => return Self::NotFound,
        };
        if method.0 == "GET" { found } else { Self::MethodNotAllowed }
    }
}

#[cfg(test)]
mod tests {
    use super::{
        ContentLengthField, RequestBody, RequestMethod, RequestPath, Route, TransferEncodingField,
    };

    fn route(method: &str, path: &str, body: RequestBody) -> Route {
        Route::of(RequestMethod::new(method), RequestPath::new(path), body)
    }

    fn body(transfer_encoding: TransferEncodingField, lengths: &[&str]) -> RequestBody {
        let lengths = lengths.iter().map(|length| ContentLengthField::new(length.as_bytes()));
        RequestBody::from_framing(transfer_encoding, lengths)
    }

    #[test]
    fn routes_by_path_and_then_by_method() {
        for (method, path, expected) in [
            ("GET", "/jwks", Route::Jwks),
            ("GET", "/healthz", Route::Health),
            ("GET", "/", Route::NotFound),
            ("GET", "/jwks/", Route::NotFound),
            ("POST", "/unknown", Route::NotFound),
            ("POST", "/jwks", Route::MethodNotAllowed),
            ("HEAD", "/healthz", Route::MethodNotAllowed),
        ] {
            assert_eq!(route(method, path, RequestBody::Absent), expected, "{method} {path}");
        }
    }

    #[test]
    fn refuses_a_body_on_every_path() {
        for path in ["/jwks", "/unknown"] {
            assert_eq!(route("GET", path, RequestBody::Declared), Route::ContentTooLarge);
        }
    }

    #[test]
    fn finds_a_body_in_the_framing_fields() {
        use TransferEncodingField::{Absent, Present};

        assert_eq!(body(Absent, &[]), RequestBody::Absent);
        assert_eq!(body(Absent, &["0"]), RequestBody::Absent);
        assert_eq!(body(Absent, &["1"]), RequestBody::Declared);
        assert_eq!(body(Absent, &["0", "5"]), RequestBody::Declared);
        assert_eq!(body(Absent, &["x"]), RequestBody::Declared);
        assert_eq!(body(Present, &[]), RequestBody::Declared);
    }
}
