use std::ffi::OsStr;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use serde_json::{Value, json};

struct Scratch(PathBuf);

impl Scratch {
    fn new(name: &str) -> Self {
        let directory =
            Path::new(env!("CARGO_TARGET_TMPDIR")).join(format!("{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&directory);
        fs::create_dir_all(&directory).unwrap();
        Self(directory)
    }

    fn write(&self, name: &str, content: &str) -> PathBuf {
        let path = self.0.join(name);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, content).unwrap();
        path
    }

    fn json(&self, name: &str, value: &Value) -> PathBuf {
        self.write(name, &value.to_string())
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.0);
    }
}

struct Run {
    code: Option<i32>,
    stdout: String,
    stderr: String,
}

impl Run {
    fn report(&self) -> Value {
        serde_json::from_str(&self.stdout).unwrap()
    }
}

fn saniwa(arguments: &[&OsStr]) -> Run {
    let output = Command::new(env!("CARGO_BIN_EXE_saniwa")).args(arguments).output().unwrap();
    Run {
        code: output.status.code(),
        stdout: String::from_utf8(output.stdout).unwrap(),
        stderr: String::from_utf8(output.stderr).unwrap(),
    }
}

fn check(idp: &Path, options: &[&str], paths: &[&Path]) -> Run {
    let mut arguments: Vec<&OsStr> =
        vec![OsStr::new("check-clients"), OsStr::new("--idp"), idp.as_os_str()];
    arguments.extend(options.iter().map(OsStr::new));
    arguments.extend(paths.iter().map(|path| path.as_os_str()));
    saniwa(&arguments)
}

fn check_json(idp: &Path, paths: &[&Path]) -> Run {
    check(idp, &["--format", "json"], paths)
}

fn declarations() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("../declarations")
}

fn read(path: &Path) -> Value {
    serde_json::from_str(&fs::read_to_string(path).unwrap()).unwrap()
}

fn schema(name: &str) -> jsonschema::Validator {
    jsonschema::validator_for(&read(&declarations().join(name))).unwrap()
}

fn idp() -> Value {
    json!({
        "issuer": "https://auth.example.com",
        "allowed_oauth_versions": ["2.0", "2.1"],
        "authorization_code_lifetime_seconds": 60,
        "access_token_lifetime_seconds": 3600,
        "id_token_lifetime_seconds": 300,
        "session_idle_lifetime_seconds": 3600,
        "session_lifetime_seconds": 43200,
    })
}

fn web() -> Value {
    json!({
        "client_id": "web-app",
        "client_kind": "confidential",
        "application_type": "web",
        "oauth_version": "2.1",
        "token_endpoint_auth_method": "client_secret_basic",
        "client_secret_refs": ["WEB_APP_CLIENT_SECRET"],
        "redirect_uris": ["https://app.example.com/callback"],
    })
}

fn native() -> Value {
    json!({
        "client_id": "native-app",
        "client_kind": "public",
        "application_type": "native",
        "oauth_version": "2.1",
        "token_endpoint_auth_method": "none",
        "redirect_uris": ["com.example.app:/callback"],
    })
}

// A member whose new value is null is removed.
fn changed(mut base: Value, changes: Value) -> Value {
    let members = base.as_object_mut().unwrap();
    for (name, value) in changes.as_object().unwrap() {
        if value.is_null() {
            members.remove(name);
        } else {
            members.insert(name.clone(), value.clone());
        }
    }
    base
}

fn problem_fields(report: &Value) -> Vec<&str> {
    let problems = report["problems"].as_array().unwrap();
    problems.iter().filter_map(|problem| problem["field"].as_str()).collect()
}

fn client_ids(report: &Value) -> Vec<&str> {
    let clients = report["clients"].as_array().unwrap();
    clients.iter().filter_map(|client| client["client_id"].as_str()).collect()
}

