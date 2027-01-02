use saniwa_lyren_exchange as spec;

use crate::declaration::{
    ApplicationType, AuthMethod, ClientDeclaration, ClientKind, IdpDeclaration, OauthVersion,
};
use crate::uri::{self, Host, Scheme, UriParts};

type Publication = (&'static str, &'static str);

const RFC_6749: Publication = ("RFC 6749", "https://www.rfc-editor.org/rfc/rfc6749");
const RFC_8252: Publication = ("RFC 8252", "https://www.rfc-editor.org/rfc/rfc8252");
const RFC_9700: Publication = ("RFC 9700", "https://www.rfc-editor.org/rfc/rfc9700");
const OAUTH_2_1_DRAFT: Publication = (
    "OAuth 2.1 draft (draft-ietf-oauth-v2-1-18)",
    "https://www.ietf.org/archive/id/draft-ietf-oauth-v2-1-18.txt",
);

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub enum Level {
    Warned,
    Refused,
}

impl Level {
    pub fn name(self) -> &'static str {
        match self {
            Self::Warned => "warned",
            Self::Refused => "refused",
        }
    }
}

pub enum Basis {
    Standard {
        document: &'static str,
        section: &'static str,
        strength: &'static str,
        requirement: Option<&'static str>,
        url: &'static str,
    },
    ProjectDecision {
        reason: &'static str,
    },
    Unsupported,
    Configuration,
}

pub struct Finding {
    pub rule: &'static str,
    pub severity: Level,
    pub field: String,
    pub message: &'static str,
    pub basis: Basis,
}

pub struct Disagreement;

struct Reason {
    rule: &'static str,
    message: &'static str,
    basis: Basis,
}

pub fn judge(
    client: &ClientDeclaration,
    idp: Option<&IdpDeclaration>,
) -> Result<Vec<Finding>, Disagreement> {
    let declared = spec::ClientDeclaration {
        kind: client_kind(client.client_kind()),
        application: application_type(client.application_type()),
        version: oauth_version(client.oauth_version()),
        pkce: if client.allows_pkce_omission() {
            spec::PkcePolicy::PkceOptional
        } else {
            spec::PkcePolicy::PkceRequired
        },
        method: authentication_method(client.token_endpoint_auth_method()),
        redirects: if client.redirect_uris().is_empty() {
            spec::RedirectCount::NoRedirectUris
        } else {
            spec::RedirectCount::SomeRedirectUris
        },
    };
    let uris: Vec<spec::DeclaredUri> = client
        .redirect_uris()
        .iter()
        .map(|redirect_uri| declared_uri(uri::parse(redirect_uri.as_str())))
        .collect();
    let post_logout_uris: Vec<spec::DeclaredUri> = client
        .post_logout_redirect_uris()
        .iter()
        .map(|redirect_uri| declared_uri(uri::parse(redirect_uri.as_str())))
        .collect();
    let judged = uris.iter().fold(spec::judge_client(&declared), |severity, uri| {
        spec::judge_uri(&severity, &declared.application, uri)
    });
    let judged = post_logout_uris.iter().fold(judged, |severity, uri| {
        spec::judge_post_logout_uri(&severity, &declared.application, uri)
    });

    let mut findings = Vec::new();
    let method = spec::check_method(&declared.kind, &declared.application, &declared.method);
    add(
        &mut findings,
        &spec::method_severity(&method),
        "token_endpoint_auth_method".to_owned(),
        method_reason(&method),
    );
    add(
        &mut findings,
        &spec::count_severity(&declared.redirects),
        "redirect_uris".to_owned(),
        Some(Reason {
            rule: "no_redirect_uris",
            message: "no redirect URI is declared",
            basis: registration_basis(client.client_kind(), client.oauth_version()),
        }),
    );
    for (index, uri) in uris.iter().enumerate() {
        let check = spec::check_uri(&declared.application, uri);
        add(
            &mut findings,
            &spec::uri_severity(&check),
            format!("redirect_uris[{index}]"),
            uri_reason(&check, uri),
        );
    }
    for (index, uri) in post_logout_uris.iter().enumerate() {
        let check = spec::check_post_logout_uri(&declared.application, uri);
        add(
            &mut findings,
            &spec::uri_severity(&check),
            format!("post_logout_redirect_uris[{index}]"),
            post_logout_uri_reason(&check),
        );
    }
    let pkce = spec::check_pkce(&declared.version, &declared.kind, &declared.pkce);
    add(
        &mut findings,
        &spec::pkce_severity(&pkce),
        "allow_pkce_omission".to_owned(),
        pkce_reason(&pkce, client.client_kind()),
    );
    if !agrees(&findings, &judged) {
        return Err(Disagreement);
    }

    // The two refusals below are not rules of spec/, and their basis says so.
    if !matches!(
        client.token_endpoint_auth_method(),
        AuthMethod::ClientSecretBasic | AuthMethod::NoAuthentication
    ) {
        findings.push(Finding {
            rule: "unsupported_authentication_method",
            severity: Level::Refused,
            field: "token_endpoint_auth_method".to_owned(),
            message: "this project does not implement this authentication method",
            basis: Basis::Unsupported,
        });
    }
    if idp.is_some_and(|idp| !idp.allows(client.oauth_version())) {
        findings.push(Finding {
            rule: "oauth_version_not_allowed",
            severity: Level::Refused,
            field: "oauth_version".to_owned(),
            message: "the IdP file does not allow this OAuth version",
            basis: Basis::Configuration,
        });
    }
    Ok(findings)
}

