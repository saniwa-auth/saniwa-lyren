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