#[test]
fn accepts_the_example_without_findings() {
    let example = declarations().join("example");
    let run = check_json(&example.join("idp.json"), &[&example.join("clients")]);
    let report = run.report();
    assert_eq!(run.code, Some(0), "{}", run.stdout);
    assert_eq!(report["format_version"], 1);
    assert_eq!(report["result"], "accepted");
    assert_eq!(report["problems"], json!([]));
    assert_eq!(client_ids(&report), ["native-app", "web-app"]);
    for client in report["clients"].as_array().unwrap() {
        assert_eq!(client["findings"], json!([]));
    }

    assert!(schema("idp.schema.json").is_valid(&read(&example.join("idp.json"))));
    let clients = schema("client.schema.json");
    for name in ["web.json", "native.json"] {
        assert!(clients.is_valid(&read(&example.join("clients").join(name))), "{name}");
    }
}

#[test]
fn the_schemas_and_the_command_agree_on_the_test_data() {
    let testdata = declarations().join("testdata");
    let example = declarations().join("example");
    let example_idp = example.join("idp.json");
    let example_client = example.join("clients/web.json");
    for (kind, schema_name) in [("clients", "client.schema.json"), ("idp", "idp.schema.json")] {
        let validator = schema(schema_name);
        for (expected, directory) in [(true, "valid"), (false, "invalid")] {
            let files: Vec<PathBuf> = fs::read_dir(testdata.join(kind).join(directory))
                .unwrap()
                .map(|entry| entry.unwrap().path())
                .collect();
            assert!(!files.is_empty());
            for file in files {
                assert_eq!(validator.is_valid(&read(&file)), expected, "schema: {file:?}");
                let run = if kind == "idp" {
                    check_json(&file, &[&example_client])
                } else {
                    check_json(&example_idp, &[&file])
                };
                let accepted = run.report()["problems"] == json!([]);
                assert_eq!(accepted, expected, "command: {file:?}\n{}", run.stdout);
            }
        }
    }
}