fn add(
    findings: &mut Vec<Finding>,
    severity: &spec::Severity,
    field: String,
    reason: Option<Reason>,
) {
    if let (Some(severity), Some(reason)) = (level(severity), reason) {
        findings.push(Finding {
            rule: reason.rule,
            severity,
            field,
            message: reason.message,
            basis: reason.basis,
        });
    }
}

fn level(severity: &spec::Severity) -> Option<Level> {
    match severity {
        spec::Severity::NothingFound => None,
        spec::Severity::Warned => Some(Level::Warned),
        spec::Severity::Refused => Some(Level::Refused),
    }
}

fn agrees(findings: &[Finding], judged: &spec::Severity) -> bool {
    findings.iter().map(|finding| finding.severity).max() == level(judged)
}

fn client_kind(kind: ClientKind) -> spec::ClientKind {
    match kind {
        ClientKind::Confidential => spec::ClientKind::Confidential,
        ClientKind::Public => spec::ClientKind::Public,
    }
}

fn application_type(application: ApplicationType) -> spec::ApplicationType {
    match application {
        ApplicationType::Web => spec::ApplicationType::WebApplication,
        ApplicationType::Native => spec::ApplicationType::NativeApplication,
    }
}

fn oauth_version(version: OauthVersion) -> spec::OauthVersion {
    match version {
        OauthVersion::V20 => spec::OauthVersion::Oauth20,
        OauthVersion::V21 => spec::OauthVersion::Oauth21,
    }
}

fn authentication_method(method: AuthMethod) -> spec::AuthenticationMethod {
    match method {
        AuthMethod::ClientSecretBasic
        | AuthMethod::ClientSecretPost
        | AuthMethod::ClientSecretJwt => spec::AuthenticationMethod::ClientSecret,
        AuthMethod::PrivateKeyJwt
        | AuthMethod::TlsClientAuth
        | AuthMethod::SelfSignedTlsClientAuth => spec::AuthenticationMethod::ClientKey,
        AuthMethod::NoAuthentication => spec::AuthenticationMethod::NoClientAuthentication,
    }
}

fn declared_uri(parts: Option<UriParts>) -> spec::DeclaredUri {
    let Some(parts) = parts else {
        return spec::DeclaredUri::RelativeUri;
    };
    spec::DeclaredUri::AbsoluteUri(spec::UriParts {
        scheme: match parts.scheme {
            Scheme::Https => spec::UriScheme::HttpsScheme,
            Scheme::Http => spec::UriScheme::HttpScheme,
            Scheme::WithPeriod => spec::UriScheme::SchemeWithPeriod,
            Scheme::WithoutPeriod => spec::UriScheme::SchemeWithoutPeriod,
        },
        host: match parts.host {
            Host::LoopbackAddress => spec::UriHost::LoopbackAddress,
            Host::LocalhostName => spec::UriHost::LocalhostName,
            Host::Other => spec::UriHost::OtherHost,
        },
        fragment: if parts.has_fragment {
            spec::FragmentPresence::WithFragment
        } else {
            spec::FragmentPresence::WithoutFragment
        },
        wildcard: if parts.has_wildcard {
            spec::WildcardPresence::WithWildcard
        } else {
            spec::WildcardPresence::WithoutWildcard
        },
    })
}

