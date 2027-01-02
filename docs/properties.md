# Properties

English | [日本語](ja/properties.md)

This document describes the main theorems proved about the rules. It also describes the model and the terms that the theorems use.

## Model

The model starts from an empty state and runs one command at a time. There are three kinds of command:

- `issue_code`: issue a code
- `exchange_code`: request an exchange
- `pass_time`: advance the clock

Apart from the state, the proofs keep a history of the exchanges and replays of each code. [`proofs/history.lyr`](../proofs/history.lyr) defines this history. The rules cannot read it.

The rules for the [limit on sign-in attempts](#limit-on-sign-in-attempts) have their own state, `attempt_state`. The proofs keep a history of the admitted and returned attempts of each source and each pair. [`proofs/attempts_counted.lyr`](../proofs/attempts_counted.lyr) defines this history, and the rules cannot read it. `source_admissions_stay_within_the_limit`, `pair_admissions_stay_within_the_limit`, `source_counts_stay_within_the_limit` and `pair_counts_stay_within_the_limit` rely on a start from `initial_attempts`.

Only `at_most_once`, `replayed_tokens_are_revoked`, `never_overwritten`, `replayed_code_token_is_refused` and `bound_user_is_session_user` rely on the model starting from an empty state. `owner_replay_is_detected`, the theorems about requests that change nothing, the theorems about replies and the other theorems about access tokens hold in any state, whether or not the model can reach the state. The general theorems about sessions, sign-in, sign-out and the users of codes and tokens also hold in any state. One exception is `session_that_was_never_shown_is_not_closed`, which is about a sequence of logout commands that starts with an empty `logouts`. `answer_ends_only_a_session_shown_to_its_browser` is about the same kind of sequence. The theorems in [Requests after the end of a session](#requests-after-the-end-of-a-session) are about sequences that can start in any state. The theorems in [Users of sessions and codes](#users-of-sessions-and-codes) are also about sequences that can start in any state, but `bound_user_is_session_user` is about sequences that start from an empty state. The [examples of sign-in](#examples-of-sign-in) and the [examples of sign-out](#examples-of-sign-out) are theorems about specific states and values.

## Terms

- Code: an authorization code
- Original client: the client that received the code
- Replay: a presentation of a used code
- Terms: the session and the expiry time recorded for an access token
- Binding: the client, the user, the session and the sign-in time that `login_rule` records for a code
- Hint: the `id_token_hint` of a logout request
- Trusted hint: a hint that passes the [checks of `id_token_hint`](rules.md#checks-of-id_token_hint)
- Valid session: a session with which the rules treat the user as signed in
- Attempt: a sign-in attempt for which the host checks a password
- Source: the origin of an attempt, as the host identifies it
- Pair: a source together with a user
- Reservation: an attempt that the rules have admitted
- Window: the period in which the rules count attempts. It has ended when the current time has reached its end
- Limit: the number of counted attempts at which the rules admit no more
- Round: a number of a record that increases when a correct password clears the record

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

[Rules](rules.md#id-tokens) describes `respond` and the state. The theorems hold in any state. `requested_nonce_reaches_id_token` also covers every sequence of later commands and exchanges, with any state of sign-in at each exchange.

- `refused_exchange_issues_no_id_token`: If `exchange_for_user` does not accept an exchange, `respond` returns its verdict without an ID Token.
  - Proof: [`proofs/identity_claims.lyr`](../proofs/identity_claims.lyr)
- `allowed_exchange_issues_id_token`: If `exchange_for_user` accepts an exchange and the lifetime is allowed, `respond` returns an ID Token. The rules therefore do not refuse every ID Token.
  - Proof: [`proofs/identity_lifetimes.lyr`](../proofs/identity_lifetimes.lyr)
- `disallowed_lifetime_withholds_response`: If `exchange_for_user` accepts an exchange but the lifetime is not allowed, `respond` returns `response_withheld`.
  - Proof: [`proofs/identity_lifetimes.lyr`](../proofs/identity_lifetimes.lyr)
- `id_token_is_for_client_of_code`: The audience of an ID Token is the client that received the code.
  - Proof: [`proofs/identity_claims.lyr`](../proofs/identity_claims.lyr)
- `id_token_is_issued_now`: The issue time of an ID Token is the clock in the state.
  - Proof: [`proofs/identity_claims.lyr`](../proofs/identity_claims.lyr)
- `id_token_expires_after_issue` and `id_token_lifetime_is_limited`: The expiry time of an ID Token is later than its issue time and does not exceed the issue time plus the longest lifetime.
  - Proof: [`proofs/identity_lifetimes.lyr`](../proofs/identity_lifetimes.lyr)
- `withheld_response_changes_nothing`: Applying `response_withheld` does not change the state.
  - Proof: [`proofs/identity_refusals.lyr`](../proofs/identity_refusals.lyr)
- `id_token_names_bound_user`: The `subject` of an ID Token is the user in the binding of the code.
  - Proof: [`proofs/identity_users.lyr`](../proofs/identity_users.lyr)
- `id_token_has_bound_authentication_time`: The `authenticated_at` of an ID Token is the time of the sign-in in the binding of the code.
  - Proof: [`proofs/identity_users.lyr`](../proofs/identity_users.lyr)
- `id_token_has_bound_session`: The `session` of an ID Token is the session in the binding of the code.
  - Proof: [`proofs/identity_users.lyr`](../proofs/identity_users.lyr)
- `id_token_session_is_running_for_subject`: The `session` of an ID Token has not ended, and its user is the `subject`.
  - Proof: [`proofs/identity_users.lyr`](../proofs/identity_users.lyr)
- `code_without_binding_gets_no_id_token` and `code_bound_to_other_client_gets_no_id_token`: `respond` returns no ID Token for a code without a binding or for a code whose binding names another client.
  - Proof: [`proofs/identity_refusals.lyr`](../proofs/identity_refusals.lyr)
- `finished_session_gets_no_id_token` and `session_of_other_user_gets_no_id_token`: `respond` returns no ID Token when the session in the binding has ended or belongs to another user.
  - Proof: [`proofs/identity_refusals.lyr`](../proofs/identity_refusals.lyr)
- `requested_nonce_reaches_id_token`: Suppose that the rules issue a code for a request with a nonce. Whatever commands and exchanges follow, an ID Token for the code has the same nonce. An ID Token for a request without a nonce has none.
  - Proof: [`proofs/identity_requests.lyr`](../proofs/identity_requests.lyr)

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
- `other_user_session_is_closed`: A user signs in while the Cookie has an ongoing session of another user. The theorem covers the first `sign_in` of a sign-in in progress that has not expired, from the same browser, with a matching Cookie secret and an unused candidate number. The sign-in in progress has opened no session yet, or the session that it opened is in the state and has not finished. The rules then finish the session of the Cookie.
  - Proof: [`proofs/login_other_user.lyr`](../proofs/login_other_user.lyr)
- `sign_in_is_refused_once_its_session_is_over` and `consent_is_refused_once_its_session_is_over`: Suppose that the session which a sign-in in progress opened earlier has finished or is not in the state. `sign_in` and `answer_consent` then return `stale_login`. The effect changes no session and no sign-in in progress and allows no code, and applying it leaves the state of sign-in unchanged. These theorems cover the case that `other_user_session_is_closed` excludes. In that case the session of the other user continues.
  - Proof: [`proofs/login_over.lyr`](../proofs/login_over.lyr)
- `finished_session_is_over` and `missing_session_is_over`: The check that the two theorems above use treats a finished session and a session that is not in the state as over.
  - Proof: [`proofs/login_over.lyr`](../proofs/login_over.lyr)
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
  - Proof: [`proofs/ownership_exchanges.lyr`](../proofs/ownership_exchanges.lyr)
- `backed_exchange_is_unchanged`: If `rule` would exchange the code and `backing_of` returns `backed`, `exchange_for_user` returns the same result as `rule`.
  - Proof: [`proofs/ownership_exchanges.lyr`](../proofs/ownership_exchanges.lyr)
- `replay_is_unchanged`: If `rule` records a replay, `exchange_for_user` returns the same result as `rule`.
  - Proof: [`proofs/ownership_exchanges.lyr`](../proofs/ownership_exchanges.lyr)

### UserInfo

[Rules](rules.md#userinfo) describes `answer_userinfo`. The general theorems hold in any state. In these theorems, the code of an access token is bound to a user when the state records the token with its code and the binding of that code names the user.

- `claims_come_from_bearer`: If `answer_userinfo` returns claims, `judge_bearer` accepts the token and returns the user of the claims.
  - Proof: [`proofs/userinfo_answers.lyr`](../proofs/userinfo_answers.lyr)
- `claims_name_bound_user`: If `answer_userinfo` returns claims, the claims name the user that is recorded for the code of the token. The theorem assumes that the state records the token with its code and the binding of that code.
  - Proof: [`proofs/userinfo_answers.lyr`](../proofs/userinfo_answers.lyr)
- `issuance_binds_token`: Right after an exchange for which `respond` issues an ID Token, the code of the access token is bound to the user in `sub` of the ID Token.
  - Proof: [`proofs/userinfo_subjects.lyr`](../proofs/userinfo_subjects.lyr)
- `bound_code_keeps_its_binding` and `logout_keeps_code_binding`: Applying the result of any command of `login_rule` or `logout_rule` does not change the user to whom a code is already bound.
  - Proof: [`proofs/login_bindings.lyr`](../proofs/login_bindings.lyr)
- `step_keeps_token_bound`: One operation keeps this binding from any state. The operation is a command of `rule`, an exchange with `respond`, a command of `login_rule` or a command of `logout_rule`. These operations include issuance, exchange, revocation by a replay, the passing of time, sign-in, consent and sign-out.
  - Proof: [`proofs/userinfo_steps.lyr`](../proofs/userinfo_steps.lyr)
- `bound_token_claims_name_bound_user`: In a state with this binding, if `answer_userinfo` returns claims for the token, the claims name the bound user.
  - Proof: [`proofs/userinfo_subjects.lyr`](../proofs/userinfo_subjects.lyr)
- `userinfo_subject_matches_id_token`: Suppose that `respond` issues an ID Token for an exchange, and any number of the operations of `step_keeps_token_bound` follow in any order. If `answer_userinfo` then returns claims for the access token of the exchange, the user of the claims is the user in `sub` of the ID Token. The sequence starts from any state. The theorem shows nothing when `answer_userinfo` refuses the token.
  - Proof: [`proofs/userinfo_history.lyr`](../proofs/userinfo_history.lyr)
- `example_is_issued`, `example_exchange_reaches`, `example_pass_reaches`, `example_join_reaches`, `example_is_answered` and `example_history_reaches`: These theorems are about specific states and values. `example_is_issued` shows that an exchange issues an ID Token. `example_exchange_reaches` gives the state after the exchange. `example_pass_reaches` gives the state after the clock advances. `example_join_reaches` gives the state after another user signs in without the Cookie secret of the first session. `example_is_answered` shows that UserInfo returns the same user as the ID Token in the last state. The last state of each step is the same definition as the first state of the next step, and [`proofs/userinfo_example_states.lyr`](../proofs/userinfo_example_states.lyr) defines these states. `example_history_reaches` shows that the sequence of the two operations reaches the last state from the state right after the exchange.
  - Proof: [`proofs/userinfo_example_exchange.lyr`](../proofs/userinfo_example_exchange.lyr), [`proofs/userinfo_example_join.lyr`](../proofs/userinfo_example_join.lyr), [`proofs/userinfo_examples.lyr`](../proofs/userinfo_examples.lyr) and [`proofs/userinfo_history_examples.lyr`](../proofs/userinfo_history_examples.lyr)

No proof applies `userinfo_subject_matches_id_token` directly to the example, because the check of such a proof exceeds the capacity of the Lyren checker. The first state of the example is a value written by hand. No theorem shows that the rules can reach this state from an empty state.

Section 5.3.2 of OpenID Connect Core requires the client to compare `sub` of the UserInfo response with `sub` of the ID Token. By `userinfo_subject_matches_id_token`, this check does not fail for claims that the rules return after any sequence of operations that follows the exchange. The theorems compare the numbers of users, so the host must convert both numbers to `sub` in the same way.

### Destination after sign-out

[Rules](rules.md#destination-after-sign-out) describes `choose_departure`. The theorems hold for every `departure_request` that satisfies the stated conditions.

- `unverified_hint_is_refused`, `hint_of_other_algorithm_is_refused`, `hint_of_other_key_is_refused` and `hint_of_other_issuer_is_refused`: `choose_departure` refuses a request whose readable hint has an unverified signature, another algorithm, another key or another issuer.
  - Proof: [`proofs/logout_departures.lyr`](../proofs/logout_departures.lyr)
- `unreadable_hint_is_refused`: `choose_departure` refuses a request with an unreadable hint.
  - Proof: [`proofs/logout_departures.lyr`](../proofs/logout_departures.lyr)
- `unregistered_uri_is_refused`: `choose_departure` refuses a request whose URI is `return_uri_unregistered`.
  - Proof: [`proofs/logout_departures.lyr`](../proofs/logout_departures.lyr)
- `other_client_id_is_refused`: `choose_departure` refuses a request with a trusted hint whose `client_id` differs from the audience of the hint.
  - Proof: [`proofs/logout_departures.lyr`](../proofs/logout_departures.lyr)
- `uri_of_other_client_is_refused`: `choose_departure` refuses a request with a trusted hint and a registered URI when `registered` differs from the audience of the hint.
  - Proof: [`proofs/logout_departures.lyr`](../proofs/logout_departures.lyr)
- `only_the_named_client_is_returned_to`: If `choose_departure` returns the user to a client, the request has a trusted hint and that client is its audience.
  - Proof: [`proofs/logout_departures.lyr`](../proofs/logout_departures.lyr)
- `request_without_hint_never_returns`: A request with `no_hint` never returns the user to a client.
  - Proof: [`proofs/logout_departures.lyr`](../proofs/logout_departures.lyr)
- `registered_uri_of_named_client_is_returned_to`: The rules return the user to the audience of a trusted hint if `client_id` is omitted or equals the audience, `registered` is the audience and the URI is `return_uri_registered`. The rules therefore do not refuse every return.
  - Proof: [`proofs/logout_departures.lyr`](../proofs/logout_departures.lyr)

No theorem covers a hint without `sub` or with `unusable_audience`.

### Confirmation of sign-out

[Rules](rules.md#sign-out) describes `logout_rule`. In these theorems, a "record" is the record in `logouts` for the number of the logout request in the command.

- `request_closes_no_session`: A `request_logout` never ends a session.
  - Proof: [`proofs/logout_answers.lyr`](../proofs/logout_answers.lyr)
- `refused_request_changes_nothing`: When `choose_departure` refuses a logout request, `logout_rule` returns `logout_refused` and changes nothing.
  - Proof: [`proofs/logout_answers.lyr`](../proofs/logout_answers.lyr)
- `signed_in_user_is_asked`: When `choose_departure` accepts a logout request, the request has a valid session and no record exists, `logout_rule` returns `confirmation_page` with the session of the request. This holds with or without a hint.
  - Proof: [`proofs/logout_answers.lyr`](../proofs/logout_answers.lyr)
- `request_without_user_completes`: When `choose_departure` accepts a logout request and the request has no valid session, `logout_rule` returns `logout_complete` with the destination and changes nothing.
  - Proof: [`proofs/logout_answers.lyr`](../proofs/logout_answers.lyr)
- `answer_to_unknown_request_changes_nothing`: An answer without a record gets `stale_logout` and changes nothing.
  - Proof: [`proofs/logout_answers.lyr`](../proofs/logout_answers.lyr)
- `answer_from_other_browser_changes_nothing`: An answer whose browser differs from the browser of the record gets `stale_logout` and changes nothing.
  - Proof: [`proofs/logout_answers.lyr`](../proofs/logout_answers.lyr)
- `answer_after_expiry_changes_nothing`: An answer after the current time has reached the expiry time of the record gets `stale_logout` and changes nothing.
  - Proof: [`proofs/logout_answers.lyr`](../proofs/logout_answers.lyr)
- `canceled_logout_closes_no_session` and `canceled_logout_never_returns`: An answer with `logout_canceled` ends no session and never returns the user to a client.
  - Proof: [`proofs/logout_answers.lyr`](../proofs/logout_answers.lyr)
- `changed_session_closes_no_session`: When a record exists and the answer has a valid session other than the session of the record, the answer ends no session.
  - Proof: [`proofs/logout_answers.lyr`](../proofs/logout_answers.lyr)
- `changed_session_is_asked_about`: The rules return `confirmation_page` again, with the session of the answer, when all of the following are true. The record is in `awaiting_answer` and has not expired. The answer is `logout_confirmed` from the browser of the record. The answer has a valid session other than the session of the record.
  - Proof: [`proofs/logout_answers.lyr`](../proofs/logout_answers.lyr)
- `only_the_target_is_closed`: When a record exists, the only session that an answer can end is the session of the record.
  - Proof: [`proofs/logout_answers.lyr`](../proofs/logout_answers.lyr)
- `only_the_shown_session_is_closed`: In any state, the only session that an answer can end is the session in `shown`.
  - Proof: [`proofs/logout_answers.lyr`](../proofs/logout_answers.lyr)
- `session_that_was_never_shown_is_not_closed`: In any sequence of logout commands, the rules never end a session that they have not shown on a confirmation page. The sequence starts with an empty `logouts` and uses one lifetime of a confirmation. The time and the state of sign-in may change in any way between the steps. The theorem assumes that `shown` of every answer is a session of a confirmation page that the rules returned in an earlier step. This assumption is about the browser of the user, and the rules do not check it.
  - Proof: [`proofs/logout_history.lyr`](../proofs/logout_history.lyr)
- `answer_ends_only_a_session_shown_to_its_browser`: After any sequence of logout commands, an answer can only end a session that the rules have shown on a confirmation page to the browser of the answer. The sequence starts with an empty `logouts`. The time, the lifetime and the state of sign-in may change in any way between the steps. The theorem assumes nothing about the page of the answer, so it also covers forged answers.
  - Proof: [`proofs/browser_confirmations.lyr`](../proofs/browser_confirmations.lyr)
- `confirmed_logout_finishes_the_session`: A confirmation finishes the session of the record when all of the following are true. The record is in `awaiting_answer` and has not expired. The answer is `logout_confirmed` from the browser of the record. The session of the record is `session_running`. `shown` is the session of the record. The session number in the answer is the session of the record.
  - Proof: [`proofs/logout_answers.lyr`](../proofs/logout_answers.lyr)
- `confirmed_logout_without_user_finishes_the_session`: A confirmation finishes the session of the record when all of the following are true. The record is in `awaiting_answer` and has not expired. The answer is `logout_confirmed` from the browser of the record. The session of the record is `session_running`. `shown` is the session of the record. The answer has no valid session.
  - Proof: [`proofs/logout_answers.lyr`](../proofs/logout_answers.lyr)
- `finished_session_stays_finished_after_logout`: A finished session stays finished when the result of any command of `logout_rule` is applied with `apply_logout`.
  - Proof: [`proofs/logout_answers.lyr`](../proofs/logout_answers.lyr)

### Requests after the end of a session

These theorems cover every sequence of commands of `login_rule` and `logout_rule`, in any order and of any length. The sequence includes requests from several tabs, repeated requests and requests of an attacker. It starts in any state in which the session has finished. The time, the lifetimes and the state of `rule` may change in any way between the commands. [Threat model](threat-model.md) describes the model.

- `ended_session_never_resumes`: After every sequence, the session is still finished.
  - Proof: [`proofs/browser_ended_sessions.lyr`](../proofs/browser_ended_sessions.lyr)
- `ended_session_code_is_never_exchanged`: After every sequence, `exchange_for_user` does not accept a code whose binding names the session.
  - Proof: [`proofs/browser_ended_codes.lyr`](../proofs/browser_ended_codes.lyr)
- `ended_session_never_gets_id_token`: After every sequence, `respond` issues no ID Token for a code whose binding names the session.
  - Proof: [`proofs/browser_ended_id_tokens.lyr`](../proofs/browser_ended_id_tokens.lyr)
- `ended_session_bearer_is_always_refused`: After every sequence, `judge_bearer` refuses an access token if the binding of its code names the session.
  - Proof: [`proofs/browser_ended_tokens.lyr`](../proofs/browser_ended_tokens.lyr)

The last three theorems read the binding of the code in the state after the sequence. `code_binding_never_changes` shows that a binding stays the same.

The following examples show that these refusals occur. In both, the session of the code has finished:

- `code_of_ended_session_passes_the_other_checks`: `rule` accepts the exchange, because it does not check the session.
  - Proof: [`proofs/browser_ended_examples.lyr`](../proofs/browser_ended_examples.lyr)
- `code_of_ended_session_is_refused`: `exchange_for_user` returns `invalid_grant` for the same request.
  - Proof: [`proofs/browser_ended_examples.lyr`](../proofs/browser_ended_examples.lyr)

### Users of sessions and codes

These theorems cover the same kind of sequence as [Requests after the end of a session](#requests-after-the-end-of-a-session). Such a sequence consists of commands of `login_rule` and `logout_rule`, in any order and of any length. The sequence includes requests of several users and several browsers.

- `session_user_never_changes`: If a session is ongoing both before and after a sequence, its user is the same.
  - Proof: [`proofs/browser_session_users.lyr`](../proofs/browser_session_users.lyr)
- `login_browser_and_client_never_change`: The browser and the client in the record of a sign-in in progress are the same after every sequence.
  - Proof: [`proofs/browser_login_starts.lyr`](../proofs/browser_login_starts.lyr)
- `code_binding_never_changes`: The binding of a code is the same after every sequence.
  - Proof: [`proofs/browser_code_bindings.lyr`](../proofs/browser_code_bindings.lyr)
- `bound_user_is_session_user`: Take any sequence that starts from an empty state. If the session in the binding of a code is ongoing after the sequence, the user of the session is the user in the binding.
  - Proof: [`proofs/browser_bound_users.lyr`](../proofs/browser_bound_users.lyr)

The following examples show that the conditions of the theorems can be met. Each example starts from the resulting state of the previous example. The first example starts from an empty state. An example that puts the three requests into one sequence exceeds the capacity of the checker, so we have not proved it.

- `request_starts_a_sign_in`, `sign_in_opens_a_session` and `consent_binds_a_code`: The examples show the following steps in order. A request creates the record of a sign-in. A sign-in of user 5 opens session 2. A consent binds code 4 to session 2 and user 5.
  - Proof: [`proofs/browser_flow_examples.lyr`](../proofs/browser_flow_examples.lyr)

### Limit on sign-in attempts

[Rules](rules.md#limit-on-sign-in-attempts) describes `attempt_rule`. The theorems about a sequence of operations allow any command and any time at each step. In these sequences only the rules change the records, so the theorems do not cover a host that changes or deletes a record.

- `source_admissions_stay_within_the_limit`: In one window, the rules admit at most `source_limit` attempts of a source. The theorem assumes a `window` of at least 1, a sequence that starts from `initial_attempts` and the same limits and the same `window` at every step.
  - Proof: [`proofs/attempts_admissions.lyr`](../proofs/attempts_admissions.lyr)
- `pair_admissions_stay_within_the_limit`: In one period of a pair, the number of admitted attempts minus the number of returned attempts is at most `pair_limit`. A period ends when a correct password clears the pair or when an admitted attempt gets a window with another end. The count of admitted attempts starts again in the next period. The theorem assumes a `window` of at least 1, a sequence that starts from `initial_attempts` and the same limits and the same `window` at every step.
  - Proof: [`proofs/attempts_admissions.lyr`](../proofs/attempts_admissions.lyr)
- `source_counts_stay_within_the_limit` and `pair_counts_stay_within_the_limit`: The count in the record of a source never exceeds `source_limit`, and the count in the record of a pair never exceeds `pair_limit`. The theorems assume a sequence that starts from `initial_attempts` and the same limits and the same `window` at every step.
  - Proof: [`proofs/attempts_history.lyr`](../proofs/attempts_history.lyr)
- `a_limit_of_zero_admits_nothing` and `a_pair_limit_of_zero_admits_nothing`: With a `source_limit` of 0 or a `pair_limit` of 0, the rules admit no attempt in any state at any time, even after a window ends.
  - Proof: [`proofs/attempts_properties.lyr`](../proofs/attempts_properties.lyr)
- `an_admission_needs_room_on_both_sides`: The rules admit an attempt only if the counts of the source and of the pair are both below their limits.
  - Proof: [`proofs/attempts_rules.lyr`](../proofs/attempts_rules.lyr)
- `a_full_source_is_refused_with_its_end` and `a_full_pair_is_refused_with_its_end`: A source at its limit gets `attempt_limited` with the end of its window. If the source is below its limit, a pair at its limit gets `attempt_limited` with the end of the window of the pair. Both refusals store nothing.
  - Proof: [`proofs/attempts_rules.lyr`](../proofs/attempts_rules.lyr)
- `a_refusal_changes_nothing`: A command that gets `attempt_limited` changes nothing.
  - Proof: [`proofs/attempts_rules.lyr`](../proofs/attempts_rules.lyr)
- `an_admitted_attempt_writes_both_records`: An admitted attempt stores both the record of the source and the record of the pair. Each stored record has a count that is 1 higher than the count that the rules judged, with the same end and the same round.
  - Proof: [`proofs/attempts_properties.lyr`](../proofs/attempts_properties.lyr)
- `a_first_attempt_of_a_source_starts_its_window` and `a_first_attempt_of_a_pair_starts_its_window`: Suppose that a source or a pair has no record. An admitted attempt then stores a record with a count of 1 and a round of 0. The end of its window is the current time plus `window`.
  - Proof: [`proofs/attempts_properties.lyr`](../proofs/attempts_properties.lyr)
- `an_admission_counts_one_at_the_source` and `an_admission_counts_one_at_the_pair`: Suppose that the window of a record is running and the record counts at least one attempt. An admitted attempt then adds 1 to the count and keeps the end and the round.
  - Proof: [`proofs/attempts_properties.lyr`](../proofs/attempts_properties.lyr)
- `a_running_window_is_kept`, `an_ended_window_starts_again` and `a_window_with_nothing_counted_starts_again`: These theorems are about the record that the rules use to judge a reservation. The rules use the stored record unchanged if its window is running and it counts at least one attempt. They use a new window with a count of 0 if the window has ended or the record counts no attempt. The new window keeps the round. The rules store the record only when they admit the attempt.
  - Proof: [`proofs/attempts_rules.lyr`](../proofs/attempts_rules.lyr)
- `a_source_window_never_moves_back`: No command moves the end of the window of a source to an earlier time, if the record counts at least one attempt.
  - Proof: [`proofs/attempts_windows.lyr`](../proofs/attempts_windows.lyr)
- `a_source_limit_lifts_when_its_window_ends` and `a_pair_limit_lifts_when_its_window_ends`: Suppose that a record is at its limit and the limit is at least 1. Once its window has ended, the rules admit an attempt if the other record is below its limit at that time. The theorems consider the same records at both times.
  - Proof: [`proofs/attempts_properties.lyr`](../proofs/attempts_properties.lyr)
- `other_sources_are_kept` and `other_pairs_are_kept`: A command does not change the record of a source from which it reserves no attempt. It does not change the record of a pair that it does not name.
  - Proof: [`proofs/attempts_properties.lyr`](../proofs/attempts_properties.lyr)
- `clearing_keeps_the_sources` and `returning_keeps_the_sources`: `clear_failures` and `return_attempt` change no record of a source.
  - Proof: [`proofs/attempts_rules.lyr`](../proofs/attempts_rules.lyr)
- `clearing_opens_a_new_round`: `clear_failures` for a pair with a record gets `failures_cleared`. The stored record has a count of 0, the same end and a round that is 1 higher.
  - Proof: [`proofs/attempts_rules.lyr`](../proofs/attempts_rules.lyr)
- `clearing_a_pair_without_a_record_stores_an_ended_window`: `clear_failures` for a pair without a record gets `failures_cleared`. The stored record has a count of 0, the current time as its end and a round of 0.
  - Proof: [`proofs/attempts_rules.lyr`](../proofs/attempts_rules.lyr)
- `a_return_in_its_own_window_counts_one_off`: Suppose that the record of a pair counts at least one attempt and its window is running. A return with the same end and the same round gets `attempt_returned`. The stored count is 1 lower, and the end and the round do not change.
  - Proof: [`proofs/attempts_returns.lyr`](../proofs/attempts_returns.lyr)
- `an_ended_window_takes_nothing_back`, `another_window_takes_nothing_back`, `another_round_takes_nothing_back`, `a_pair_without_a_record_takes_nothing_back` and `an_empty_count_takes_nothing_back`: A return gets `nothing_returned` and stores nothing in each of the following cases. The end in the command has been reached. The end or the round differs from the record. The pair has no record. The record counts no attempt.
  - Proof: [`proofs/attempts_rules.lyr`](../proofs/attempts_rules.lyr)
- `rounds_never_fall`: In any sequence of operations, the record of a pair does not disappear and its round never decreases. The theorem assumes the same limits and the same `window` at every step.
  - Proof: [`proofs/attempts_rounds.lyr`](../proofs/attempts_rounds.lyr)
- `nothing_is_returned_after_a_clear` and `a_reservation_from_before_a_clear_is_never_returned`: After a correct password for a pair, no later return of a reservation made before it lowers a count. This holds after any further operations. The first theorem takes a return whose round is not later than the round of the record at the time of the correct password. The second takes the end and the round of a record that the pair had before. Both theorems assume the same limits and the same `window` at every step.
  - Proof: [`proofs/attempts_rounds.lyr`](../proofs/attempts_rounds.lyr)

### Examples of confirmation pages

These examples show one request and one answer for specific values. They show that a browser can meet the conditions of `answer_ends_only_a_session_shown_to_its_browser`.

- `request_shows_the_session`: A logout request of browser 7 gets the confirmation page for session 2.
  - Proof: [`proofs/browser_confirmation_examples.lyr`](../proofs/browser_confirmation_examples.lyr)
- `page_is_seen_by_its_browser` and `page_is_not_seen_by_another_browser`: The model records this page for browser 7 and not for browser 8.
  - Proof: [`proofs/browser_confirmation_examples.lyr`](../proofs/browser_confirmation_examples.lyr)
- `answer_ends_the_shown_session`: The answer of browser 7 ends session 2.
  - Proof: [`proofs/browser_confirmation_examples.lyr`](../proofs/browser_confirmation_examples.lyr)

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
  - Proof: [`proofs/login_earlier_examples.lyr`](../proofs/login_earlier_examples.lyr)
- `sign_in_sent_twice_after_expiry_keeps_the_spare_session`: The earlier session has expired. The first resent sign-in ends it and opens a session at the spare number. The second resent sign-in keeps that session and returns the consent page.
  - Proof: [`proofs/login_resend_examples.lyr`](../proofs/login_resend_examples.lyr)
- `sign_in_sent_again_keeps_the_spare_number`: The candidate number is in use at the first sign-in, so the rules open a session at the spare number. A resent sign-in keeps the spare number.
  - Proof: [`proofs/login_spare_examples.lyr`](../proofs/login_spare_examples.lyr)
- `cookie_session_of_the_same_user_is_closed_when_the_earlier_one_is_kept`: A resent sign-in keeps the earlier session and ends the session of the Cookie, which belongs to the same user and has another number.
  - Proof: [`proofs/login_earlier_examples.lyr`](../proofs/login_earlier_examples.lyr)
- `earlier_session_is_closed_by_a_new_sign_in_of_the_same_user` and `earlier_session_is_closed_by_a_sign_in_of_another_user`: A sign-in in progress has returned to the sign-in page. The next sign-in ends the session that it opened earlier, whether the same user or another user signs in.
  - Proof: [`proofs/login_earlier_examples.lyr`](../proofs/login_earlier_examples.lyr)
- `other_user_stays_signed_in_when_the_sign_in_is_over`: The session that a sign-in in progress opened has finished, and the Cookie has an ongoing session of another user. `sign_in` returns `stale_login` and the session of the other user continues. This example shows why `other_user_session_is_closed` needs its condition on the earlier session.
  - Proof: [`proofs/login_over_examples.lyr`](../proofs/login_over_examples.lyr)
- `consent_allowed_on_another_session_closes_the_earlier_one` and `consent_denied_on_another_session_closes_the_earlier_one`: The consent answer arrives with the Cookie of another ongoing session than the one that the sign-in opened. Both when the user allows and when the user denies consent, the rules end the earlier session.
  - Proof: [`proofs/login_consent_examples.lyr`](../proofs/login_consent_examples.lyr)

### Examples of sign-out

These theorems state the results of `logout_rule` for specific states and values. They are not general properties.

- `request_shows_the_confirmation_page`, `confirmation_returns_to_the_client` and `confirmation_ends_the_session`: A request with a trusted hint and a valid session leads to the confirmation page. The confirmation returns the user to the client and ends the session.
  - Proof: [`proofs/logout_examples.lyr`](../proofs/logout_examples.lyr)
- `request_without_session_returns_at_once` and `request_without_hint_stays`: Without a session, a request with a trusted hint returns the user to the client at once. A request without a hint gets `stays`.
  - Proof: [`proofs/logout_examples.lyr`](../proofs/logout_examples.lyr)
- `request_with_a_used_number_is_refused`: A second request with the same number and a valid session gets `logout_number_in_use`.
  - Proof: [`proofs/logout_examples.lyr`](../proofs/logout_examples.lyr)
- `cancel_shows_the_cancel_page` and `cancel_without_a_proven_session_stays`: A cancellation leads to the cancel page. A cancellation with `session_unproven` gets `stays`.
  - Proof: [`proofs/logout_examples.lyr`](../proofs/logout_examples.lyr)
- `confirmation_sent_twice_returns_again` and `confirmation_sent_twice_with_another_session_is_stale`: After a confirmation has ended the session, a second confirmation returns the user to the client again. With another valid session it gets `stale_logout`.
  - Proof: [`proofs/logout_repeats.lyr`](../proofs/logout_repeats.lyr)
- `old_page_does_not_end_the_other_session`, `old_page_is_answered_with_the_new_page` and `new_page_ends_the_other_session`: Suppose that the rules have asked again about another session. A second confirmation from the old page with that session ends no session and gets the confirmation page for that session. A confirmation from the new page ends that session.
  - Proof: [`proofs/logout_repeats.lyr`](../proofs/logout_repeats.lyr)
- `cancel_after_the_confirmation_is_stale` and `confirmation_after_the_cancel_is_stale`: A cancellation after a confirmation and a confirmation after a cancellation get `stale_logout`.
  - Proof: [`proofs/logout_repeats.lyr`](../proofs/logout_repeats.lyr)

### Examples of the limit on sign-in attempts

These theorems state the results of the [rules for sign-in attempts](rules.md#limit-on-sign-in-attempts) for specific states and values. They are not general properties.

- `one_below_the_limit_of_the_pair_is_admitted`, `the_limit_of_the_pair_is_refused` and `the_limit_of_the_source_is_refused_with_its_own_end`: A pair one attempt below its limit is admitted. A pair at its limit is refused. A source at its limit is refused with the end of the window of the source.
  - Proof: [`proofs/attempts_examples.lyr`](../proofs/attempts_examples.lyr)
- `a_limit_of_zero_refuses_the_first_attempt`: With a `source_limit` of 0, the rules refuse the first attempt.
  - Proof: [`proofs/attempts_examples.lyr`](../proofs/attempts_examples.lyr)
- `the_first_attempt_starts_the_window`, `a_window_still_runs_one_second_before_its_end` and `a_window_ends_at_its_end`: A number without a record gets a new window. A window is still running one unit of time before its end and has ended at its end.
  - Proof: [`proofs/attempts_examples.lyr`](../proofs/attempts_examples.lyr)
- `the_first_attempt_is_counted_on_both_sides` and `a_source_and_a_pair_with_one_number_stay_apart`: The first admitted attempt is counted for the source and for the pair. A source and a pair with the same number have separate records.
  - Proof: [`proofs/attempts_rule_examples.lyr`](../proofs/attempts_rule_examples.lyr)
- `the_right_password_keeps_the_end_and_opens_a_round` and `a_window_cleared_in_one_second_starts_again`: A correct password keeps the end of the window and adds 1 to the round. An attempt at the same time as the correct password starts a new window. In this example the new window has the same end as the previous one.
  - Proof: [`proofs/attempts_clear_examples.lyr`](../proofs/attempts_clear_examples.lyr)
- `an_attempt_from_before_the_clear_is_not_returned` and `an_attempt_of_the_new_round_is_returned`: The end in the command equals the end of the record in both examples. An attempt of an earlier round is not returned. An attempt of the current round is returned.
  - Proof: [`proofs/attempts_clear_examples.lyr`](../proofs/attempts_clear_examples.lyr)
- `a_returned_attempt_is_counted_off`, `an_attempt_is_not_returned_when_its_window_ends` and `nothing_is_returned_from_an_empty_count`: A return in a running window lowers the count. A return at the end of the window, or from a count of 0, returns nothing.
  - Proof: [`proofs/attempts_return_examples.lyr`](../proofs/attempts_return_examples.lyr)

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
- `relative_post_logout_uri_is_refused`, `post_logout_fragment_is_refused`, `post_logout_wildcard_is_refused`, `post_logout_http_is_refused` and `post_logout_scheme_without_period_is_refused`: For a post-logout redirect URI, the rules refuse a URI that is not absolute, a URI with a fragment, a URI with a wildcard, every `http` URI, and a URI whose scheme is neither `https` nor `http` and has no period.
  - Proof: [`proofs/registration_post_logout.lyr`](../proofs/registration_post_logout.lyr)
- `web_post_logout_private_scheme_is_warned`: For a web application, the rules warn about a post-logout redirect URI whose scheme is neither `https` nor `http` and has a period, if the URI has no fragment and no wildcard.
  - Proof: [`proofs/registration_post_logout.lyr`](../proofs/registration_post_logout.lyr)
- `refused_post_logout_uri_refuses_client` and `refused_client_stays_refused_after_post_logout_uri`: A refused post-logout redirect URI makes the result of `judge_post_logout_uri` `refused`. A later URI does not change `refused`.
  - Proof: [`proofs/registration_post_logout.lyr`](../proofs/registration_post_logout.lyr)
- `https_post_logout_uri_is_clean` and `native_private_post_logout_scheme_is_clean`: These examples get `nothing_found`.
  - Proof: [`proofs/registration_post_logout.lyr`](../proofs/registration_post_logout.lyr)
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

### Discovery

These theorems are about `metadata_of`, which decides the [Discovery](rules.md#discovery) metadata.

- `published_basic_is_accepted` and `accepted_basic_is_published`: A published document lists `client_secret_basic` if and only if the configuration accepts `client_secret_basic`.
  - Proof: [`proofs/metadata_support.lyr`](../proofs/metadata_support.lyr)
- `published_none_is_accepted` and `accepted_public_is_published`: A published document lists `none` if and only if the configuration accepts `none`.
  - Proof: [`proofs/metadata_support.lyr`](../proofs/metadata_support.lyr)
- `refusing_both_is_rejected`, `rejected_refuses_basic` and `rejected_refuses_public_clients`: The rules reject the publication if and only if the configuration accepts neither method.
  - Proof: [`proofs/metadata_rejections.lyr`](../proofs/metadata_rejections.lyr)
- `basic_method_has_accepted_client` and `none_method_has_accepted_client`: Each published method has a client declaration for which `judge_client` returns `nothing_found`. The declaration for `client_secret_basic` is a confidential client with `client_secret`. The declaration for `none` is a public client with `no_client_authentication`.
  - Proof: [`proofs/metadata_clients.lyr`](../proofs/metadata_clients.lyr)