#[test]
fn reports_every_row_of_the_findings_table() {
    let standard = |document: &str, section: &str, strength: &str, requirement: Value| {
        let url = match document {
            "RFC 6749" => "https://www.rfc-editor.org/rfc/rfc6749",
            "RFC 8252" => "https://www.rfc-editor.org/rfc/rfc8252",
            "RFC 9700" => "https://www.rfc-editor.org/rfc/rfc9700",
            _ => "https://www.ietf.org/archive/id/draft-ietf-oauth-v2-1-18.txt",
        };
        json!({
            "kind": "standard",
            "document": document,
            "section": section,
            "strength": strength,
            "requirement": requirement,
            "url": url,
        })
    };
    let decision = |reason: &str| json!({"kind": "project_decision", "reason": reason});
    let redirect = |base: Value, uri: &str| changed(base, json!({"redirect_uris": [uri]}));
    let after_logout =
        |base: Value, uri: &str| changed(base, json!({"post_logout_redirect_uris": [uri]}));
    let without_refs = |base: Value, method: &str| {
        changed(base, json!({"token_endpoint_auth_method": method, "client_secret_refs": null}))
    };
    let with_secret = |base: Value| {
        changed(
            base,
            json!({
                "token_endpoint_auth_method": "client_secret_basic",
                "client_secret_refs": ["APP_SECRET"],
            }),
        )
    };
    let omitting = |base: Value| changed(base, json!({"allow_pkce_omission": true}));

    let rows = [
        (
            redirect(web(), "/callback"),
            "uri_not_absolute",
            "refused",
            "redirect_uris[0]",
            standard("RFC 6749", "3.1.2", "MUST", Value::Null),
        ),
        (
            redirect(web(), "https://app.example.com/callback#a"),
            "fragment_refused",
            "refused",
            "redirect_uris[0]",
            standard("RFC 6749", "3.1.2", "MUST NOT", Value::Null),
        ),
        (
            redirect(web(), "https://*.example.com/callback"),
            "wildcard_refused",
            "refused",
            "redirect_uris[0]",
            decision(
                "redirect URIs are compared exactly (RFC 9700 section 2.1), \
                 so a wildcard would never match",
            ),
        ),
        (
            redirect(web(), "http://app.example.com/callback"),
            "http_refused",
            "refused",
            "redirect_uris[0]",
            standard("RFC 9700", "2.6", "MUST NOT", json!("http_redirect_uri_is_not_allowed")),
        ),
        (
            redirect(native(), "myapp:/callback"),
            "scheme_refused",
            "refused",
            "redirect_uris[0]",
            standard(
                "RFC 8252",
                "8.4",
                "SHOULD",
                json!("private_use_scheme_without_period_is_rejected"),
            ),
        ),
        (
            redirect(native(), "http://localhost/callback"),
            "localhost_discouraged",
            "warned",
            "redirect_uris[0]",
            standard("RFC 8252", "8.3", "NOT RECOMMENDED", Value::Null),
        ),
        (
            redirect(web(), "https://localhost/callback"),
            "localhost_discouraged",
            "warned",
            "redirect_uris[0]",
            decision(
                "RFC 8252 section 8.3 discourages localhost in an http redirect URI, and these \
                 rules also warn about it in an https redirect URI",
            ),
        ),
        (
            after_logout(web(), "https://app.example.com/signed-out#a"),
            "post_logout_fragment_refused",
            "refused",
            "post_logout_redirect_uris[0]",
            decision(
                "RP-Initiated Logout 1.0 section 2 permits port, path and query components and does \
                 not mention fragments",
            ),
        ),
        (
            after_logout(web(), "https://*.example.com/signed-out"),
            "post_logout_wildcard_refused",
            "refused",
            "post_logout_redirect_uris[0]",
            decision(
                "RP-Initiated Logout 1.0 section 3 requires an exact match, so a wildcard would never \
                 match",
            ),
        ),
        (
            after_logout(web(), "http://app.example.com/signed-out"),
            "post_logout_http_refused",
            "refused",
            "post_logout_redirect_uris[0]",
            decision(
                "RP-Initiated Logout 1.0 section 2 permits http only for a confidential client and \
                 only if the OP allows it, and these rules do not allow it",
            ),
        ),
        (
            after_logout(native(), "http://127.0.0.1/signed-out"),
            "post_logout_http_refused",
            "refused",
            "post_logout_redirect_uris[0]",
            decision(
                "RP-Initiated Logout 1.0 section 2 permits http only for a confidential client and \
                 only if the OP allows it, and these rules do not allow it",
            ),
        ),
        (
            after_logout(web(), "javascript:alert(1)"),
            "post_logout_scheme_refused",
            "refused",
            "post_logout_redirect_uris[0]",
            decision(
                "a scheme without a period can be one that a browser runs or reads itself, such as \
                 javascript or data",
            ),
        ),
        (
            after_logout(web(), "data:text/html,signed-out"),
            "post_logout_scheme_refused",
            "refused",
            "post_logout_redirect_uris[0]",
            decision(
                "a scheme without a period can be one that a browser runs or reads itself, such as \
                 javascript or data",
            ),
        ),
        (
            after_logout(web(), "com.example.app:/signed-out"),
            "post_logout_private_scheme_discouraged",
            "warned",
            "post_logout_redirect_uris[0]",
            decision(
                "private-use URI schemes are meant for native applications",
            ),
        ),
        (
            after_logout(web(), "https://localhost/signed-out"),
            "post_logout_localhost_discouraged",
            "warned",
            "post_logout_redirect_uris[0]",
            decision(
                "these rules also warn about localhost in a redirect URI",
            ),
        ),
        (
            omitting(native()),
            "omission_refused",
            "refused",
            "allow_pkce_omission",
            decision("RFC 9700 section 2.1.1 requires public clients to use PKCE with MUST"),
        ),
        (
            omitting(web()),
            "omission_refused",
            "refused",
            "allow_pkce_omission",
            decision(
                "OAuth 2.1 draft section 4.1.2.1 requires the server to reject a request without \
                 code_challenge with MUST, and these rules do not use the exception that the \
                 draft permits",
            ),
        ),
        (
            omitting(changed(web(), json!({"oauth_version": "2.0"}))),
            "omission_discouraged",
            "warned",
            "allow_pkce_omission",
            standard("RFC 9700", "2.1.1", "RECOMMENDED", json!("confidential_client_uses_pkce")),
        ),
        (
            with_secret(changed(native(), json!({"client_kind": "confidential"}))),
            "native_credentials_discouraged",
            "warned",
            "token_endpoint_auth_method",
            standard("RFC 8252", "8.4", "MUST", json!("native_app_is_public_client")),
        ),
        (
            redirect(web(), "com.example.app:/callback"),
            "private_scheme_discouraged",
            "warned",
            "redirect_uris[0]",
            decision("private-use URI schemes are meant for native applications"),
        ),
        (
            changed(web(), json!({"client_kind": "public"})),
            "secret_of_public_client",
            "refused",
            "token_endpoint_auth_method",
            decision(
                "the client could exchange a code without the credential, so the credential \
                 would not authenticate it",
            ),
        ),
        (
            without_refs(web(), "none"),
            "method_missing",
            "refused",
            "token_endpoint_auth_method",
            decision(
                "without an authentication method, the client could not exchange a code",
            ),
        ),
        (
            changed(web(), json!({"redirect_uris": []})),
            "no_redirect_uris",
            "refused",
            "redirect_uris",
            standard("OAuth 2.1 draft (draft-ietf-oauth-v2-1-18)", "2.3.1", "MUST", Value::Null),
        ),
        (
            changed(native(), json!({"redirect_uris": []})),
            "no_redirect_uris",
            "refused",
            "redirect_uris",
            standard("RFC 6749", "3.1.2.2", "MUST", Value::Null),
        ),
        (
            changed(web(), json!({"oauth_version": "2.0", "redirect_uris": []})),
            "no_redirect_uris",
            "refused",
            "redirect_uris",
            decision(
                "a redirect is allowed only to a registered URI, although RFC 6749 section \
                 3.1.2.2 requires the registration for this client only with SHOULD",
            ),
        ),
        (
            without_refs(web(), "private_key_jwt"),
            "unsupported_authentication_method",
            "refused",
            "token_endpoint_auth_method",
            json!({"kind": "unsupported"}),
        ),
        (
            changed(web(), json!({"oauth_version": "2.0"})),
            "oauth_version_not_allowed",
            "refused",
            "oauth_version",
            json!({"kind": "configuration"}),
        ),
    ];

    let identifiers =
        fs::read_to_string(declarations().join("../standards/ids.lyr")).unwrap();
    let scratch = Scratch::new("findings");
    for (number, (client, rule, severity, field, basis)) in rows.into_iter().enumerate() {
        let allowed = if rule == "oauth_version_not_allowed" {
            json!({"allowed_oauth_versions": ["2.1"]})
        } else {
            json!({})
        };
        let idp_file = scratch.json(&format!("idp-{number}.json"), &changed(idp(), allowed));
        let client_file = scratch.json(&format!("client-{number}.json"), &client);
        let run = check_json(&idp_file, &[&client_file]);
        let report = run.report();
        assert_eq!(report["problems"], json!([]), "{rule}");
        let findings = report["clients"][0]["findings"].as_array().unwrap();
        assert_eq!(findings.len(), 1, "{rule}: {}", run.stdout);
        assert_eq!(findings[0]["rule"], rule);
        assert_eq!(findings[0]["severity"], severity, "{rule}");
        assert_eq!(findings[0]["field"], field, "{rule}");
        assert_eq!(findings[0]["basis"], basis, "{rule}");
        assert_eq!(report["clients"][0]["result"], severity, "{rule}");
        assert_eq!(report["result"], severity, "{rule}");
        assert_eq!(run.code, Some(i32::from(severity == "refused")), "{rule}");
        if let Some(requirement) = basis["requirement"].as_str() {
            let constructor = format!("| {requirement}");
            assert!(identifiers.lines().any(|line| line.trim() == constructor), "{requirement}");
        }
    }
}