fn standard(
    (document, url): Publication,
    section: &'static str,
    strength: &'static str,
    requirement: Option<&'static str>,
) -> Basis {
    Basis::Standard { document, section, strength, requirement, url }
}

fn registration_basis(kind: ClientKind, version: OauthVersion) -> Basis {
    match (kind, version) {
        (ClientKind::Public, _) => standard(RFC_6749, "3.1.2.2", "MUST", None),
        (ClientKind::Confidential, OauthVersion::V21) => {
            standard(OAUTH_2_1_DRAFT, "2.3.1", "MUST", None)
        }
        (ClientKind::Confidential, OauthVersion::V20) => Basis::ProjectDecision {
            reason: "a redirect is allowed only to a registered URI, although RFC 6749 \
                     section 3.1.2.2 requires the registration for this client only with SHOULD",
        },
    }
}

fn localhost_basis(uri: &spec::DeclaredUri) -> Basis {
    match uri {
        spec::DeclaredUri::AbsoluteUri(spec::UriParts {
            scheme: spec::UriScheme::HttpScheme, ..
        }) => standard(RFC_8252, "8.3", "NOT RECOMMENDED", None),
        _ => Basis::ProjectDecision {
            reason: "RFC 8252 section 8.3 discourages localhost in an http redirect URI, and \
                     these rules also warn about it in an https redirect URI",
        },
    }
}

fn uri_reason(check: &spec::UriCheck, uri: &spec::DeclaredUri) -> Option<Reason> {
    let (rule, message, basis) = match check {
        spec::UriCheck::UriAccepted => return None,
        spec::UriCheck::UriNotAbsolute => (
            "uri_not_absolute",
            "the redirect URI is not a valid absolute URI",
            standard(RFC_6749, "3.1.2", "MUST", None),
        ),
        spec::UriCheck::FragmentRefused => (
            "fragment_refused",
            "the redirect URI must not contain a fragment",
            standard(RFC_6749, "3.1.2", "MUST NOT", None),
        ),
        spec::UriCheck::WildcardRefused => (
            "wildcard_refused",
            "the redirect URI must not contain a wildcard",
            Basis::ProjectDecision {
                reason: "redirect URIs are compared exactly (RFC 9700 section 2.1), \
                         so a wildcard would never match",
            },
        ),
        spec::UriCheck::HttpRefused => (
            "http_refused",
            "http is allowed only for a native application that uses the loopback interface",
            standard(RFC_9700, "2.6", "MUST NOT", Some("http_redirect_uri_is_not_allowed")),
        ),
        spec::UriCheck::SchemeRefused => (
            "scheme_refused",
            "a private-use URI scheme must contain a period",
            standard(
                RFC_8252,
                "8.4",
                "SHOULD",
                Some("private_use_scheme_without_period_is_rejected"),
            ),
        ),
        spec::UriCheck::PrivateSchemeDiscouraged => (
            "private_scheme_discouraged",
            "a web application should use an https redirect URI",
            Basis::ProjectDecision {
                reason: "private-use URI schemes are meant for native applications",
            },
        ),
        spec::UriCheck::LocalhostDiscouraged => (
            "localhost_discouraged",
            "use a loopback IP address instead of localhost",
            localhost_basis(uri),
        ),
    };
    Some(Reason { rule, message, basis })
}

