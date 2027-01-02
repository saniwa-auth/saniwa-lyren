use crate::json::Json;
use crate::uri;

const MAX_SAFE_INTEGER: u64 = 9_007_199_254_740_991;

pub struct FieldProblem {
    pub field: Option<String>,
    pub message: &'static str,
}

impl FieldProblem {
    fn at(field: &str, message: &'static str) -> Self {
        Self { field: Some(field.to_owned()), message }
    }

    fn unknown_member(name: &str) -> Self {
        Self { field: Some(name.escape_debug().to_string()), message: "unknown member" }
    }

    fn not_an_object() -> Self {
        Self { field: None, message: "the file must contain a JSON object" }
    }
}

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct ClientId(String);

impl ClientId {
    fn parse(text: &str) -> Option<Self> {
        let valid = !text.is_empty() && text.bytes().all(|byte| matches!(byte, 0x20..=0x7E));
        valid.then(|| Self(text.to_owned()))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[derive(PartialEq, Eq)]
pub struct RedirectUri(String);

impl RedirectUri {
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[derive(PartialEq, Eq)]
pub struct PostLogoutRedirectUri(String);

impl PostLogoutRedirectUri {
    fn parse(text: &str) -> Option<Self> {
        uri::parse(text).map(|_| Self(text.to_owned()))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

#[derive(Clone, PartialEq, Eq, PartialOrd, Ord)]
pub struct SecretRef(String);

impl SecretRef {
    pub fn as_str(&self) -> &str {
        &self.0
    }

    fn parse(text: &str) -> Option<Self> {
        let mut bytes = text.bytes();
        let valid = text.len() <= 64
            && bytes.next().is_some_and(|byte| byte.is_ascii_uppercase())
            && bytes.all(|byte| byte.is_ascii_uppercase() || byte.is_ascii_digit() || byte == b'_');
        valid.then(|| Self(text.to_owned()))
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum ClientKind {
    Confidential,
    Public,
}

impl ClientKind {
    fn parse(text: &str) -> Option<Self> {
        match text {
            "confidential" => Some(Self::Confidential),
            "public" => Some(Self::Public),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum ApplicationType {
    Web,
    Native,
}

impl ApplicationType {
    fn parse(text: &str) -> Option<Self> {
        match text {
            "web" => Some(Self::Web),
            "native" => Some(Self::Native),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum OauthVersion {
    V20,
    V21,
}

impl OauthVersion {
    fn parse(text: &str) -> Option<Self> {
        match text {
            "2.0" => Some(Self::V20),
            "2.1" => Some(Self::V21),
            _ => None,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq)]
pub enum AuthMethod {
    ClientSecretBasic,
    ClientSecretPost,
    ClientSecretJwt,
    PrivateKeyJwt,
    TlsClientAuth,
    SelfSignedTlsClientAuth,
    NoAuthentication,
}

impl AuthMethod {
    fn parse(text: &str) -> Option<Self> {
        match text {
            "client_secret_basic" => Some(Self::ClientSecretBasic),
            "client_secret_post" => Some(Self::ClientSecretPost),
            "client_secret_jwt" => Some(Self::ClientSecretJwt),
            "private_key_jwt" => Some(Self::PrivateKeyJwt),
            "tls_client_auth" => Some(Self::TlsClientAuth),
            "self_signed_tls_client_auth" => Some(Self::SelfSignedTlsClientAuth),
            "none" => Some(Self::NoAuthentication),
            _ => None,
        }
    }

    fn uses_client_secret(self) -> bool {
        matches!(self, Self::ClientSecretBasic | Self::ClientSecretPost | Self::ClientSecretJwt)
    }
}

pub struct ClientDeclaration {
    client_id: ClientId,
    client_kind: ClientKind,
    application_type: ApplicationType,
    oauth_version: OauthVersion,
    token_endpoint_auth_method: AuthMethod,
    client_secret_refs: Vec<SecretRef>,
    redirect_uris: Vec<RedirectUri>,
    post_logout_redirect_uris: Vec<PostLogoutRedirectUri>,
    allow_pkce_omission: bool,
}

impl ClientDeclaration {
    pub fn client_id(&self) -> &ClientId {
        &self.client_id
    }

    pub fn client_kind(&self) -> ClientKind {
        self.client_kind
    }

    pub fn application_type(&self) -> ApplicationType {
        self.application_type
    }

    pub fn oauth_version(&self) -> OauthVersion {
        self.oauth_version
    }

    pub fn token_endpoint_auth_method(&self) -> AuthMethod {
        self.token_endpoint_auth_method
    }

    pub fn client_secret_refs(&self) -> &[SecretRef] {
        &self.client_secret_refs
    }

    pub fn redirect_uris(&self) -> &[RedirectUri] {
        &self.redirect_uris
    }

    pub fn post_logout_redirect_uris(&self) -> &[PostLogoutRedirectUri] {
        &self.post_logout_redirect_uris
    }

    pub fn allows_pkce_omission(&self) -> bool {
        self.allow_pkce_omission
    }
}

#[derive(Clone, PartialEq, Eq, Debug)]
pub struct Issuer(String);

impl Issuer {
    fn parse(text: &str) -> Option<Self> {
        let has_no_path = text
            .strip_prefix("https://")
            .is_some_and(|rest| !rest.contains(['/', '?', '#']));
        (has_no_path && uri::parse(text).is_some()).then(|| Self(text.to_owned()))
    }

    pub fn as_str(&self) -> &str {
        &self.0
    }
}

pub struct IdpDeclaration {
    issuer: Issuer,
    allowed_oauth_versions: Vec<OauthVersion>,
}

impl IdpDeclaration {
    pub fn issuer(&self) -> &Issuer {
        &self.issuer
    }

    pub fn allows(&self, version: OauthVersion) -> bool {
        self.allowed_oauth_versions.contains(&version)
    }
}

pub struct ClientReading {
    // Present even when the declaration is invalid, so that a duplicate is still reported.
    pub client_id: Option<ClientId>,
    pub declaration: Result<ClientDeclaration, Vec<FieldProblem>>,
}

pub fn read_client(document: &Json) -> ClientReading {
    let Json::Object(members) = document else {
        return ClientReading {
            client_id: None,
            declaration: Err(vec![FieldProblem::not_an_object()]),
        };
    };
    let mut problems = Vec::new();
    let mut client_id = None;
    let mut client_kind = None;
    let mut application_type = None;
    let mut oauth_version = None;
    let mut method = None;
    let mut client_secret_refs = Vec::new();
    let mut redirect_uris = Vec::new();
    let mut post_logout_redirect_uris = Vec::new();
    let mut allow_pkce_omission = false;

    for (name, value) in members {
        match name.as_str() {
            "$schema" | "change_reason" => {
                read_string(value, name, |_| Some(()), "must be a string", &mut problems);
            }
            "client_id" => {
                client_id = read_string(
                    value,
                    name,
                    ClientId::parse,
                    "must be a string of 1 or more printable ASCII characters",
                    &mut problems,
                );
            }
            "client_kind" => {
                client_kind = read_string(
                    value,
                    name,
                    ClientKind::parse,
                    "must be confidential or public",
                    &mut problems,
                );
            }
            "application_type" => {
                application_type = read_string(
                    value,
                    name,
                    ApplicationType::parse,
                    "must be web or native",
                    &mut problems,
                );
            }
            "oauth_version" => {
                oauth_version = read_string(
                    value,
                    name,
                    OauthVersion::parse,
                    "must be the string 2.0 or 2.1",
                    &mut problems,
                );
            }
            "token_endpoint_auth_method" => {
                method = read_string(
                    value,
                    name,
                    AuthMethod::parse,
                    "must be a token endpoint authentication method",
                    &mut problems,
                );
            }
            "client_secret_refs" => {
                client_secret_refs = read_list(
                    value,
                    name,
                    SecretRef::parse,
                    "must be a name of at most 64 capital letters, digits and underscores \
                     that starts with a letter",
                    &mut problems,
                );
                require_one_or_two(value, name, "must contain 1 or 2 names", &mut problems);
            }
            "redirect_uris" => {
                redirect_uris = read_list(
                    value,
                    name,
                    |text| Some(RedirectUri(text.to_owned())),
                    "must be a string",
                    &mut problems,
                );
            }
            "post_logout_redirect_uris" => {
                post_logout_redirect_uris = read_list(
                    value,
                    name,
                    PostLogoutRedirectUri::parse,
                    "must be a valid absolute URI",
                    &mut problems,
                );
            }
            "allow_pkce_omission" => match value {
                Json::Bool(allowed) => allow_pkce_omission = *allowed,
                _ => problems.push(FieldProblem::at(name, "must be true or false")),
            },
            "client_secret" => problems.push(FieldProblem::at(
                name,
                "a declaration must not contain the secret: remove it, replace the secret \
                 because it may have leaked, and declare a name in client_secret_refs",
            )),
            _ => problems.push(FieldProblem::unknown_member(name)),
        }
    }

    require_members(
        members,
        &[
            "client_id",
            "client_kind",
            "application_type",
            "oauth_version",
            "token_endpoint_auth_method",
            "redirect_uris",
        ],
        &mut problems,
    );
    if let Some(method) = method {
        match (method.uses_client_secret(), has_member(members, "client_secret_refs")) {
            (true, false) => problems.push(FieldProblem::at(
                "client_secret_refs",
                "is required for this authentication method",
            )),
            (false, true) => problems.push(FieldProblem::at(
                "client_secret_refs",
                "is allowed only for a client_secret_ authentication method",
            )),
            (true, true) | (false, false) => {}
        }
    }

    let declaration = match (client_id.clone(), client_kind, application_type, oauth_version, method)
    {
        (
            Some(client_id),
            Some(client_kind),
            Some(application_type),
            Some(oauth_version),
            Some(token_endpoint_auth_method),
        ) if problems.is_empty() => Ok(ClientDeclaration {
            client_id,
            client_kind,
            application_type,
            oauth_version,
            token_endpoint_auth_method,
            client_secret_refs,
            redirect_uris,
            post_logout_redirect_uris,
            allow_pkce_omission,
        }),
        _ => Err(problems),
    };
    ClientReading { client_id, declaration }
}

pub fn read_idp(document: &Json) -> Result<IdpDeclaration, Vec<FieldProblem>> {
    let Json::Object(members) = document else {
        return Err(vec![FieldProblem::not_an_object()]);
    };
    let mut problems = Vec::new();
    let mut issuer = None;
    let mut allowed_oauth_versions = Vec::new();

    for (name, value) in members {
        match name.as_str() {
            "$schema" => {
                read_string(value, name, |_| Some(()), "must be a string", &mut problems);
            }
            "issuer" => {
                issuer = read_string(
                    value,
                    name,
                    Issuer::parse,
                    "must be a valid URI that starts with https:// and has no path, query or fragment",
                    &mut problems,
                );
            }
            "allowed_oauth_versions" => {
                allowed_oauth_versions = read_list(
                    value,
                    name,
                    OauthVersion::parse,
                    "must be the string 2.0 or 2.1",
                    &mut problems,
                );
                require_one_or_two(value, name, "must contain 1 or 2 versions", &mut problems);
            }
            "authorization_code_lifetime_seconds"
            | "access_token_lifetime_seconds"
            | "id_token_lifetime_seconds"
            | "session_idle_lifetime_seconds"
            | "session_lifetime_seconds" => {
                if !matches!(value, Json::Integer(1..=MAX_SAFE_INTEGER)) {
                    problems.push(FieldProblem::at(
                        name,
                        "must be an integer from 1 to 9007199254740991 without a fraction",
                    ));
                }
            }
            _ => problems.push(FieldProblem::unknown_member(name)),
        }
    }

    require_members(
        members,
        &[
            "issuer",
            "allowed_oauth_versions",
            "authorization_code_lifetime_seconds",
            "access_token_lifetime_seconds",
            "id_token_lifetime_seconds",
            "session_idle_lifetime_seconds",
            "session_lifetime_seconds",
        ],
        &mut problems,
    );
    match issuer {
        Some(issuer) if problems.is_empty() => {
            Ok(IdpDeclaration { issuer, allowed_oauth_versions })
        }
        _ => Err(problems),
    }
}

fn has_member(members: &[(String, Json)], name: &str) -> bool {
    members.iter().any(|(member, _)| member == name)
}

fn require_members(
    members: &[(String, Json)],
    required: &[&str],
    problems: &mut Vec<FieldProblem>,
) {
    for name in required {
        if !has_member(members, name) {
            problems.push(FieldProblem::at(name, "the required member is missing"));
        }
    }
}

fn require_one_or_two(
    value: &Json,
    field: &str,
    message: &'static str,
    problems: &mut Vec<FieldProblem>,
) {
    if let Json::Array(items) = value
        && !(1..=2).contains(&items.len())
    {
        problems.push(FieldProblem::at(field, message));
    }
}

fn read_string<T>(
    value: &Json,
    field: &str,
    parse: impl FnOnce(&str) -> Option<T>,
    message: &'static str,
    problems: &mut Vec<FieldProblem>,
) -> Option<T> {
    let parsed = match value {
        Json::String(text) => parse(text),
        _ => None,
    };
    if parsed.is_none() {
        problems.push(FieldProblem::at(field, message));
    }
    parsed
}

fn read_list<T: PartialEq>(
    value: &Json,
    field: &str,
    parse: impl Fn(&str) -> Option<T>,
    message: &'static str,
    problems: &mut Vec<FieldProblem>,
) -> Vec<T> {
    let mut items = Vec::new();
    let Json::Array(elements) = value else {
        problems.push(FieldProblem::at(field, "must be an array"));
        return items;
    };
    for (index, element) in elements.iter().enumerate() {
        let location = format!("{field}[{index}]");
        match read_string(element, &location, &parse, message, problems) {
            Some(item) if items.contains(&item) => {
                problems.push(FieldProblem::at(&location, "repeats an earlier value"));
            }
            Some(item) => items.push(item),
            None => {}
        }
    }
    items
}