// The method is also unsupported, so this rule never stands alone as the table requires.
#[test]
fn refuses_a_public_client_that_authenticates_with_a_key() {
    let scratch = Scratch::new("key-of-public-client");
    let idp_file = scratch.json("idp.json", &idp());
    let client = changed(native(), json!({"token_endpoint_auth_method": "private_key_jwt"}));
    let run = check_json(&idp_file, &[&scratch.json("client.json", &client)]);
    let report = run.report();
    let findings = report["clients"][0]["findings"].as_array().unwrap();
    let rules: Vec<_> = findings.iter().filter_map(|finding| finding["rule"].as_str()).collect();
    assert_eq!(rules, ["key_of_public_client", "unsupported_authentication_method"]);
    assert_eq!(findings[0]["basis"]["kind"], "project_decision");
    assert_eq!(run.code, Some(1));
}

#[test]
fn accepts_post_logout_redirect_uris_that_the_rules_permit() {
    let scratch = Scratch::new("post-logout");
    let idp_file = scratch.json("idp.json", &idp());
    for (client, uri) in [
        (web(), "https://app.example.com/signed-out?from=idp"),
        (native(), "com.example.app:/signed-out"),
    ] {
        let client = changed(client, json!({"post_logout_redirect_uris": [uri]}));
        let run = check_json(&idp_file, &[&scratch.json("client.json", &client)]);
        assert_eq!(run.report()["result"], "accepted", "{uri}");
        assert_eq!(run.code, Some(0), "{uri}");
    }
}

