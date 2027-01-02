# Client definitions

English | [日本語](ja/client-definitions.md)

## Overview

You declare the settings of an IdP and the definitions of its clients in JSON. The CLI `saniwa` reads these declarations and finds the clients that an authorization server must not register. You can therefore find these clients before you apply the declarations to an IdP.

**The project has not released the CLI yet, and a working server does not exist yet.** The project has no feature that applies the declarations to a running IdP. It also has no feature that detects differences between the declarations and a running IdP.

## What the check guarantees

- The CLI takes the refusals and warnings of the [client registration rules](rules.md#client-registration) from Rust that is generated from `spec/`. The CLI does not decide them itself.
- The CLI adds [two refusals](#refusals-outside-spec) that are not rules of `spec/`. The output marks them with their basis.
- The proofs apply to the Lyren rules in `spec/`. [`proofs/registration_refusals.lyr`](../proofs/registration_refusals.lyr) and [`proofs/registration_post_logout.lyr`](../proofs/registration_post_logout.lyr) contain theorems about the refusals.

## What the check does not guarantee

- The proofs do not cover the generated code, the parsing of URIs in the CLI or the reading of files. Tests check these parts.
- The proofs do not cover the two refusals that are not rules of `spec/`.
- The CLI does not check who owns the private-use URI scheme of a URI.
- The CLI does not check that a secret exists under a referenced name. It also does not check the strength of a secret.
- The CLI does not check whether the lifetimes in the IdP file are appropriate.
- The CLI does not detect a secret that you write into another member, such as `change_reason`.
- A result of `accepted` does not prove that a client conforms to the standards. The rules cover only parts of OAuth.

## Declarations

A check reads exactly one IdP file and one file for each client. A member that the format does not define is an error in both files.

### IdP file

```json
{
  "$schema": "https://raw.githubusercontent.com/saniwa-auth/saniwa-lyren/main/declarations/idp.schema.json",
  "issuer": "https://idp.example.com",
  "allowed_oauth_versions": ["2.1"],
  "authorization_code_lifetime_seconds": 60,
  "access_token_lifetime_seconds": 3600,
  "id_token_lifetime_seconds": 300,
  "session_idle_lifetime_seconds": 3600,
  "session_lifetime_seconds": 43200
}
```

Required members:

- `issuer`: an absolute URI that starts with `https://` and has no path, no query and no fragment. OpenID Connect Discovery 1.0 permits a path. Refusing a path, including a final `/`, is a decision of this project for the first version of the [server](server.md#applying-declarations)
- `allowed_oauth_versions`: one or two different values of `"2.0"` and `"2.1"`
- `authorization_code_lifetime_seconds`: an integer from 1 to 9007199254740991
- `access_token_lifetime_seconds`: an integer from 1 to 9007199254740991
- `id_token_lifetime_seconds`: an integer from 1 to 9007199254740991
- `session_idle_lifetime_seconds`: an integer from 1 to 9007199254740991. A session ends after this time without use
- `session_lifetime_seconds`: an integer from 1 to 9007199254740991. A session ends after this time even if it is in use

Optional member:

- `$schema`: a string that the CLI ignores

### Client file

A client file declares one client.

```json
{
  "$schema": "https://raw.githubusercontent.com/saniwa-auth/saniwa-lyren/main/declarations/client.schema.json",
  "client_id": "web-app",
  "client_kind": "confidential",
  "application_type": "web",
  "oauth_version": "2.1",
  "token_endpoint_auth_method": "client_secret_basic",
  "client_secret_refs": ["WEB_APP_SECRET"],
  "redirect_uris": ["https://app.example.com/callback"]
}
```

[`declarations/example/`](../declarations/example) contains example files.

Required members:

- `client_id`: one or more characters from `%x20` to `%x7E`, as in RFC 6749 appendix A.1
- `client_kind`: `confidential` or `public`
- `application_type`: `web` or `native`
- `oauth_version`: the string `"2.0"` or `"2.1"`
- `token_endpoint_auth_method`: one of the following values
  - `client_secret_basic`
  - `client_secret_post`
  - `client_secret_jwt`
  - `private_key_jwt`
  - `tls_client_auth`
  - `self_signed_tls_client_auth`
  - `none`
- `redirect_uris`: an array of different strings. The format permits an empty array, but the rules refuse a client without a redirect URI

Conditional member:

- `client_secret_refs`: one or two different names that match `^[A-Z][A-Z0-9_]{0,63}$`. The member is required if `token_endpoint_auth_method` starts with `client_secret_`. The member is forbidden for the other methods

Optional members:

- `post_logout_redirect_uris`: an array of different strings. Each string must be a valid absolute URI
- `allow_pkce_omission`: a boolean with the default `false`. The value `true` corresponds to `pkce_optional` in the [rules](rules.md#client-registration)
- `change_reason`: a string
- `$schema`: a string that the CLI ignores

### Member names

The following names come from standards:

- `client_id`, `token_endpoint_auth_method` and `redirect_uris`: RFC 7591
- `application_type`: OpenID Connect Dynamic Client Registration 1.0
- `post_logout_redirect_uris`: OpenID Connect RP-Initiated Logout 1.0

This project defines `client_kind`, `oauth_version`, `client_secret_refs`, `allow_pkce_omission` and `change_reason`.

### Why you cannot omit members

RFC 7591 and OpenID Connect define default values for some members. The format still requires every required member in the list above. Under the standard defaults, an omitted `token_endpoint_auth_method` means `client_secret_basic`. You would then not notice that you forgot to declare a public client or a native client.

### JSON Schema

The schemas use JSON Schema draft 2020-12:

- [`declarations/idp.schema.json`](../declarations/idp.schema.json)
- [`declarations/client.schema.json`](../declarations/client.schema.json)

A file that matches its schema can still have a problem or a refused client. The schemas cannot express the following problems, and only the CLI reports them:

- duplicate member names
- errors in the syntax of URIs
- two client files with the same `client_id`
- two clients with the same name in `client_secret_refs`
- numbers written with a fraction, such as `60.0`

## Digests

The CLI computes a digest of the declarations if there is no problem. Two sets of declarations with the same content have the same digest, so you can compare them without reading the files. A refused client does not prevent the computation.

The CLI computes the digests as follows:

1. It writes each file in the canonical form of [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785) and computes SHA-256 in lowercase hexadecimal digits.
2. It builds an object with `version`, `idp` and `clients`. The value of `version` is the number `1`, and the value of `idp` is the digest of the IdP file. The value of `clients` is an array of objects with `client_id` and `digest` in the order of `client_id`.
3. It computes the digest of this object in the same way. The result is the overall digest.

File names, the order of files, whitespace and the order of members do not change the digests. Every member changes them, including `change_reason` and `$schema`, and so does the order of the elements of an array.

The text output shows only the overall digest. The JSON output shows all digests. The digests do not cover the values of secrets.

## Secrets

A declaration must not contain a secret. Write only reference names in `client_secret_refs`. A reference name says where the deployment keeps the secret.

If a client file has a `client_secret` member, the CLI reports a problem and exits with code 2. Do the following:

1. Remove `client_secret` from the file.
2. Replace the secret, because it may have leaked.
3. Declare a reference name in `client_secret_refs`.

A secret that remains in the history of the repository has leaked. Replace such a secret.

If every installation of an app contains the same secret, the secret does not identify the client. Declare such an app with the `client_kind` `public` and the `token_endpoint_auth_method` `none`, and do not use the secret for authentication.

The format permits two reference names so that you can rotate a secret without downtime in the future. The server that reads the names does not exist yet.

## Results

The result of a client is `accepted`, `warned` or `refused`:

- `accepted`: the check found no problem in the declaration of the client
- `warned`: the host can register the client, but the declaration contains a discouraged choice
- `refused`: the host must not register the client

[Client registration](rules.md#client-registration) lists the conditions of the rules for refusals and warnings.

### Refusals outside `spec/`

The CLI adds two refusals. The generated rules still judge the clients that receive them.

- `unsupported_authentication_method`: `token_endpoint_auth_method` is neither `client_secret_basic` nor `none`. The basis is `unsupported`. This project does not implement the other methods. The refusal does not mean that a method violates a standard.
- `oauth_version_not_allowed`: the IdP file does not allow the `oauth_version` of the client. The basis is `configuration`. The CLI skips this check if the IdP file has a problem.

### Basis

Each finding has a rule name, a severity, a member and a basis. The basis is one of the following:

- `standard`: a requirement of a standard, with the document, the section and the strength
- `project_decision`: a decision of this project, with its reason
- `unsupported`: this project does not implement the declared choice
- `configuration`: the IdP file does not allow the declared choice

The output contains no value from a declaration except `client_id`. The output locates a value by member name and index, such as `redirect_uris[0]`.

### Problems

A problem means that the CLI could not complete the check. The following are examples:

- The CLI cannot read a file.
- A file is not JSON or is not a valid declaration.
- Two client files have the same `client_id`.
- Two clients have the same name in `client_secret_refs`. With a shared secret, one client could authenticate as the other.
- A path does not exist, or a directory has no `*.json` file.
- The CLI cannot write the output.
- The judgement of the rules and the reasons in the CLI disagree. This is an internal error.

The CLI reports all problems of a file, not only the first. The CLI still judges and reports every readable client if another file has a problem.

### Exit codes

- `0`: there is no problem and no refused client
- `1`: a client is refused, or a client is warned and you passed `--deny-warnings`
- `2`: there is a problem, or the usage is wrong

The code `2` takes precedence over the code `1`. For wrong usage, the CLI writes a message and the usage to stderr and writes no JSON. `--help` and `-h` print the usage and exit with code 0.

### Text output

This is the default format. The CLI writes the clients and the summary to stdout and the problems to stderr. The CLI escapes control characters and the markers of GitHub Actions workflow commands in file names and other input. A file name in a pull request therefore cannot add a line or a command to the log. In the following example, the `...` line stands for the other two clients.

```text
clients/web.json (web-app): refused
  refused: redirect_uris[0]: http is allowed only for a native application that uses the loopback interface [http_refused]
    basis: RFC 9700 section 2.6, MUST NOT, http_redirect_uri_is_not_allowed
...
3 clients: 1 accepted, 1 warned, 1 refused
digest: <64 hexadecimal digits>
```

A problem has this form:

```text
error: clients/a.json: client_secret: a declaration must not contain the secret: remove it, replace the secret because it may have leaked, and declare a name in client_secret_refs
```

### JSON output

With `--format json`, the CLI writes one object to stdout. The object also contains the problems, and stderr stays empty. The following example shows the result for one refused client.

```json
{
  "format_version": 1,
  "result": "refused",
  "problems": [],
  "clients": [
    {
      "file": "clients/web.json",
      "client_id": "web-app",
      "result": "refused",
      "findings": [
        {
          "rule": "http_refused",
          "severity": "refused",
          "field": "redirect_uris[0]",
          "message": "http is allowed only for a native application that uses the loopback interface",
          "basis": {
            "kind": "standard",
            "document": "RFC 9700",
            "section": "2.6",
            "strength": "MUST NOT",
            "requirement": "http_redirect_uri_is_not_allowed",
            "url": "https://www.rfc-editor.org/rfc/rfc9700"
          }
        }
      ]
    }
  ],
  "digests": {
    "version": 1,
    "overall": "<64 hexadecimal digits>",
    "idp": "<64 hexadecimal digits>",
    "clients": [
      {
        "client_id": "web-app",
        "digest": "<64 hexadecimal digits>"
      }
    ]
  }
}
```

The object has these members:

- `format_version`: the number `1`
- `result`: `accepted`, `warned`, `refused` or `incomplete`. The value is `incomplete` exactly when there is a problem
- `problems`: the problems. Each problem has `file`, `field` and `message`. The value of `field` can be `null`
- `clients`: the judged clients. Each client has the following members
  - `file` and `client_id`
  - `result`: `accepted`, `warned` or `refused`
  - `findings`: the findings. Each finding has `rule`, `severity`, `field`, `message` and `basis`
- `digests`: the [digests](#digests) of the declarations, or `null` if there is a problem

The `kind` of `basis` determines its other members:

- `standard`: `document`, `section`, `strength`, `requirement` and `url`. The value of `requirement` can be `null`
- `project_decision`: `reason`
- `unsupported` and `configuration`: no other member

The option `--deny-warnings` changes only the exit code. It does not change the output values.

## Running the check

You build the CLI from source. You need `git` and `rustup`. `rustup` uses the Rust version pinned in `cli/rust-toolchain.toml`.

```sh
git clone https://github.com/saniwa-auth/saniwa-lyren.git
cd saniwa-lyren
(cd cli && rustup toolchain install && cargo install --locked --path .)
saniwa check-clients --idp declarations/example/idp.json declarations/example/clients
```

The command has this form:

```text
saniwa check-clients --idp FILE [--format text|json] [--deny-warnings] PATH...
```

`PATH` is a client file or a directory. For a directory, the CLI reads the `*.json` files directly in the directory, sorted by name. The CLI does not read subdirectories. If several paths or symbolic links refer to the same file, the CLI checks the file once.

## Running the check in CI

The following GitHub Actions workflow checks the declarations on every pull request of your repository. The example assumes that your repository has the IdP file `idp.json` and the directory `clients/` at its root. Replace `<commit SHA>` with a commit of `saniwa-auth/saniwa-lyren`.

```yaml
name: check-clients

on:
  pull_request:

permissions:
  contents: read

jobs:
  check-clients:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          path: config
          persist-credentials: false
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          repository: saniwa-auth/saniwa-lyren
          ref: <commit SHA>
          path: saniwa-lyren
          persist-credentials: false
      - name: Install saniwa
        working-directory: saniwa-lyren/cli
        run: |
          rustup toolchain install
          cargo install --locked --path .
      - name: Check the clients
        run: saniwa check-clients --idp config/idp.json config/clients
```

Pin `ref` to a commit SHA so that the rules that judge your clients change only when you change the SHA. Add `--deny-warnings` if a warning must also fail the job.

The project plans to replace the build from source with an installation of a binary after it releases the CLI.
