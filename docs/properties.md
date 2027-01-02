# Properties

English | [日本語](ja/properties.md)

This document describes the main theorems proved about the rules. It also describes the model and the terms that the theorems use.

## Model

The model starts from an empty state and runs one command at a time. There are three kinds of command:

- `issue_code`: issue a code
- `exchange_code`: request an exchange
- `pass_time`: advance the clock

Apart from the state, the proofs keep a history of the exchanges and replays of each code. [`proofs/history.lyr`](../proofs/history.lyr) defines this history. The rules cannot read it.

Only `at_most_once`, `replayed_tokens_are_revoked`, `never_overwritten` and `replayed_code_token_is_refused` rely on the model starting from an empty state. `owner_replay_is_detected`, the theorems about requests that change nothing, the theorems about replies and the other theorems about access tokens hold in any state, whether or not the model can reach the state.

## Terms

- Code: an authorization code
- Original client: the client that received the code
- Replay: a presentation of a used code
- Terms: the session and the expiry time recorded for an access token

## Theorems

[Rules](rules.md) describes the replies and how the rules handle a request.

### Token issuance and revocation

- `at_most_once`: The rules exchange each code at most once.
  - Proof: [`proofs/properties.lyr`](../proofs/properties.lyr)
- `replayed_tokens_are_revoked`: Once the rules record a replay of a code, every token issued from the code is revoked.
  - Proof: [`proofs/properties.lyr`](../proofs/properties.lyr)
- `never_overwritten`: A later command never removes an issued token or changes its code or client.
  - Proof: [`proofs/overwrite.lyr`](../proofs/overwrite.lyr)
- `owner_replay_is_detected`: The rules record a replay when the original client presents a used code and the request passes `check_client`, `check_redirect` and `check_verifier`. The theorem covers a public client without credentials and an omitted `redirect_uri` under OAuth 2.1. It also covers a code that a confidential client got under OAuth 2.0 without PKCE. In every case, the request must pass all three checks.
  - Proof: [`proofs/replies.lyr`](../proofs/replies.lyr)

### Requests that change nothing

- `expired_unused_changes_nothing`: A request with an expired and unused code changes nothing.
  - Proof: [`proofs/expired.lyr`](../proofs/expired.lyr)
- `stranger_changes_nothing`: A request from a client other than the original one changes nothing, even for a used code.
  - Proof: [`proofs/stranger_properties.lyr`](../proofs/stranger_properties.lyr)
- `owner_wrong_redirect_changes_nothing` and `owner_wrong_verifier_changes_nothing`: A request from the original client with a mismatched `redirect_uri` or `code_verifier` changes nothing, even for a used code.
  - Proof: [`proofs/owner_mismatch.lyr`](../proofs/owner_mismatch.lyr)
- `owner_wrong_redirect_is_invalid_grant`: The original client passes `check_client` and sends a mismatched `redirect_uri`. Unless `check_verifier` returns `verifier_unpaired`, the rules return `invalid_grant` and change nothing.
  - Proof: [`proofs/owner_mismatch.lyr`](../proofs/owner_mismatch.lyr)
- `owner_wrong_verifier_is_invalid_grant`: The original client passes `check_client` and sends a mismatched `code_verifier` for a code with a `code_challenge`. Unless `check_redirect` returns `redirect_missing`, the rules return `invalid_grant` and change nothing.
  - Proof: [`proofs/owner_mismatch.lyr`](../proofs/owner_mismatch.lyr)
- `owner_missing_verifier_is_invalid_grant` and `owner_missing_verifier_changes_nothing`: These theorems cover a request in which the original client presents a code with a `code_challenge` without `code_verifier`. The request changes nothing. If `check_client` accepts the client and `redirect_uri` is not missing, the rules return `invalid_grant`.
  - Proof: [`proofs/owner_mismatch.lyr`](../proofs/owner_mismatch.lyr)