#[test]
fn the_digests_follow_the_content_and_not_the_files() {
    let scratch = Scratch::new("digests");
    let idp_file = scratch.json("idp.json", &idp());
    let web_file = scratch.json("a.json", &web());
    let native_file = scratch.json("b.json", &native());
    let digests = |run: Run| run.report()["digests"].clone();
    let first = digests(check_json(&idp_file, &[&web_file, &native_file]));
    assert_eq!(first["version"], 1);
    assert_eq!(first["clients"][0]["client_id"], "native-app");
    assert_eq!(first["clients"][1]["client_id"], "web-app");

    let compact = scratch.write("z.json", &web().to_string());
    assert_eq!(digests(check_json(&idp_file, &[&native_file, &compact])), first);

    let changed_file =
        scratch.json("changed.json", &changed(web(), json!({"change_reason": "a new owner"})));
    let second = digests(check_json(&idp_file, &[&changed_file, &native_file]));
    assert_ne!(second["overall"], first["overall"]);
    assert_eq!(second["idp"], first["idp"]);
    assert_eq!(second["clients"][0], first["clients"][0]);
    assert_ne!(second["clients"][1], first["clients"][1]);

    let broken = scratch.write("broken.json", "{");
    assert_eq!(digests(check_json(&idp_file, &[&web_file, &broken])), Value::Null);
}

#[test]
fn a_warning_fails_only_when_warnings_are_denied() {
    let scratch = Scratch::new("warned");
    let idp_file = scratch.json("idp.json", &idp());
    let client = changed(native(), json!({"redirect_uris": ["http://localhost/callback"]}));
    let client_file = scratch.json("native.json", &client);

    assert_eq!(check(&idp_file, &[], &[&client_file]).code, Some(0));
    let denied = check(&idp_file, &["--deny-warnings", "--format", "json"], &[&client_file]);
    assert_eq!(denied.code, Some(1));
    assert_eq!(denied.report()["result"], "warned");
}

#[test]
fn prints_the_clients_and_the_summary_as_text() {
    let scratch = Scratch::new("text");
    let idp_file = scratch.json("idp.json", &idp());
    let refused = changed(web(), json!({"redirect_uris": ["http://app.example.com/callback"]}));
    let refused_file = scratch.json("refused.json", &refused);
    let accepted_file = scratch.json("accepted.json", &native());

    let run = check(&idp_file, &[], &[&refused_file, &accepted_file]);
    assert_eq!(run.code, Some(1));
    assert_eq!(run.stderr, "");
    let expected = format!(
        "{} (web-app): refused\n  refused: redirect_uris[0]: \
         http is allowed only for a native application that uses the loopback interface \
         [http_refused]\n    basis: RFC 9700 section 2.6, MUST NOT, \
         http_redirect_uri_is_not_allowed\n{} (native-app): accepted\n\
         2 clients: 1 accepted, 0 warned, 1 refused\ndigest: {}\n",
        refused_file.display(),
        accepted_file.display(),
        check_json(&idp_file, &[&refused_file, &accepted_file]).report()["digests"]["overall"]
            .as_str()
            .unwrap()
    );
    assert_eq!(run.stdout, expected);
}

