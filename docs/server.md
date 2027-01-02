# Server design

English | [日本語](ja/server.md)

## Overview

**No server that you can start exists yet. This document is a design proposal.** The `server/` directory contains the parsing of settings, the judgement from the declarations of whether the server may start, the checks of the secrets and RSA keys that a caller passes in, the responses for the JWKS and health monitoring, the connection to PostgreSQL, the version of the schema with the function that changes the schema, and the function that runs a transaction. The directory also contains the tables for authorization codes, tokens, sessions and the links between codes and users. It contains the reads and writes for the exchange of a code and for the revocation of a token when a client presents a used code again, the judgement of an access token and the function that ends a session. The project has not implemented the writes that create the rows of authorization codes, links and sessions. The project has also not implemented authorization, sign-in, the token endpoint, UserInfo, Discovery or the storage of the state of a sign-in or a sign-out in progress.

The goal is a standalone server that an operator starts. The server is both an authorization server and an OpenID Provider. [Libraries](libraries.md) covers the libraries that you embed in an application.

The main decisions are as follows:

- The server is one Rust executable that uses PostgreSQL.
- The operator includes the declarations in the deployment, and the server checks the declarations at startup.
- Digests of the declarations show differences.
- A service of the operator checks passwords.
- The server judges and writes state in serializable transactions of PostgreSQL.

The proofs apply to the rules of Lyren. The proofs do not cover the HTTP processing of the server, the cryptography, the SQL or the code that builds the inputs of the rules. Tests check these parts.

## Scope of the first version

The server provides the following endpoints. The paths are the same as in the [demo](demo.md).

- `/.well-known/openid-configuration`
- `/jwks`
- `/authorize`
- `/login`
- `/consent`
- `/token`
- `/userinfo`
- `/logout`
- `/logout/confirm`

The server also provides an administration endpoint that returns the digests of the declarations, and `GET /healthz` for health monitoring.

The first version supports the following features:

- The authorization code flow
- PKCE with `S256` only
- The client authentication methods `client_secret_basic` and `none`, which are the two methods that the CLI accepts
- User authentication with a password
- The scope `openid` only
- ID tokens that the server signs with `RS256`