- `owner_omitted_redirect_is_invalid_request` and `owner_omitted_redirect_changes_nothing`: These theorems cover a request in which the original client presents a code issued under OAuth 2.0 without `redirect_uri`. If `check_client` accepts the client, the rules return `invalid_request`. The request changes nothing, whether or not `check_client` accepts the client.
  - Proof: [`proofs/owner_mismatch.lyr`](../proofs/owner_mismatch.lyr)
- `owner_unpaired_verifier_is_invalid_request` and `owner_unpaired_verifier_changes_nothing`: These theorems cover a request from the original client for which `check_verifier` returns `verifier_unpaired`. The request changes nothing. If `check_client` accepts the client, the rules return `invalid_request`.
  - Proof: [`proofs/owner_mismatch.lyr`](../proofs/owner_mismatch.lyr)
- `confidential_client_needs_authentication`: When the original client is confidential and requests an exchange without credentials, the rules return `invalid_client` and change nothing.
  - Proof: [`proofs/owner_mismatch.lyr`](../proofs/owner_mismatch.lyr)

### Replies

- `accepted_only_on_exchange`: The rules accept an exchange request only if they exchange an unused code.
  - Proof: [`proofs/replies.lyr`](../proofs/replies.lyr)
- `unauthenticated_gets_invalid_client`: An exchange request with failed client authentication, `unauthenticated`, gets `invalid_client` and changes nothing. The theorem does not cover a request without credentials, `no_credentials`.
  - Proof: [`proofs/replies.lyr`](../proofs/replies.lyr)

### PKCE

- `oauth_2_1_requires_pkce` and `public_client_requires_pkce`: For a code issued under OAuth 2.1 and for a code of a public client, `check_verifier` never returns `verifier_allowed` for an exchange without `code_verifier`. This holds whether or not the code records a `code_challenge`.
  - Proof: [`proofs/pkce.lyr`](../proofs/pkce.lyr)
- `oauth_2_1_issue_requires_challenge`, `public_client_issue_requires_challenge` and `issue_without_nonce_requires_challenge`: Without a `code_challenge`, `check_issue` returns `challenge_missing` for OAuth 2.1, for a public client and for an authorization request without `nonce`.
  - Proof: [`proofs/pkce.lyr`](../proofs/pkce.lyr)
- `missing_challenge_issues_nothing`: When `check_issue` returns `challenge_missing`, `rule` returns `invalid_request` and issues no code.
  - Proof: [`proofs/pkce.lyr`](../proofs/pkce.lyr)

### Access tokens