#[test]
fn a_problem_wins_over_a_refusal_and_the_other_clients_are_still_reported() {
    let scratch = Scratch::new("incomplete");
    let idp_file = scratch.json("idp.json", &idp());
    scratch.write("clients/a.json", "{");
    let refused = changed(web(), json!({"redirect_uris": []}));
    scratch.json("clients/b.json", &refused);
    scratch.json("clients/c.json", &native());
    scratch.write("clients/notes.txt", "not a client file");
    scratch.write("clients/nested/d.json", "{");

    let run = check_json(&idp_file, &[&scratch.0.join("clients")]);
    let report = run.report();
    assert_eq!(run.code, Some(2));
    assert_eq!(report["result"], "incomplete");
    assert_eq!(report["problems"].as_array().unwrap().len(), 1);
    assert_eq!(client_ids(&report), ["web-app", "native-app"]);
    assert_eq!(report["clients"][0]["result"], "refused");
}

#[test]
fn reports_all_problems_of_one_file() {
    let scratch = Scratch::new("all-problems");
    let idp_file = scratch.json("idp.json", &idp());
    let client = changed(
        web(),
        json!({"client_kind": "private", "allow_pkce_omission": "no", "a\nb": 1}),
    );
    let client_file = scratch.json("web.json", &client);

    let run = check_json(&idp_file, &[&client_file]);
    let report = run.report();
    let mut fields = problem_fields(&report);
    fields.sort_unstable();
    assert_eq!(run.code, Some(2));
    assert_eq!(fields, ["a\\nb", "allow_pkce_omission", "client_kind"]);

    let run = check(&idp_file, &[], &[&client_file]);
    let prefix = format!("error: {}: client_kind: ", client_file.display());
    assert!(run.stderr.lines().any(|line| line.starts_with(&prefix)), "{}", run.stderr);
}

#[test]
fn a_broken_idp_file_skips_only_the_version_check() {
    let scratch = Scratch::new("broken-idp");
    let idp_file =
        scratch.json("idp.json", &changed(idp(), json!({"allowed_oauth_versions": []})));
    let client_file = scratch.json("web.json", &web());

    let run = check_json(&idp_file, &[&client_file]);
    let report = run.report();
    assert_eq!(run.code, Some(2));
    assert_eq!(problem_fields(&report), ["allowed_oauth_versions"]);
    assert_eq!(report["clients"][0]["findings"], json!([]));
}

