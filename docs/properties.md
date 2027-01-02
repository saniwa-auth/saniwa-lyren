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
- `taken_numbers_open_no_session`: When neither the candidate number nor the spare number is unused, `open_new` returns no number for a session.
  - Proof: [`proofs/login_sessions.lyr`](../proofs/login_sessions.lyr)
- `replaced_cookie_session_is_closed`: Suppose that the Cookie secret matches, the Cookie has an ongoing session and `sign_in` records another number for the sign-in in progress. Applying the effect finishes the session of the Cookie.
  - Proof: [`proofs/login_sessions.lyr`](../proofs/login_sessions.lyr)
- `replaced_earlier_session_is_closed`: Suppose that the session which a sign-in in progress opened earlier is ongoing and `sign_in` records another number for it. Applying the effect finishes the earlier session.
  - Proof: [`proofs/login_earlier_session.lyr`](../proofs/login_earlier_session.lyr)
- `expired_session_is_not_kept`: When the earlier session is past a deadline, `keep_session` does not keep it and decides in the same way as `enter_session`.
  - Proof: [`proofs/login_replacing.lyr`](../proofs/login_replacing.lyr)
- `sign_in_sent_again_keeps_the_session`: Suppose that `sign_in` returns the consent page, and the host sends the same `sign_in` again after applying the effect, with no other command in between. The sign-in in progress and the session that it records are still within their deadlines. The rules then return the consent page, keep the session number and change no session.
  - Proof: [`proofs/login_resending.lyr`](../proofs/login_resending.lyr)
- `other_user_session_is_closed`: A user signs in while the Cookie has an ongoing session of another user. The theorem covers the first `sign_in` of a sign-in in progress that has not expired, from the same browser, with a matching Cookie secret and an unused candidate number. The rules then finish the session of the Cookie.
  - Proof: [`proofs/login_other_user.lyr`](../proofs/login_other_user.lyr)
- `allowed_consent_closes_the_replaced_session`: Suppose that `answer_consent` returns `code_allowed`, and that the session which the sign-in in progress opened earlier is ongoing and has another number than the session of the answer. Applying the effect finishes the earlier session.
  - Proof: [`proofs/login_consent.lyr`](../proofs/login_consent.lyr)
- `denied_consent_closes_the_replaced_session`: Suppose that `answer_consent` returns `access_denied`, the Cookie secret matches and the Cookie has an ongoing session. If the session which the sign-in in progress opened earlier is ongoing and has another number, applying the effect finishes it.
  - Proof: [`proofs/login_consent.lyr`](../proofs/login_consent.lyr)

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
- `none_with_another_demand_conflicts`: `read_prompt` returns `prompt_conflict` when `none` appears with a request for sign-in, a request for consent or any other value.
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

- `viewed_session_has_the_login_status`: In the `access_state` that `access_view` builds for a session number, the status of that number is the result of `status_of` for the session in the state of sign-in.
  - Proof: [`proofs/ownership_refusals.lyr`](../proofs/ownership_refusals.lyr)
- `finished_session_bearer_is_refused`: `judge_bearer` refuses a token when the session in the binding of its code has finished.
  - Proof: [`proofs/ownership_refusals.lyr`](../proofs/ownership_refusals.lyr)
- `other_user_bearer_is_refused`: `judge_bearer` refuses a token when the session in the binding is ongoing but belongs to another user.
  - Proof: [`proofs/ownership_refusals.lyr`](../proofs/ownership_refusals.lyr)
- `other_session_bearer_is_refused`: `judge_bearer` refuses a token whose terms record a session other than the session in the binding.
  - Proof: [`proofs/ownership_refusals.lyr`](../proofs/ownership_refusals.lyr)
- `unbound_bearer_is_refused`: `judge_bearer` refuses a token whose code has no binding.
  - Proof: [`proofs/ownership_refusals.lyr`](../proofs/ownership_refusals.lyr)
- `refused_access_is_refused`: Suppose that `judge_access` refuses a token with the result of `access_view` for the session in the terms of the token. `judge_bearer` then refuses the token. A token without terms also meets the condition.
  - Proof: [`proofs/ownership_refusals.lyr`](../proofs/ownership_refusals.lyr)
- `backed_bearer_is_accepted`: Suppose that `judge_access` accepts a token with the result of `access_view` for the session in its terms. If the client, the session and the user match the binding and the session is ongoing, `judge_bearer` returns the user of the binding. The rules therefore do not refuse every token.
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
- `none_with_another_prompt_conflicts` and `none_with_sign_in_conflicts`: `read_prompt` returns `prompt_conflict` for `none` with another value and for `none` with a request for sign-in.
  - Proof: [`proofs/login_examples.lyr`](../proofs/login_examples.lyr)
- `resent_sign_in_keeps_the_session`: A sign-in that is sent again before the consent answer keeps the session. In this example the session is within its deadlines and has the candidate number.
  - Proof: [`proofs/login_examples.lyr`](../proofs/login_examples.lyr)
- `resent_sign_in_after_expiry_opens_a_new_session`: A sign-in that is sent again after a deadline of the earlier session ends that session and opens a session with another number.
  - Proof: [`proofs/login_examples.lyr`](../proofs/login_examples.lyr)
- `sign_in_sent_twice_after_expiry_keeps_the_spare_session`: The earlier session has expired. The first resent sign-in ends it and opens a session at the spare number. The second resent sign-in keeps that session and returns the consent page.
  - Proof: [`proofs/login_resend_examples.lyr`](../proofs/login_resend_examples.lyr)
- `sign_in_sent_again_keeps_the_spare_number`: The candidate number is in use at the first sign-in, so the rules open a session at the spare number. A resent sign-in keeps the spare number.
  - Proof: [`proofs/login_resend_examples.lyr`](../proofs/login_resend_examples.lyr)
- `cookie_session_of_the_same_user_is_closed_when_the_earlier_one_is_kept`: A resent sign-in keeps the earlier session and ends the session of the Cookie, which belongs to the same user and has another number.
  - Proof: [`proofs/login_examples.lyr`](../proofs/login_examples.lyr)
- `earlier_session_is_closed_by_a_new_sign_in_of_the_same_user` and `earlier_session_is_closed_by_a_sign_in_of_another_user`: A sign-in in progress has returned to the sign-in page. The next sign-in ends the session that it opened earlier, whether the same user or another user signs in.
  - Proof: [`proofs/login_examples.lyr`](../proofs/login_examples.lyr)
- `consent_allowed_on_another_session_closes_the_earlier_one` and `consent_denied_on_another_session_closes_the_earlier_one`: The consent answer arrives with the Cookie of another ongoing session than the one that the sign-in opened. Both when the user allows and when the user denies consent, the rules end the earlier session.
  - Proof: [`proofs/login_consent_examples.lyr`](../proofs/login_consent_examples.lyr)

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