[Rules](rules.md#access-tokens) describes `judge_access` and `grant_access`. The theorems hold for every combination of the two states.

- `revoked_token_is_refused`: `judge_access` refuses a revoked token.
  - Proof: [`proofs/access_refusals.lyr`](../proofs/access_refusals.lyr)
- `expired_token_is_refused`: `judge_access` refuses a token when the current time has reached its expiry time.
  - Proof: [`proofs/access_refusals.lyr`](../proofs/access_refusals.lyr)
- `ended_session_token_is_refused` and `unknown_session_token_is_refused`: `judge_access` refuses a token whose session has ended or has no record.
  - Proof: [`proofs/access_refusals.lyr`](../proofs/access_refusals.lyr)
- `unissued_token_is_refused` and `token_without_terms_is_refused`: `judge_access` refuses a token that has not been issued or has no recorded terms.
  - Proof: [`proofs/access_refusals.lyr`](../proofs/access_refusals.lyr)
- `live_token_is_accepted`: `judge_access` accepts an active token that has not expired and whose session is ongoing. The rules therefore do not refuse every token.
  - Proof: [`proofs/access_refusals.lyr`](../proofs/access_refusals.lyr)
- `replayed_code_token_is_refused`: Once the rules record a replay of a code, `judge_access` refuses every token issued from the code.
  - Proof: [`proofs/access_replays.lyr`](../proofs/access_replays.lyr)
- `granted_token_ends_in_time`: Suppose that `grant_access` decides on a token without terms. Once the longest lifetime has passed since that time, `judge_access` refuses the token.
  - Proof: [`proofs/access_lifetime.lyr`](../proofs/access_lifetime.lyr)
- `refused_lifetime_grants_nothing` and `ended_session_grants_nothing`: `grant_access` grants nothing for a lifetime that `check_lifetime` does not allow, or for an ended session.
  - Proof: [`proofs/access_lifetime.lyr`](../proofs/access_lifetime.lyr)
- `recorded_terms_are_kept`: `grant_access` grants nothing for a token that already has terms, so a grant never extends the lifetime of a token.
  - Proof: [`proofs/access_lifetime.lyr`](../proofs/access_lifetime.lyr)

### ID Tokens

[Rules](rules.md#id-tokens) describes `respond` and the state. The theorems hold in any state. `requested_nonce_reaches_id_token` also covers every sequence of later commands and exchanges.

- `refused_exchange_issues_no_id_token`: If `rule` does not accept an exchange, `respond` returns its verdict without an ID Token.
  - Proof: [`proofs/identity_claims.lyr`](../proofs/identity_claims.lyr)
- `allowed_exchange_issues_id_token`: If `rule` accepts an exchange and the lifetime is allowed, `respond` returns an ID Token. The rules therefore do not refuse every ID Token.
  - Proof: [`proofs/identity_claims.lyr`](../proofs/identity_claims.lyr)
- `disallowed_lifetime_withholds_response`: If `rule` accepts an exchange but the lifetime is not allowed, `respond` returns `response_withheld`.
  - Proof: [`proofs/identity_claims.lyr`](../proofs/identity_claims.lyr)
- `id_token_is_for_client_of_code`: The audience of an ID Token is the client that received the code.
  - Proof: [`proofs/identity_claims.lyr`](../proofs/identity_claims.lyr)
- `id_token_is_issued_now`: The issue time of an ID Token is the clock in the state.
  - Proof: [`proofs/identity_claims.lyr`](../proofs/identity_claims.lyr)
- `id_token_expires_after_issue` and `id_token_lifetime_is_limited`: The expiry time of an ID Token is later than its issue time and does not exceed the issue time plus the longest lifetime.
  - Proof: [`proofs/identity_claims.lyr`](../proofs/identity_claims.lyr)
- `requested_nonce_reaches_id_token`: Suppose that the rules issue a code for a request with a nonce. Whatever commands and exchanges follow, an ID Token for the code has the same nonce. An ID Token for a request without a nonce has none.
  - Proof: [`proofs/identity_history.lyr`](../proofs/identity_history.lyr)

### Client registration

These theorems are about the functions that judge a [client registration](rules.md#client-registration). The functions do not use the state of the model.

- `relative_uri_is_refused`, `fragment_is_refused` and `wildcard_is_refused`: The rules refuse a URI that is not absolute, a URI with a fragment and a URI with a wildcard.
  - Proof: [`proofs/registration_refusals.lyr`](../proofs/registration_refusals.lyr)
- `scheme_without_period_is_refused`: The rules refuse a URI whose scheme is neither `https` nor `http` and has no period.
  - Proof: [`proofs/registration_refusals.lyr`](../proofs/registration_refusals.lyr)
- `http_outside_loopback_is_refused` and `web_http_is_refused`: The rules refuse an `http` URI whose host is `other_host`. For a web application, the rules refuse an `http` URI with any host.
  - Proof: [`proofs/registration_refusals.lyr`](../proofs/registration_refusals.lyr)
- `public_client_cannot_omit_pkce` and `oauth_2_1_client_cannot_omit_pkce`: The rules refuse a declaration that allows a public client or an OAuth 2.1 client to omit PKCE.
  - Proof: [`proofs/registration_refusals.lyr`](../proofs/registration_refusals.lyr)
- `public_client_cannot_have_secret`, `public_client_cannot_have_key` and `confidential_client_needs_method`: The rules refuse `client_secret` and `client_key` for a public client. They also refuse a confidential client without an authentication method.
  - Proof: [`proofs/registration_refusals.lyr`](../proofs/registration_refusals.lyr)
- `native_credentials_are_warned`: The rules warn about a confidential native application that uses `client_secret` or `client_key`.
  - Proof: [`proofs/registration_refusals.lyr`](../proofs/registration_refusals.lyr)
- `web_private_scheme_is_warned`: For a web application, the rules warn about a URI whose scheme is neither `https` nor `http` and has a period, if the URI has no fragment and no wildcard.
  - Proof: [`proofs/registration_refusals.lyr`](../proofs/registration_refusals.lyr)
- `refused_pkce_refuses_client`, `refused_method_refuses_client` and `missing_redirect_uris_refuse_client`: `judge_client` returns `refused` if the PKCE check refuses, if the check of the authentication method refuses or if the client has no redirect URI.
  - Proof: [`proofs/registration_refusals.lyr`](../proofs/registration_refusals.lyr)
- `refused_uri_refuses_client` and `refused_client_stays_refused`: A refused URI makes the result of `judge_uri` `refused`. A later URI does not change `refused`.
  - Proof: [`proofs/registration_refusals.lyr`](../proofs/registration_refusals.lyr)
- `refused_omission_never_issues`: If the registration check refuses a declaration that allows a client of a version and a client kind to omit PKCE, `check_issue` returns `challenge_missing` for a request without `code_challenge`, with or without `nonce`.
  - Proof: [`proofs/registration_refusals.lyr`](../proofs/registration_refusals.lyr)
- `discouraged_omission_issues_with_nonce`: If the registration check only warns about a declaration that allows a client to omit PKCE, `check_issue` returns `issue_allowed` for a request with `nonce` and without `code_challenge`.
  - Proof: [`proofs/registration_refusals.lyr`](../proofs/registration_refusals.lyr)
- `https_web_uri_is_clean`, `native_loopback_address_uri_is_clean`, `native_scheme_with_period_uri_is_clean`, `confidential_web_client_is_clean` and `confidential_web_client_with_key_is_clean`: These examples get `nothing_found`.
  - Proof: [`proofs/registration_examples.lyr`](../proofs/registration_examples.lyr)
- `native_localhost_uri_is_warned` and `omitted_pkce_of_confidential_oauth_2_0_client_is_warned`: These examples get `warned`.
  - Proof: [`proofs/registration_examples.lyr`](../proofs/registration_examples.lyr)

The theorems `refused_omission_never_issues` and `discouraged_omission_issues_with_nonce` show that the registration check is consistent with the decision to issue a code, `check_issue`.

### Authorization request

These theorems are about `check_request`, which judges an [authorization request](rules.md#authorization-request).

- `missing_client_id_is_refused`, `repeated_client_id_is_refused` and `unknown_client_id_is_refused`: The rules return `client_refused` for a missing, repeated or unknown `client_id`, whatever `redirect_uri` contains.
  - Proof: [`proofs/request_refusals.lyr`](../proofs/request_refusals.lyr)
- `missing_redirect_uri_is_refused`, `repeated_redirect_uri_is_refused` and `differing_uri_is_refused`: For a registered client, the rules return `redirect_refused` for a missing, repeated or differing `redirect_uri`.
  - Proof: [`proofs/request_refusals.lyr`](../proofs/request_refusals.lyr)
- `same_uri_may_redirect`: For a registered client, the rules return `may_redirect` for a registered URI.
  - Proof: [`proofs/request_refusals.lyr`](../proofs/request_refusals.lyr)
- `web_application_needs_same_port` and `port_outside_loopback_is_refused`: The rules return `redirect_refused` for a port difference in a web application and for a port difference with `other_host`.
  - Proof: [`proofs/request_refusals.lyr`](../proofs/request_refusals.lyr)
- `native_port_needs_http_loopback`: The rules return `redirect_refused` for a port difference in a native application if the scheme is not `http`, whatever the host is.
  - Proof: [`proofs/request_refusals.lyr`](../proofs/request_refusals.lyr)
- `native_loopback_port_may_vary` and `native_localhost_port_may_vary`: For a native application, the rules allow a port difference in an `http` URI with a loopback address or `localhost`.
  - Proof: [`proofs/request_refusals.lyr`](../proofs/request_refusals.lyr)