#[test]
fn the_schema_cannot_see_a_duplicate_member_name() {
    let scratch = Scratch::new("duplicate-member");
    let idp_file = scratch.json("idp.json", &idp());
    let text = web()
        .to_string()
        .replacen('{', r#"{"client_kind":"confidential","#, 1);
    let client_file = scratch.write("web.json", &text);
    assert!(schema("client.schema.json").is_valid(&read(&client_file)));

    let run = check_json(&idp_file, &[&client_file]);
    assert_eq!(run.code, Some(2));
    assert_eq!(problem_fields(&run.report()), ["client_kind"]);
    assert_eq!(run.report()["clients"], json!([]));
}

#[test]
fn the_schema_cannot_see_the_syntax_of_a_uri() {
    let scratch = Scratch::new("uri-syntax");
    let bad_idp = changed(idp(), json!({"issuer": "https://auth example.com"}));
    assert!(schema("idp.schema.json").is_valid(&bad_idp));
    let bad_client = changed(web(), json!({"post_logout_redirect_uris": ["signed-out"]}));
    assert!(schema("client.schema.json").is_valid(&bad_client));

    let idp_file = scratch.json("idp.json", &bad_idp);
    let client_file = scratch.json("web.json", &bad_client);
    let run = check_json(&idp_file, &[&client_file]);
    assert_eq!(run.code, Some(2));
    assert_eq!(problem_fields(&run.report()), ["issuer", "post_logout_redirect_uris[0]"]);
}

#[test]
fn the_schema_cannot_see_two_files_with_one_client_id() {
    let scratch = Scratch::new("duplicate-client");
    let idp_file = scratch.json("idp.json", &idp());
    let first = scratch.json("a.json", &web());
    let second = scratch.json("b.json", &web());
    assert!(schema("client.schema.json").is_valid(&web()));

    let run = check_json(&idp_file, &[&first, &second]);
    let report = run.report();
    assert_eq!(run.code, Some(2));
    assert_eq!(problem_fields(&report), ["client_id"]);
    assert_eq!(report["problems"][0]["file"], second.display().to_string());
    assert_eq!(client_ids(&report), ["web-app", "web-app"]);
}

#[test]
fn the_schema_cannot_see_two_clients_with_one_secret() {
    let scratch = Scratch::new("shared-secret");
    let idp_file = scratch.json("idp.json", &idp());
    let first = scratch.json("a.json", &web());
    let other = changed(
        web(),
        json!({
            "client_id": "other-app",
            "client_secret_refs": ["OTHER_APP_SECRET", "WEB_APP_CLIENT_SECRET"],
        }),
    );
    assert!(schema("client.schema.json").is_valid(&other));
    let second = scratch.json("b.json", &other);

    let run = check_json(&idp_file, &[&first, &second]);
    let report = run.report();
    assert_eq!(run.code, Some(2));
    assert_eq!(problem_fields(&report), ["client_secret_refs[1]"]);
    assert_eq!(report["problems"][0]["file"], second.display().to_string());
    assert!(!run.stdout.contains("WEB_APP_CLIENT_SECRET"), "{}", run.stdout);
}

#[test]
fn the_schema_cannot_see_a_number_written_with_a_fraction() {
    let scratch = Scratch::new("fraction");
    let text = idp().to_string().replace(":60,", ":60.0,");
    assert!(text.contains(":60.0,"));
    let idp_file = scratch.write("idp.json", &text);
    let client_file = scratch.json("web.json", &web());
    assert!(schema("idp.schema.json").is_valid(&read(&idp_file)));

    let run = check_json(&idp_file, &[&client_file]);
    assert_eq!(run.code, Some(2));
    assert_eq!(problem_fields(&run.report()), ["authorization_code_lifetime_seconds"]);
}

#[test]
fn never_prints_a_value_of_a_declaration() {
    // Every value that must stay private carries this marker.
    const MARKER: &str = "zzmarker";
    let with = |changes: Value| changed(web(), changes).to_string();
    let files = [
        with(json!({"client_secret": "zzmarker-1"})),
        with(json!({"client_secret_refs": ["zzmarker-2", "ZZMARKER_3"]})),
        with(json!({"client_secret_refs": ["ZZMARKER_4", "ZZMARKER_4"]})),
        with(json!({"redirect_uris": [
            "https://user:zzmarker-5@app.example.com/callback?token=zzmarker-6#zzmarker-7",
            "http://zzmarker-8 zzmarker-9",
        ]})),
        with(json!({"redirect_uris": ["zzmarker-10", "zzmarker-10"]})),
        with(json!({"post_logout_redirect_uris": ["zzmarker-11"], "change_reason": "zzmarker-12"})),
        with(json!({
            "client_id": ["zzmarker-13"],
            "client_kind": "zzmarker-14",
            "oauth_version": "zzmarker-15",
            "token_endpoint_auth_method": "zzmarker-16",
            "allow_pkce_omission": "zzmarker-17",
        })),
        r#"{"client_secret": "zzmarker-18","#.to_owned(),
        r#"{"client_id": zzmarker-19}"#.to_owned(),
        r#"{"client_secret": "zzmarker-20", "client_secret": "zzmarker-21"}"#.to_owned(),
        r#""zzmarker-22""#.to_owned(),
    ];

    let scratch = Scratch::new("private");
    let idp_file = scratch.json("idp.json", &idp());
    let broken_idp = scratch.write("broken-idp.json", r#"{"issuer": "zzmarker-23"}"#);
    for (number, content) in files.iter().enumerate() {
        let client_file = scratch.write(&format!("{number}.json"), content);
        for idp_file in [&idp_file, &broken_idp] {
            for format in ["text", "json"] {
                let run = check(idp_file, &["--format", format], &[&client_file]);
                for output in [&run.stdout, &run.stderr] {
                    assert!(
                        !output.to_ascii_lowercase().contains(MARKER),
                        "file {number} leaks in the {format} format"
                    );
                }
            }
        }
    }
}

#[test]
fn checks_a_file_once_when_two_paths_name_it() {
    let scratch = Scratch::new("same-file");
    let idp_file = scratch.json("idp.json", &idp());
    let file = scratch.json("clients/web.json", &web());
    let clients = scratch.0.join("clients");
    let indirect = clients.join("../clients/web.json");

    let run = check_json(&idp_file, &[&clients, &file, &indirect]);
    assert_eq!(run.code, Some(0), "{}", run.stdout);
    assert_eq!(client_ids(&run.report()), ["web-app"]);

    let copy = scratch.json("copy.json", &web());
    let run = check_json(&idp_file, &[&clients, &copy]);
    assert_eq!(run.code, Some(2));
    assert_eq!(problem_fields(&run.report()), ["client_id"]);
}

#[cfg(unix)]
#[test]
fn checks_a_file_once_when_a_symbolic_link_names_it() {
    let scratch = Scratch::new("symbolic-link");
    let idp_file = scratch.json("idp.json", &idp());
    let file = scratch.json("clients/web.json", &web());
    std::os::unix::fs::symlink(&file, scratch.0.join("clients/alias.json")).unwrap();

    let run = check_json(&idp_file, &[&scratch.0.join("clients")]);
    assert_eq!(run.code, Some(0), "{}", run.stdout);
    assert_eq!(client_ids(&run.report()), ["web-app"]);
}

#[cfg(unix)]
#[test]
fn a_file_name_cannot_forge_a_line_or_a_command() {
    let scratch = Scratch::new("forged");
    let idp_file = scratch.json("idp.json", &idp());
    let forged = "a\n::error::forged\r\u{1b}[2K##[error]forged.json";
    let client_id = "##[error]forged";
    let client = changed(web(), json!({"client_id": client_id}));
    scratch.json(&format!("clients/{forged}"), &client);
    scratch.json("clients/b.json", &client);
    scratch.json(&format!("clients/c{forged}"), &json!({"##[error]forged": 1}));
    let clients = scratch.0.join("clients");

    let run = check(&idp_file, &[], &[&clients]);
    assert_eq!(run.code, Some(2));
    assert_eq!(run.stdout.lines().count(), 3, "{:?}", run.stdout);
    assert!(run.stderr.lines().all(|line| line.starts_with("error: ")), "{:?}", run.stderr);
    for output in [&run.stdout, &run.stderr] {
        assert!(!output.contains(['\r', '\u{1b}']), "{output:?}");
        assert!(!output.contains("##["), "{output:?}");
    }

    let run = check_json(&idp_file, &[&clients]);
    assert!(!run.stdout.contains("##["), "{}", run.stdout);
    let report = run.report();
    assert_eq!(client_ids(&report), [client_id, client_id]);
    assert!(report["clients"][0]["file"].as_str().unwrap().ends_with(forged));
}

#[test]
fn a_missing_path_or_an_empty_directory_is_a_problem() {
    let scratch = Scratch::new("missing");
    let idp_file = scratch.json("idp.json", &idp());
    let empty = scratch.0.join("empty");
    fs::create_dir(&empty).unwrap();
    let absent = scratch.0.join("absent.json");

    for path in [&empty, &absent] {
        let run = check_json(&idp_file, &[path]);
        assert_eq!(run.code, Some(2), "{path:?}");
        assert_eq!(run.report()["result"], "incomplete");
    }
    let client_file = scratch.json("web.json", &web());
    assert_eq!(check(&absent, &[], &[&client_file]).code, Some(2));
}

#[test]
fn wrong_usage_prints_to_stderr_and_help_to_stdout() {
    let wrong = saniwa(&[OsStr::new("check-clients"), OsStr::new("--format"), OsStr::new("json")]);
    assert_eq!(wrong.code, Some(2));
    assert_eq!(wrong.stdout, "");
    assert!(wrong.stderr.contains("usage: saniwa check-clients"));

    for flag in ["--help", "-h"] {
        let help = saniwa(&[OsStr::new(flag)]);
        assert_eq!(help.code, Some(0));
        assert!(help.stdout.starts_with("usage: saniwa check-clients"));
        assert_eq!(help.stderr, "");
    }
}