fn post_logout_uri_reason(check: &spec::UriCheck) -> Option<Reason> {
    let (rule, message, reason) = match check {
        spec::UriCheck::UriAccepted => return None,
        spec::UriCheck::UriNotAbsolute => (
            "post_logout_uri_not_absolute",
            "the post-logout redirect URI is not a valid absolute URI",
            "a relative URI does not identify the application to return to",
        ),
        spec::UriCheck::FragmentRefused => (
            "post_logout_fragment_refused",
            "the post-logout redirect URI must not contain a fragment",
            "RP-Initiated Logout 1.0 section 2 permits port, path and query components and does \
             not mention fragments",
        ),
        spec::UriCheck::WildcardRefused => (
            "post_logout_wildcard_refused",
            "the post-logout redirect URI must not contain a wildcard",
            "RP-Initiated Logout 1.0 section 3 requires an exact match, so a wildcard would never \
             match",
        ),
        spec::UriCheck::HttpRefused => (
            "post_logout_http_refused",
            "the post-logout redirect URI must not use http",
            "RP-Initiated Logout 1.0 section 2 permits http only for a confidential client and \
             only if the OP allows it, and these rules do not allow it",
        ),
        spec::UriCheck::SchemeRefused => (
            "post_logout_scheme_refused",
            "a private-use URI scheme must contain a period",
            "a scheme without a period can be one that a browser runs or reads itself, such as \
             javascript or data",
        ),
        spec::UriCheck::PrivateSchemeDiscouraged => (
            "post_logout_private_scheme_discouraged",
            "a web application should use an https post-logout redirect URI",
            "private-use URI schemes are meant for native applications",
        ),
        spec::UriCheck::LocalhostDiscouraged => (
            "post_logout_localhost_discouraged",
            "the post-logout redirect URI should not use localhost",
            "these rules also warn about localhost in a redirect URI",
        ),
    };
    Some(Reason { rule, message, basis: Basis::ProjectDecision { reason } })
}

fn pkce_reason(check: &spec::PkceCheck, kind: ClientKind) -> Option<Reason> {
    let (rule, message, basis) = match check {
        spec::PkceCheck::PkceAccepted => return None,
        spec::PkceCheck::OmissionDiscouraged => (
            "omission_discouraged",
            "a confidential client should use PKCE",
            standard(RFC_9700, "2.1.1", "RECOMMENDED", Some("confidential_client_uses_pkce")),
        ),
        spec::PkceCheck::OmissionRefused => match kind {
            ClientKind::Public => (
                "omission_refused",
                "a declaration must not allow a public client to omit PKCE",
                Basis::ProjectDecision {
                    reason: "RFC 9700 section 2.1.1 requires public clients to use PKCE with MUST",
                },
            ),
            ClientKind::Confidential => (
                "omission_refused",
                "a declaration must not allow an OAuth 2.1 client to omit PKCE",
                Basis::ProjectDecision {
                    reason: "OAuth 2.1 draft section 4.1.2.1 requires the server to reject a \
                             request without code_challenge with MUST, and these rules do not use \
                             the exception that the draft permits",
                },
            ),
        },
    };
    Some(Reason { rule, message, basis })
}

fn method_reason(check: &spec::MethodCheck) -> Option<Reason> {
    let (rule, message, basis) = match check {
        spec::MethodCheck::MethodAccepted => return None,
        spec::MethodCheck::NativeCredentialsDiscouraged => (
            "native_credentials_discouraged",
            "register a native application as a public client, unless each installation has its own \
             credentials",
            standard(RFC_8252, "8.4", "MUST", Some("native_app_is_public_client")),
        ),
        spec::MethodCheck::SecretOfPublicClient => (
            "secret_of_public_client",
            "a public client must not authenticate with a client secret",
            Basis::ProjectDecision {
                reason: "the client could exchange a code without the credential, so the credential \
                         would not authenticate it",
            },
        ),
        spec::MethodCheck::KeyOfPublicClient => (
            "key_of_public_client",
            "a public client must not authenticate with a key or a certificate",
            Basis::ProjectDecision {
                reason: "the client could exchange a code without the credential, so the credential \
                         would not authenticate it",
            },
        ),
        spec::MethodCheck::MethodMissing => (
            "method_missing",
            "a confidential client must authenticate at the token endpoint",
            Basis::ProjectDecision {
                reason: "without an authentication method, the client could not exchange a code",
            },
        ),
    };
    Some(Reason { rule, message, basis })
}

#[cfg(test)]
mod tests {
    use saniwa_lyren_exchange as spec;

    use super::agrees;

    #[test]
    fn a_judgement_without_a_matching_reason_is_a_disagreement() {
        assert!(agrees(&[], &spec::Severity::NothingFound));
        assert!(!agrees(&[], &spec::Severity::Warned));
        assert!(!agrees(&[], &spec::Severity::Refused));
    }
}