The discovery document includes `RS256` in `id_token_signing_alg_values_supported`. [OpenID Connect Discovery 1.0, section 3](https://openid.net/specs/openid-connect-discovery-1_0.html#ProviderMetadata) states that this member MUST include `RS256`.

The server refuses an authorization request without `code_challenge` unless the client declares `allow_pkce_omission`. `check_issue` does not know the PKCE policy of a client, so the server makes this check itself, as [Limitations](limitations.md) describes.

The first version does not support the following features:

- Refresh tokens, because no rule covers them
- Dynamic client registration and an administration screen, because the declarations are the only source of client definitions
- Introspection
- Other client authentication methods, such as `client_secret_post`, `private_key_jwt` and mTLS
- Multi-factor authentication, passkeys and delegation of sign-in to an external IdP
- Front-channel logout and back-channel logout
- Applications that call the token endpoint from JavaScript in a browser, because the server does not provide CORS
- Multiple issuers

An access token is an opaque string that carries no content. In the first version, only `/userinfo` accepts an access token. **A separate API server cannot verify an access token, because the server does not provide introspection.** This is a limitation of the first version.

## Decisions

### Language and runtime

The generated rules exist in both Rust and TypeScript, and both languages provide the same functions. The surrounding code that the server can reuse differs between the two languages.

The project writes the server in Rust. The supported runtime is x86_64 Linux. The server stores its state in PostgreSQL.

The CLI parses and judges the declarations in Rust. The check in [`cli/declarations/src/check.rs`](../cli/declarations/src/check.rs) takes bytes and returns a result, and the check is separate from reading and writing files. The server and the CLI can therefore use the same code. A server in TypeScript would need a second implementation of the check, or the server would have to call the CLI in another process. The only server in TypeScript is the [demo](demo.md). The demo depends on Cloudflare Workers and Durable Objects, and the judgements and writes of the demo assume synchronous transactions. PostgreSQL lets several processes share state.

The project cannot reuse the TypeScript code of the demo that restores rows. The project also cannot reuse the screens and the HTTP processing of the demo that are written in Lyren. The project writes these parts again. The project has moved the check of the declarations into the library crate in `cli/declarations/`, and the server uses this crate. The server has added the dependencies for HTTP, signing, TLS and PostgreSQL. The server does not run on Cloudflare.

### Libraries for HTTP, signing, TLS and PostgreSQL

The server needs libraries for HTTP, signing, TLS and PostgreSQL. The server uses hyper and hyper-util for HTTP, and aws-lc-rs for signing and for the SHA-256 of the key IDs. The server uses rustls for TLS and tokio-postgres for PostgreSQL, and tokio-postgres-rustls connects the two. The server uses deadpool-postgres for the connection pool.

The `serve` function of axum does not let the caller set a time limit for reading headers. As of January 2027, ring has had no release for about 22 months. The rsa crate does not check the length of a private key. The cost of this decision is that the build of the server needs a C compiler. tokio-postgres-rustls is also a small library, and its maintainer is not the maintainer of tokio-postgres. This decision increases the number of dependencies.

### Storage plugin

The contract of [`plugins/rust`](../plugins/rust) has only four operations on authorization codes and tokens: issue, find, exchange and revoke. A plugin under this contract judges the rules outside a transaction and detects conflicts with conditional updates. The contract does not store sessions, sign-in, consent, sign-out, nonces, links to users or token expiry. The verification record is valid only for a build in the workspace of the plugin.

The first version does not use this contract. The server has its own storage module.

The exchange of a code judges the code, the session and the link to the user at the same time. A contract with four operations would split this judgement into separate transactions.

The theorem in [Plugin verification](plugin-verification.md), the Kani checks and the results of the conformance tests do not cover the storage module of the server. The server must not describe its storage as verified. The project writes separate tests of concurrent execution. The project decides after the first version whether to extend the contract to all of the state.

### Transactions and processes

The rules assume one judgement against one state. Concurrent requests and several processes must not break this assumption.

The server reads the rows that form the input of a rule, calls the rule and writes the result in one `SERIALIZABLE` transaction. Every transaction that reads or updates a state table uses `SERIALIZABLE`. On SQLSTATE `40001` or a deadlock, the server retries the transaction from the beginning. The server makes at most five attempts in total. Before each retry, the server waits for a random time. The upper bound of the wait starts at 10 milliseconds and doubles with each retry, so the longest wait is 80 milliseconds. When the attempts reach the limit, the server permits nothing and returns a server error. The server generates random values, signs and calls the password check service outside the transaction. Several processes can run with the same database, and a process keeps no state in memory.

The server retries a unique violation, which has SQLSTATE `23505`, only for the constraints that an operation names. The PostgreSQL documentation asks for care before a retry of this error, because the error can be permanent.

When a transaction with a failed statement commits, PostgreSQL rolls the transaction back. However, tokio-postgres still returns success for this commit. The function that runs a transaction therefore records the failure of a statement and does not commit after a failure.

When a client presents a used code again, the server commits the revocation of the tokens and then returns the refusal. If the server gets no response to a commit, for example because the connection breaks, the result is unknown. The server then returns an error for an unknown result without a retry, and the client starts again from authorization. The revocation is the exception. A repeated revocation gives the same result, so the server connects again and retries it. After one commit has had an unknown result, the server returns the error for an unknown result even if a later attempt ends with another error. If the retries of the revocation reach the limit, the server returns a server error, issues nothing and writes the failure to the log. The tokens then stay valid until they expire or until a client presents the code again.

An exchange can fail before the server knows whether the client presented a used code. The server therefore runs the revocation as a separate operation in three cases: the database is unavailable or the connection breaks before the commit, the result of the commit is unknown, or the retries after conflicts reach the limit. This operation reads the rows again and revokes the token only if the code is already used and the rules detect a replay. If the code is unused, the operation writes nothing and the code stays usable. In each case the caller gets the error of the exchange together with the result of the revocation. The cost is that a request waits for the further attempts while the database is unavailable.

When the result of the commit of an exchange is unknown, the database can hold an active token row although the server has no confirmation of the exchange. The separate operation also revokes this token. The token row can remain active if the operation fails or if the original commit has not finished when the operation reads the rows. The server does not send that token to the client.

The server judges expiry with the time of the database, which it reads inside the transaction. The clocks of the hosts therefore do not affect a judgement. The server keeps the record of a used code, the row that links the code to the user and the row of the session until the last token that it issued from them expires. Without these rows, the rules would refuse a valid token.

A client can present a used code again after the code has expired, and the server then still has to revoke the token that it issued from the code. The server therefore does not use SQL to exclude expired codes and sessions. The server passes these rows to the rules.

The generated rules treat a row that they do not receive as no record. The rows that the server read can also contradict each other, for example when a used code has no token row. The server does not treat such rows as no record. It returns an error and permits nothing, because treating them as no record would have the same effect as losing the record of a used code or of an ended session. The cost is that a request that involves a broken row gets a server error for as long as the row stays broken. A missing session row is not such a contradiction. The server passes this case to the rules, and the rules refuse the exchange and the token.

The exchange of a code uses the rule for the exchange and the rule that records the expiry of the access token. The server consumes the code and writes the new token only if both rules permit. If the exchange rule permits and the other rule does not, the settings are wrong. The server then does not consume the code and treats the result as a server error.

A command that is separate from startup changes the schema. The project adds this command after the pull request that adds the executable. The operator creates the PostgreSQL schema itself. The server compares the version of the tables with the version of the executable at startup and in every transaction, and it does not start or does not write if the versions differ. In the first version, the operator stops all processes before a change of the schema. Until the first deployment, the project adds new tables to the definition of version 1. After the first deployment, the project raises the version and adds the steps that change the schema to the new version.

The function that changes the schema uses a `READ COMMITTED` transaction and an advisory lock. A statement after the wait for the lock needs a new snapshot to see what the previous holder of the lock committed. The rule that every transaction on a state table uses `SERIALIZABLE` does not cover this function, because the function reads and writes no state table. The function handles only the table that holds the version of the schema.

The [PostgreSQL documentation](https://www.postgresql.org/docs/current/transaction-iso.html) explains that concurrent `SERIALIZABLE` transactions that commit successfully give the same result as transactions that run one at a time. `READ COMMITTED` with `SELECT FOR UPDATE` locks only the rows that the query returns. A separate unique constraint would therefore have to protect a judgement about a row that does not exist. A reviewer would also have difficulty finding a missing lock.

PostgreSQL has to monitor the dependencies between transactions, and the server has to repeat work after a conflict. Both add load. The whole server stops when PostgreSQL stops. A change of the schema interrupts the service.

### User authentication

The server has to authenticate users, but [RFC 6749, section 3.1](https://www.rfc-editor.org/rfc/rfc6749#section-3.1) leaves the method of user authentication outside the scope of the specification. The project has to decide which component holds users and passwords.

The server owns the sign-in screen, the consent screen, the sign-in state and the session. An HTTP service that the operator provides finds users and checks passwords. The server sends the username and the password to the service over TLS, and the service returns the identifier of the user on success. The section [Network boundary](#network-boundary) describes the exception for a connection within one host. The server authenticates itself to the service. The server stores neither passwords nor password hashes, and the server does not write them to logs. If the service returns an error or does not respond, the server does not complete the sign-in and does not count the attempt as a wrong password.

The server uses the identifier of the user as the `sub` for all clients, which is the public subject type. [OpenID Connect Core 1.0, section 2](https://openid.net/specs/openid-connect-core-1_0.html#IDToken) defines `sub` as an identifier that is never reassigned, and states that `sub` MUST NOT exceed 255 ASCII characters. The server refuses the sign-in if the identifier is empty, is longer than 255 characters or contains a character outside ASCII. The server compares identifiers exactly and does not normalize them. The service must not return a value that can be reassigned to another person, such as an email address. After a client stores a `sub`, a change to the code of the server cannot repair a wrong value.

A server that holds users would also need registration, password reset and migration of users. [Ory Hydra](https://github.com/ory/docs/blob/master/docs/oauth2-oidc/custom-login-consent/flow.mdx) delegates the sign-in screen and the consent screen themselves to an external application. That delegation makes multi-factor authentication easier to support. However, the current sign-in rule takes the result of the password check as an input, so the project would have to change the rule first.

The operator has to build the service, and plaintext passwords pass through the server. Users cannot use multi-factor authentication or passkeys. The server asks the service only at sign-in, so the session of a user whom the service has disabled continues until the session expires.

### Applying declarations

The declarations that a review approved and the settings that a running server uses can differ. The project has to decide how declarations reach the server.

The operator includes the declaration files in the deployment. The server reads the files only once, at startup, and runs the same check as the CLI. If there is even one refused client or one problem, or if there is no client, the server exits without accepting connections. The server writes warnings to the log and starts. The server also checks that each secret exists and is long enough, which the CLI does not check. If a secret is missing or too short, the server does not start. The same applies if two references in the declarations have the same name, because one client could then authenticate as another client. The CLI gains the same check of the names. The server does not reload the declarations while it runs, and the server has no API that changes the declarations.

The [IdP declaration](client-definitions.md#idp-file) contains the lifetimes of a code, an access token, an ID token and a session.

For each request, the server checks that the client of a code or a token exists in the declarations of the server, and the server refuses the request otherwise. After the deployment replaces all processes, `/userinfo` refuses the tokens of a removed client. An operator must not reuse the `client_id` of a removed client for another application. Existing clients refuse an ID token whose `iss` does not match, so an operator must treat the issuer as a value that does not change after the server goes into operation. The first version accepts only an issuer without a path, including a final `/`. [OpenID Connect Discovery 1.0, section 4](https://openid.net/specs/openid-connect-discovery-1_0.html#ProviderConfig) places the discovery document below the path of the issuer, and the server provides it only at the root.

The declarations become the only source of client definitions, and the running definitions match the reviewed definitions. The startup import of Keycloak [skips a realm that already exists](https://github.com/keycloak/keycloak/blob/26.8.4/docs/guides/server/importExport.adoc), so the file and the running settings can differ. Dex supports [static clients in its configuration file](https://github.com/dexidp/dex/blob/v2.46.1/examples/config-dev.yaml).

Every change to a client requires a new deployment. One mistake stops the new deployment for all clients. In a rolling deployment, the old declarations and the new declarations run at the same time until the replacement ends.

### Detecting differences

The declaration files that an operator holds can differ from the declarations that a running server has read. The operator needs a way to find this difference.

The server computes digests of the declarations at startup. The server normalizes the JSON that the parser of the CLI accepted with [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785) and computes SHA-256 for each file. The overall digest uses the same method on a JSON value that contains the version of the computation method, the digest of the IdP and the pairs of `client_id` and digest in the order of `client_id`. File names, the order of files, whitespace and the order of members do not affect the result. All members, including `change_reason` and `$schema`, affect the result. The order of array elements also affects the result. RFC 8785 is an Informational document and not an Internet Standard. The parser rejects duplicate member names and numbers with a decimal notation before the normalization.

The administration endpoint returns the overall digest, the digest of the IdP, the digest for each `client_id` and the version of the computation method. The endpoint does not return the contents of the declarations. A new command of the CLI compares the response with local files and shows the added, removed and changed clients. The exit codes follow the approach of `check-clients`. The exit codes have the following meanings:

- `0`: a match
- `1`: a difference
- `2`: the command cannot compare

The response contains the list of clients. The server therefore provides the endpoint on a listening address that is separate from the public address, and requires authentication with a bearer secret. The default listening address is loopback. On any other address, the server requires TLS for this endpoint and does not start without a certificate. The server also does not start if the bearer secret is shorter than 32 characters.

The digests let an operator compare declarations without receiving their contents. The separate address prevents a wrong proxy setting from publishing the endpoint. The authentication prevents another process on the same network from reading the response.

A response shows only the declarations of the one process that answered, so the operator has to query each process to check all of them. The digests do not detect differences in secrets, signing keys or server settings. The CLI does not repair a difference, and a new deployment is the way to repair it.

### Secrets and signing keys

The server needs client secrets and a signing key. The declarations, the logs and the digests must not expose the values of secrets.

The operator places secrets as files, and the server reads the files at startup. A client secret is in a file with the same name as the name in `client_secret_refs`. The client secrets are in their own directory. The signing keys and the secrets of the server itself are in another directory, so a declaration cannot refer to them. Neither directory can contain the other, and the setting of these directories cannot contain `..`. Declarations, logs, digests and error messages do not contain the values of secrets. The database holds only SHA-256 digests of authorization codes, access tokens and every secret value that a browser presents. These values include the ones that identify a session, a sign-in in progress and a sign-out in progress. The digests replace the values, so a person who reads the database cannot present them to the server. If a client secret is shorter than 32 characters, or if two names have the same value, the server does not start. The length check does not prove that a secret is hard to guess, so the operator generates secrets from random values.

While a client has two reference names, the server accepts both secrets. To rotate a client secret, the operator adds the new reference and deploys, switches the client to the new secret, and then removes the old reference and deploys.

The operator generates an RSA key and gives it to the server, and the server does not generate keys. If any key is not an RSA key of 2048 bits or more, the server does not start. [RFC 7518, section 3.3](https://www.rfc-editor.org/rfc/rfc7518#section-3.3) requires this size for `RS256` with MUST. The settings of the server specify one key for signing and the keys that the JWKS only publishes. These settings belong to the server and not to the declarations. The server computes the `kid` of a key from the public key with the method of [RFC 7638](https://www.rfc-editor.org/rfc/rfc7638).

The operator rotates a signing key as follows:

1. Deploy the new key to all processes as a key that is only published.
2. Wait at least for the period in the `Cache-Control` of the JWKS response.
3. Deploy settings that use the new key for signing and only publish the old key.
4. Keep the old key published for longer than both the maximum lifetime of a session and the lifetime of an ID token, counted from the last signature with the old key. Then remove the old key.

[OpenID Connect Core 1.0, section 10.1.1](https://openid.net/specs/openid-connect-core-1_0.html#RotateSigKeys) states that an old key SHOULD remain for a reasonable period, but the section does not define the period. A client can send an expired ID token as `id_token_hint` at sign-out. The server cannot verify a hint that a removed key signed, and the rules refuse a sign-out request with such a hint. The old key therefore has to remain while a session that used it can continue.

If a signing key leaks, the operator does the following:

1. Stop all processes, so that no process signs with the leaked key or publishes it.
2. Start all processes with a new signing key and without the leaked key.
3. Ask the operators of the clients to discard their cached JWKS and to end the sessions that they started since the leak.

The `Cache-Control` of the JWKS response has a `max-age` of 300 seconds. A client that cached the leaked key can accept forged ID tokens until its cache expires, and the server cannot shorten this period. A client that ignores `Cache-Control` can accept them for longer. After the removal, the verification of valid ID tokens that the leaked key signed also fails, and the server refuses sign-out requests with these tokens as hints. Access tokens do not use a signing key, so the removal does not affect access tokens.

Child processes inherit environment variables, and diagnostic output can easily include environment variables. The server therefore does not use environment variables for secrets. Several processes have to use the same signing key, so the operator provides the key instead of the server.

On a platform that passes secrets only through environment variables, the operator has to write the secrets to files.

### Limiting requests

The server has to protect passwords and client secrets against guessing, and the server also has to limit the volume of requests.

The server counts password attempts and failed client authentications, stores the counts in PostgreSQL and shares the counts among all processes. A reverse proxy in front of the server limits the overall request rate and the number of connections.

A rule in `spec/` judges the number of password attempts. The rule counts the attempts of each source and the attempts of each pair of source and username. The server does not count by username alone, because an attacker could then lock out another person. This rule is in progress and is not yet on `main`. The project starts the pull request for sign-in of the server after the merge of the rule. The project decides the limit together with the rule.

The server records an attempt in one transaction before it calls the password check service, and records the result in another transaction. Concurrent attempts therefore cannot exceed the limit while the service is checking a password. If the service returns an error or does not respond, the server gives the attempt back to the count of the pair. The count of the source keeps the attempt. If the process stops between the two transactions, both counts keep the attempt.

For the count, the server normalizes the username with Unicode NFKC and converts it to lowercase. The server sends the username to the service as the user entered it. Two usernames that only the service treats as the same user, such as an email address with and without a tag, still have separate counts.

The server counts failed client authentications for each pair of source and `client_id`. A stop by `client_id` alone would let an attacker stop a legitimate client. The server uses the address of the connection as the source address. Only for a connection from a proxy that the settings trust, the server uses the forwarding header.

A proxy does not know whether a password was correct. [RFC 6749, section 2.3.1](https://www.rfc-editor.org/rfc/rfc6749#section-2.3.1) states that the authorization server MUST protect an endpoint that uses a client password against brute force attacks. [NIST SP 800-63B-4, section 3.2.2](https://pages.nist.gov/800-63-4/sp800-63b.html), a guideline for government information systems, limits consecutive failed attempts with one authenticator on one account to 100 or fewer. The first version does not count by account, so it does not meet this limit.

An attacker with many sources can continue to guess the password of one user. The project accepts this risk in the first version, and the password check service can add a limit by account. The limit on client authentication also cannot fully stop an attack from many sources, and protection against such an attack depends on the length of the secret. If the trust setting for proxies is wrong, all users can appear to have the same source, or an attacker can forge the source.

### Network boundary

Passwords, client secrets and tokens travel over the network. The project has to decide which component protects each connection.

A reverse proxy terminates public HTTPS, and the server listens with HTTP. The default listening address is loopback. Connections to PostgreSQL and to the password check service require TLS with certificate verification, except within the same host. The server does not start with settings that do not meet these conditions. The existing PostgreSQL plugin does not support TLS, so the storage module of the server supports TLS.

For PostgreSQL, the storage module permits plaintext only for a Unix socket and for a loopback IP address. A connection to the name `localhost` requires TLS. With TLS, the storage module trusts only the CA certificates that the operator provides. The storage module verifies the certificate and the name of the server, and does not fall back to plaintext.

The storage module has the following default time limits:

- 5 seconds to set up a connection
- 5 seconds to wait for a free connection of the pool
- 5 seconds for one statement
- 10 seconds of idle time inside a transaction
- 10 seconds for one attempt, counted from the time when the attempt has a connection

The connection pool holds at most 10 connections.

The connections to PostgreSQL and to the password check service carry state and passwords, so the server verifies the certificate of the other party. The default loopback address keeps the HTTP port closed to other hosts. The reverse proxy that limits the overall request rate can also terminate HTTPS.

The operator has to provide a reverse proxy, and the operator is responsible for protecting the communication between the proxy and the server.

## Alternatives

### TypeScript, Node.js and SQLite

The project could write the server in TypeScript on Node.js and store state in SQLite. This alternative reuses the most processing of the demo. However, the project would have to implement the check of the CLI a second time, and several hosts could not share the state.

### Applying declarations through an API

The project could apply declarations to a running server through an API. This alternative needs no new deployment. However, both the declarations and the database would hold clients, and the project would need a permission to apply declarations and a way to handle a failure in the middle of an application.

## Implementation order

Each item is one pull request.

1. Add the rule that judges `post_logout_redirect_uris`, its proofs, the generated code and the judgement in the CLI. The CLI currently checks only the syntax, and this pull request does not depend on the code of the server.
2. Move the reading of directories and the parsing and judging of declarations from the CLI into a library crate. The behavior does not change.
3. Refuse two references with the same name in `client_secret_refs` across the declarations, and refuse an issuer with a path.
4. Add the expiry members to the IdP declaration, and add the computation of digests and their output in the CLI.
5. Add the parts of the startup of the server other than the reading of files and the executable: settings, the check of declarations, the checks of secrets and keys, JWKS and health monitoring.
6. Add the reading of the settings file and of the files of secrets and keys, and the executable. The server resolves symbolic links and refuses to start if the directory of the client secrets and the directory of the server overlap.
7. Add the connection to PostgreSQL with TLS, the version of the schema with the function that changes the schema, and the function that runs a `SERIALIZABLE` transaction with retries.
8. Add the tables for authorization codes, tokens, sessions and the links between codes and users, the reads and writes for exchange and revocation, the judgement of an access token, and tests of concurrent execution with several connections. The tables for the state of a sign-in or a sign-out in progress come with the items that use them.
9. Add the command that changes the schema, authorization requests and sign-in, the password check service and the limit on attempts.
10. Add consent and the issue of codes.
11. Add the token endpoint, client authentication, ID tokens and Discovery. OpenID Connect Discovery 1.0 requires `authorization_endpoint` and `token_endpoint`, and the server does not have both endpoints before this pull request.
12. Add `/userinfo` and sign-out.
13. Add the administration endpoint and the command of the CLI that shows differences.
14. Add a test of the whole server with two processes, the deletion of expired rows and the documentation for operation.

Until the last of these pull requests is complete, the documentation does not state that the server is usable in production.

## Open points

- The interval for deleting expired rows and the component that starts the deletion are open. The pull request that adds the deletion of expired rows measures the number of rows and decides both.
- The distribution format, such as a container image, and its signing are open. The project decides them before it releases the first version.
- Unconfirmed: no server that you can start exists yet, so the project has not measured how often `SERIALIZABLE` retries happen under a real load.

## Sources

Standards:

- [OpenID Connect Core 1.0](https://openid.net/specs/openid-connect-core-1_0.html)
- [OpenID Connect Discovery 1.0](https://openid.net/specs/openid-connect-discovery-1_0.html)
- [RFC 6749](https://www.rfc-editor.org/rfc/rfc6749)
- [RFC 7518](https://www.rfc-editor.org/rfc/rfc7518)
- [RFC 7638](https://www.rfc-editor.org/rfc/rfc7638)
- [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785)
- [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html)

Product documentation:

- [PostgreSQL: Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- [Ory: custom login and consent flow](https://github.com/ory/docs/blob/master/docs/oauth2-oidc/custom-login-consent/flow.mdx)
- [Keycloak: importing and exporting realms](https://github.com/keycloak/keycloak/blob/26.8.4/docs/guides/server/importExport.adoc)
- [Dex: example configuration](https://github.com/dexidp/dex/blob/v2.46.1/examples/config-dev.yaml)
