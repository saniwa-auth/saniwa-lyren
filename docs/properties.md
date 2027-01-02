# Properties

English | [日本語](ja/properties.md)

This document describes the main theorems proved about the rules. It also describes the model and the terms that the theorems use.

## Model

The model starts from an empty state and runs one command at a time. There are three kinds of command:

- `issue_code`: issue a code
- `exchange_code`: request an exchange
- `pass_time`: advance the clock

Apart from the state, the proofs keep a history of the exchanges and replays of each code. [`proofs/history.lyr`](../proofs/history.lyr) defines this history. The rules cannot read it.

Only `at_most_once`, `replayed_tokens_are_revoked`, `never_overwritten` and `replayed_code_token_is_refused` rely on the model starting from an empty state. `owner_replay_is_detected`, the theorems about requests that change nothing, the theorems about replies and the other theorems about access tokens hold in any state, whether or not the model can reach the state. The general theorems about sessions, sign-in and the users of codes and tokens also hold in any state. The [examples of sign-in](#examples-of-sign-in) are theorems about specific states and values.

## Terms

- Code: an authorization code
- Original client: the client that received the code
- Replay: a presentation of a used code
- Terms: the session and the expiry time recorded for an access token
- Binding: the client, the user, the session and the sign-in time that `login_rule` records for a code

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

### Sessions

[Rules](rules.md#sessions) describes the states and the deadlines of a session.

- `finished_session_is_nobody` and `unproven_session_is_nobody`: The rules treat no one as signed in when the session has finished or the Cookie secret does not match.
  - Proof: [`proofs/login_endings.lyr`](../proofs/login_endings.lyr)
- `idle_session_is_nobody` and `old_session_is_nobody`: The rules treat no one as signed in once the current time has reached either deadline of the session.
  - Proof: [`proofs/login_endings.lyr`](../proofs/login_endings.lyr)
- `finished_session_stays_finished`: A finished session stays finished when the effect of any command of `login_rule` is applied.
  - Proof: [`proofs/login_endings.lyr`](../proofs/login_endings.lyr)
- `signed_out_session_is_finished`: Applying the effect of `sign_out` to an ongoing session finishes the session.
  - Proof: [`proofs/login_endings.lyr`](../proofs/login_endings.lyr)
- `touch_keeps_expiry`: `touch_session` does not change the deadline counted from sign-in.
  - Proof: [`proofs/login_sessions.lyr`](../proofs/login_sessions.lyr)
- `new_session_has_no_consent`: A session that `start_session` creates has no consent.
  - Proof: [`proofs/login_sessions.lyr`](../proofs/login_sessions.lyr)
- `taken_numbers_open_no_session`: When neither the candidate number nor the spare number is unused, `open_new` opens no session.
  - Proof: [`proofs/login_sessions.lyr`](../proofs/login_sessions.lyr)
- `other_user_session_is_closed`: A user signs in while the Cookie has an ongoing session of another user. The theorem covers the first `sign_in` of a sign-in in progress that has not expired, from the same browser, with a matching Cookie secret and an unused candidate number. The rules then finish the session of the Cookie.
  - Proof: [`proofs/login_sessions.lyr`](../proofs/login_sessions.lyr)

### Codes allowed at sign-in

[Rules](rules.md#sign-in-and-consent) describes `login_rule`. In these theorems, "allows no code" means that the effect of `login_rule` records no binding.

- `request_without_user_allows_no_code` and `consent_without_user_allows_no_code`: `request_login` and `answer_consent` allow no code when no one is signed in.
  - Proof: [`proofs/login_codes.lyr`](../proofs/login_codes.lyr)
- `request_without_consent_allows_no_code`: `request_login` allows no code when the signed-in user has not given consent to the client.
  - Proof: [`proofs/login_codes.lyr`](../proofs/login_codes.lyr)
- `request_for_sign_in_allows_no_code` and `request_for_consent_allows_no_code`: `request_login` allows no code when `prompt` is `login` or `consent`.
  - Proof: [`proofs/login_codes.lyr`](../proofs/login_codes.lyr)
- `request_for_other_user_allows_no_code`: `request_login` allows no code when the signed-in user is not the expected user.
  - Proof: [`proofs/login_codes.lyr`](../proofs/login_codes.lyr)
- `request_with_old_sign_in_allows_no_code`: `request_login` allows no code when the time since sign-in exceeds `max_age` or `max_age` is 0.
  - Proof: [`proofs/login_codes.lyr`](../proofs/login_codes.lyr)
- `silent_request_shows_no_sign_in_page` and `silent_request_shows_no_consent_page`: With a `prompt` of `none`, `request_login` returns neither the sign-in page nor the consent page.
  - Proof: [`proofs/login_codes.lyr`](../proofs/login_codes.lyr)
- `consent_from_other_browser_allows_no_code` and `consent_after_expiry_allows_no_code`: `answer_consent` allows no code for an answer from another browser or after the sign-in in progress has expired.
  - Proof: [`proofs/login_codes.lyr`](../proofs/login_codes.lyr)
- `consent_before_sign_in_allows_no_code` and `consent_after_done_allows_no_code`: `answer_consent` allows no code for a sign-in in progress that still waits for the user or is complete.
  - Proof: [`proofs/login_codes.lyr`](../proofs/login_codes.lyr)
- `consent_by_other_user_allows_no_code`: `answer_consent` allows no code when the signed-in user is not the user who signed in for this sign-in in progress.
  - Proof: [`proofs/login_codes.lyr`](../proofs/login_codes.lyr)
- `denied_consent_allows_no_code`: `answer_consent` allows no code when the user denies consent.
  - Proof: [`proofs/login_codes.lyr`](../proofs/login_codes.lyr)
- `sign_in_allows_no_code` and `sign_out_allows_no_code`: `sign_in` and `sign_out` never allow a code.
  - Proof: [`proofs/login_codes.lyr`](../proofs/login_codes.lyr)

The theorems do not cover a code that the host issues without checking its binding. No rule connects `login_rule` with `issue_code`.

### Users of codes and tokens

[Rules](rules.md#users-of-codes-and-tokens) describes `exchange_for_user` and `judge_bearer`.

- `finished_session_bearer_is_refused`: `judge_bearer` refuses a token when the session in the binding of its code has finished.
  - Proof: [`proofs/ownership_refusals.lyr`](../proofs/ownership_refusals.lyr)
- `other_user_bearer_is_refused`: `judge_bearer` refuses a token when the session in the binding is ongoing but belongs to another user.
  - Proof: [`proofs/ownership_refusals.lyr`](../proofs/ownership_refusals.lyr)
- `other_session_bearer_is_refused`: `judge_bearer` refuses a token whose terms record a session other than the session in the binding.
  - Proof: [`proofs/ownership_refusals.lyr`](../proofs/ownership_refusals.lyr)
- `unbound_bearer_is_refused`: `judge_bearer` refuses a token whose code has no binding.
  - Proof: [`proofs/ownership_refusals.lyr`](../proofs/ownership_refusals.lyr)
- `refused_access_is_refused`: `judge_bearer` refuses a token that `judge_access` refuses with the result of `access_view`.
  - Proof: [`proofs/ownership_refusals.lyr`](../proofs/ownership_refusals.lyr)
- `backed_bearer_is_accepted`: `judge_bearer` returns the user of the binding if `judge_access` accepts the token and the client, the session and the user match the binding. The session must be ongoing. The rules therefore do not refuse every token.
  - Proof: [`proofs/ownership_refusals.lyr`](../proofs/ownership_refusals.lyr)
- `unbacked_exchange_is_refused`: `rule` would exchange the code, but `backing_of` returns `unbacked`. Then `exchange_for_user` returns `invalid_grant` with no event. `backing_of` returns `unbacked` for a missing binding, another client, a session that is not ongoing or a session of another user.
  - Proof: [`proofs/ownership_refusals.lyr`](../proofs/ownership_refusals.lyr)
- `backed_exchange_is_unchanged`: If `rule` would exchange the code and `backing_of` returns `backed`, `exchange_for_user` returns the same result as `rule`.
  - Proof: [`proofs/ownership_refusals.lyr`](../proofs/ownership_refusals.lyr)
- `replay_is_unchanged`: If `rule` records a replay, `exchange_for_user` returns the same result as `rule`.
  - Proof: [`proofs/ownership_refusals.lyr`](../proofs/ownership_refusals.lyr)

### Examples of sign-in

These theorems state the results of `login_rule` and `read_prompt` for specific states and values. They are not general properties.

- `first_request_shows_the_sign_in_page`, `sign_in_shows_the_consent_page` and `consent_allows_a_code`: Starting from `initial_login`, a request leads to the sign-in page, the sign-in to the consent page and the consent to a code.
  - Proof: [`proofs/login_examples.lyr`](../proofs/login_examples.lyr)
- `second_request_allows_a_code_without_a_page`, `sign_out_ends_the_session` and `request_after_sign_out_shows_the_sign_in_page`: The flow continues. A second request gets a code without a page, `sign_out` ends the session and the next request leads to the sign-in page.
  - Proof: [`proofs/login_examples.lyr`](../proofs/login_examples.lyr)
- `sign_in_of_max_age_is_accepted`, `sign_in_over_max_age_shows_the_sign_in_page` and `max_age_zero_shows_the_sign_in_page`: An elapsed time equal to `max_age` gets a code. A longer elapsed time and a `max_age` of 0 lead to the sign-in page.
  - Proof: [`proofs/login_examples.lyr`](../proofs/login_examples.lyr)
- `silent_request_without_user_is_login_required` and `silent_request_without_consent_is_consent_needed`: With a `prompt` of `none`, a request without a signed-in user gets `login_required`. A request without consent gets `consent_needed`.
  - Proof: [`proofs/login_examples.lyr`](../proofs/login_examples.lyr)
- `wrong_password_is_refused`: A `sign_in` with a wrong password gets `wrong_password`.
  - Proof: [`proofs/login_examples.lyr`](../proofs/login_examples.lyr)
- `none_with_another_prompt_conflicts`: `read_prompt` returns `prompt_conflict` for `none` with another value.
  - Proof: [`proofs/login_examples.lyr`](../proofs/login_examples.lyr)
- `resent_sign_in_keeps_the_session`: A sign-in that is sent again before the consent answer keeps the session.
  - Proof: [`proofs/login_examples.lyr`](../proofs/login_examples.lyr)
