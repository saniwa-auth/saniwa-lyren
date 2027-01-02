# Rules

English | [日本語](ja/rules.md)

This document describes the structure of the rules in `spec/` and how they handle code issuance, exchange requests, the use of access tokens, sessions, sign-in, consent and sign-out. [Properties](properties.md) defines the terms.

## Structure

The function `rule` takes a state and a command. It returns a reply and at most one event. A separate function, `apply`, applies the event to the state. The first state is `initial`.

- [`spec/model.lyr`](../spec/model.lyr): the types of states, commands, events and replies, and `initial`
- [`spec/rules.lyr`](../spec/rules.lyr): `rule`
- [`spec/issue.lyr`](../spec/issue.lyr): the function `check_issue`
- [`spec/redemption.lyr`](../spec/redemption.lyr): the decision function `decide` and the functions `check_client`, `check_redirect` and `check_verifier`
- [`spec/apply.lyr`](../spec/apply.lyr): `apply`
- [`spec/access.lyr`](../spec/access.lyr): the rules for [access tokens](#access-tokens), which have their own state
- [`spec/session.lyr`](../spec/session.lyr): the rules for [sessions](#sessions)
- [`spec/prompts.lyr`](../spec/prompts.lyr): the [decision for a request](#decision-for-a-request)
- [`spec/login.lyr`](../spec/login.lyr): the function `login_rule` for [sign-in and consent](#sign-in-and-consent)
- [`spec/ownership.lyr`](../spec/ownership.lyr): the checks of the [users of codes and tokens](#users-of-codes-and-tokens)
- [`spec/departure.lyr`](../spec/departure.lyr): the function `choose_departure` for the [destination after sign-out](#destination-after-sign-out)
- [`spec/logout.lyr`](../spec/logout.lyr): the function `logout_rule` for [sign-out](#sign-out)

The generator does not yet support `spec/session.lyr`, `spec/prompts.lyr`, `spec/login.lyr`, `spec/ownership.lyr`, `spec/departure.lyr` and `spec/logout.lyr`, so no generated code contains these rules.

`apply` changes the state as follows:

- `code_issued`: adds an unused code
- `code_exchanged`: marks the code as used and adds an active token
- `replay_detected`: revokes the token issued from the code
- `time_passed`: advances the clock by one

## Host

The host is the program that calls the rules. The host chooses the numbers of codes and tokens. The host also supplies facts about each request.

When a code is issued, the host supplies these facts:

- the client that receives the code
- the expiry time of the code
- the OAuth version
- the client kind, `confidential` or `public`
- whether the authorization request contained `code_challenge`
- whether the authorization request contained `nonce`

For an exchange request, the host supplies these facts:

- the client that sends the request
- the result of client authentication: success, no credentials or failure
- whether the request contained `redirect_uri`, and the result of the comparison
- whether the request contained `code_verifier`, and the result of the check

The host also keeps the clock in the state up to date. The rules compare this clock with the expiry time of a code.

The host reports missing credentials as they are. The rules decide whether the client needs them.

## Replies

- `accepted`: the rules accept the command
- `invalid_client`: client authentication failed, or a confidential client sent no credentials for its own code
- `invalid_grant`: the rules reject the exchange of the code. A request without `code_verifier` for a code with a `code_challenge` also gets this value
- `invalid_request`: a required parameter is missing, or `code_verifier` does not pair with `code_challenge`. The exchange cases apply to the original client that `check_client` accepts. The rules return this value in these cases
  - A code issue lacks a required `code_challenge`.
  - An exchange request for an OAuth 2.0 code lacks `redirect_uri`.
  - An exchange request has a `code_verifier`, but the code has no `code_challenge`.
  - The code has no `code_challenge` and the exchange request has no `code_verifier`, although PKCE is required.
- `host_reused_number`: the host chose a code or token number that is already in use. It is not an error for the client

## Code issuance

The rules record these facts with a code:

- the client
- the expiry time
- the OAuth version
- the client kind
- whether the authorization request contained `code_challenge`

An exchange request uses the recorded values. A later change to the client registration therefore does not affect an issued code.

The function `check_issue` decides whether the rules can issue the code. It takes four arguments:

- `oauth_version`: `oauth_2_0` or `oauth_2_1`
- `client_kind`: `confidential` or `public`
- `code_challenge`: `with_challenge` or `without_challenge`
- `nonce_presence`: `with_nonce` or `without_nonce`

The function returns `issue_allowed` or `challenge_missing`:

- With a `code_challenge`, the function always returns `issue_allowed`.
- Without a `code_challenge`, the function returns `issue_allowed` only for `oauth_2_0`, `confidential` and `with_nonce`. Every other case gets `challenge_missing`.

For `challenge_missing`, `rule` returns `invalid_request` and changes nothing. `rule` makes this check before it checks whether the code number is in use.

## Exchange requests

```mermaid
flowchart TD
    request["exchange_code"] --> issued{"Has the code been issued?"}
    issued -- No --> unknown{"Did client authentication fail?"}
    unknown -- Yes --> unknownClient["invalid_client<br/>no event"]
    unknown -- No --> unknownGrant["invalid_grant<br/>no event"]
    issued -- "Yes: unused or used" --> authentication

    subgraph decision["decide"]
        authentication{"Does check_client accept the client?"}
        client{"Is it the original client?"}
        missing{"Is there redirect_missing or verifier_unpaired?"}
        mismatch{"Is there redirect_mismatch or verifier_mismatch?"}
        status{"Is the code used?"}
        time{"Has the code expired?"}
        authentication -- Yes --> client
        client -- Yes --> missing
        missing -- No --> mismatch
        mismatch -- No --> status
        status -- No --> time
    end

    authentication -- No --> rejectClient["reject_client<br/>invalid_client<br/>no event"]
    client -- No --> rejectGrant["reject_grant<br/>invalid_grant<br/>no event"]
    missing -- Yes --> rejectRequest["reject_request<br/>invalid_request<br/>no event"]
    mismatch -- Yes --> rejectGrant
    time -- Yes --> rejectGrant
    status -- Yes --> replay["report_replay<br/>invalid_grant<br/>replay_detected"]
    time -- No --> redeem["redeem"]
    redeem --> free{"Is the token number free?"}
    free -- Yes --> accepted["accepted<br/>code_exchanged"]
    free -- No --> reused["host_reused_number<br/>no event"]
```

## The decision function `decide`

`decide` takes six facts. `redirect_check` and `verifier_check` have three values. The other four facts have two values. The list follows the order of the parameters and names each parameter by its type.

1. `client_check`: whether the rules accept the client. The values are `client_accepted` and `client_rejected`. The rules derive this fact with [`check_client`](#the-function-check_client).
2. `client_match`: whether the requesting client is the original client. The values are `same_client` and `different_client`. The rules compare the two clients.
3. `code_status`: whether the code has been used. The values are `code_unused` and `code_redeemed`. The rules read this fact from the state.
4. `redirect_check`: the result of the `redirect_uri` check. The values are `redirect_allowed`, `redirect_mismatch` and `redirect_missing`. The rules derive this fact with [`check_redirect`](#the-function-check_redirect).
5. `verifier_check`: the result of the `code_verifier` check. The values are `verifier_allowed`, `verifier_mismatch` and `verifier_unpaired`. The rules derive this fact with [`check_verifier`](#the-function-check_verifier).
6. `timeliness`: whether the code is still valid. The values are `in_time` and `expired`. The rules return `in_time` if the current time is less than the expiry time of the code.

The function returns one of five results:

- `redeem`: exchange the code
- `report_replay`: record a replay
- `reject_client`: reject the client
- `reject_grant`: reject the code
- `reject_request`: reject the request

## The function `check_client`

`check_client` takes three arguments:

- `client_match`: whether the requesting client is the original client. The values are `same_client` and `different_client`.
- `client_kind`: the client kind recorded for the code. The values are `confidential` and `public`.
- `client_authentication`: the result of client authentication. The values are `authenticated`, `no_credentials` and `unauthenticated`. The value `no_credentials` means that the request sent no credentials. The value `unauthenticated` means that authentication failed.

The function returns `client_accepted` or `client_rejected`:

- For `authenticated`, the function returns `client_accepted`.
- For `unauthenticated`, the function returns `client_rejected`.
- For `no_credentials` from the original client, the function returns `client_accepted` for a public client and `client_rejected` for a confidential client.
- For `no_credentials` from another client, the function returns `client_accepted`.

The recorded kind belongs to the original client, so the rules cannot use it to judge another client. `decide` then compares the clients and returns `reject_grant` for another client. The reply is `invalid_grant`.

## The function `check_redirect`

`check_redirect` takes two arguments:

- `oauth_version`: the OAuth version recorded for the code. The values are `oauth_2_0` and `oauth_2_1`.
- `redirect_match`: the result of the comparison. The values are `same_redirect_uri`, `different_redirect_uri` and `no_redirect_uri`. The value `no_redirect_uri` means that the request did not contain `redirect_uri`.

The function returns `redirect_allowed`, `redirect_mismatch` or `redirect_missing`.

## The function `check_verifier`

`check_verifier` takes four arguments:

- `oauth_version`: the OAuth version recorded for the code. The values are `oauth_2_0` and `oauth_2_1`.
- `client_kind`: the client kind recorded for the code. The values are `confidential` and `public`.
- `code_challenge`: whether the code records a `code_challenge`. The values are `with_challenge` and `without_challenge`.
- `verifier_match`: the result of the check by the host. The values are `verifier_matches`, `verifier_differs` and `no_verifier`. The value `no_verifier` means that the request did not contain `code_verifier`.

The function returns `verifier_allowed`, `verifier_mismatch` or `verifier_unpaired`.

For a code with a `code_challenge`, the function returns these results:

- For `verifier_matches`, the function returns `verifier_allowed`.
- For `verifier_differs` or `no_verifier`, the function returns `verifier_mismatch`.

For a code without a `code_challenge`, the function returns these results:

- If the request has a `code_verifier`, the function returns `verifier_unpaired` for any value.
- If the request has no `code_verifier`, the function returns `verifier_allowed` only for `oauth_2_0` and `confidential`. Every other case gets `verifier_unpaired`.

## Differences between OAuth 2.0 and OAuth 2.1

The OAuth version of a code is `oauth_2_0` or `oauth_2_1`. The rules differ between the two versions in two points: the omission of `redirect_uri` and PKCE.

OAuth 2.1 is an Internet-Draft, not a published standard. The project refers to `draft-ietf-oauth-v2-1-18`. The model assumes OpenID Connect, where every authorization request contains `redirect_uri`.

### Omission of `redirect_uri`

The rules check `redirect_uri` in a request from the original client that `check_client` accepts as follows:

- If the request for an OAuth 2.0 code has no `redirect_uri`, the rules return `invalid_request` and change nothing.
- If the request for an OAuth 2.1 code has no `redirect_uri`, the rules allow the omission.
- If the request has a `redirect_uri`, the rules compare it for both versions. The rules return `invalid_grant` for a mismatch. If `check_verifier` returns `verifier_unpaired`, the rules return `invalid_request` instead.

### PKCE

- Under `oauth_2_1`, every client must use PKCE.
- Under `oauth_2_0`, a public client must use PKCE.
- Under `oauth_2_0`, a confidential client may omit PKCE if the authorization request contains `nonce`.

If a confidential client sends a `code_challenge` under `oauth_2_0`, the exchange requires a `code_verifier`. No standard names the error for a missing `code_verifier`. The rules return `invalid_grant`, which is our interpretation of RFC 7636 section 4.6. The design decision `omitted_verifier_is_a_mismatch` in the [conformance table](../generated/standards/conformance.md#design-decisions) gives the reason.

The requirements for OAuth 2.0 follow RFC 9700 section 2.1.1. The OAuth 2.1 draft permits an exception to the PKCE requirement. The rules do not use this exception for `oauth_2_1`.

## Access tokens

[`spec/access.lyr`](../spec/access.lyr) decides whether the host may accept an access token. It also limits the lifetime of a token. These rules read the state of `rule` but do not change it. The generated TypeScript and Rust contain them.

### State

The type `access_state` has two tables. The first state is `initial_access`, in which both tables are empty.

- `terms`: the session that issued each token and the expiry time of the token
- `sessions`: the status of each session. The values are `unknown_session`, `session_ongoing` and `session_ended`

`spec/access.lyr` does not define how a session starts or ends, and `judge_access` reads the status from `access_state`. The [rules for sessions](#sessions) supply this status from the state of sign-in.

### Acceptance

The function `judge_access` takes both states and a token number. It returns `access_accepted` only if all of the following are true:

- The token has been issued and is not revoked.
- The token has recorded terms, and the current time is less than its expiry time.
- The session that issued the token is `session_ongoing`.

Every other case gets `invalid_token`. RFC 6750 section 3.1 uses this error for an expired, a revoked and an otherwise invalid token, so the reply does not tell the cases apart.

No standard in scope requires a server to refuse the access tokens of an ended session. The refusal is a decision of this project, and the demo makes the same decision.

### Lifetime

The function `grant_access` decides whether the terms of a new token can be recorded. The host supplies the token, the session, the expiry time and the longest lifetime that it allows. The function `apply_grant` records the terms.

`grant_access` returns `access_granted` only if all of the following are true:

- The expiry time is later than the current time.
- The expiry time is not later than the current time plus the longest lifetime.
- The session is `session_ongoing`.
- The token has no recorded terms. A second grant would extend the lifetime of the token.

Every other case gets `nothing_granted`, and the state does not change.

RFC 6750 section 5.2 requires a limited lifetime, and section 5.3 recommends one hour or less. The rules have no unit of time, so they cannot check the value of one hour. The host must supply the longest lifetime in the unit of its clock.

## Sessions

[`spec/session.lyr`](../spec/session.lyr) defines the state and the deadlines of a session. A session records the user, the sign-in time, two deadlines and the clients to which the user has given consent.

### State

Each session number has one of three states:

- `no_session`: no session exists, so no one is signed in
- `session_running`: the session is ongoing
- `session_finished`: the session has ended

A finished session never becomes ongoing again.

The function `status_of` maps the three states to `unknown_session`, `session_ongoing` and `session_ended` of [access tokens](#access-tokens). The function `access_view` takes one session number and sets the status of that number in an `access_state` from the state of sign-in with this mapping. The host therefore does not keep the status of that session twice.

### Deadlines

A session has two deadlines:

- a deadline for the period without use
- a deadline counted from sign-in

The rules treat the user as signed in only if the session is ongoing, the Cookie secret matches and the current time is less than both deadlines. Use of the session extends only the deadline for the period without use. The rules count it as use when they show the consent page for a request or allow a code.

## Decision for a request

[`spec/prompts.lyr`](../spec/prompts.lyr) decides whether an authorization request leads to the sign-in page, the consent page, permission for a code or an error. The decision uses `prompt`, `max_age`, the expected user and the consent of the user.

The rules can reuse a session only if all of the following are true:

- The user is signed in.
- The time since sign-in does not exceed `max_age`. An elapsed time equal to `max_age` is valid. With a `max_age` of 0, the rules always require sign-in.
- The user of the session is the expected user, if the request has one.

The result depends on `prompt`:

- `login`: the rules show the sign-in page.
- `none`: the rules return `login_required` if they cannot reuse the session. They return `consent_needed` if the user has not given consent. Otherwise they allow a code.
- `consent`: the rules show the sign-in page if they cannot reuse the session. Otherwise they show the consent page.
- no value: the rules show the sign-in page if they cannot reuse the session. They show the consent page if the user has not given consent. Otherwise they allow a code.

The function `read_prompt` reads the values of `prompt`. It returns `prompt_conflict` if `none` appears with a request for sign-in, a request for consent or any other value. If the request has both `login` and `consent`, the rules treat it as `login`.

## Sign-in and consent

[`spec/login.lyr`](../spec/login.lyr) defines the function `login_rule`. It takes the state of `rule`, the state of sign-in, the lifetimes and a command. It returns a reply and an effect, and `apply_login` applies the effect. The state of sign-in has the sessions, the sign-ins in progress and the bindings of codes. A binding records the client, the user, the session and the sign-in time of a code.

`login_rule` has four commands:

- `request_login`: receives an authorization request and follows the [decision for a request](#decision-for-a-request)
- `sign_in`: receives the result of the password check
- `answer_consent`: receives the answer of the user on the consent page
- `sign_out`: ends a session

The rules allow a code only if the user is signed in and has already given consent to the client or gives it in this command. A successful `sign_in` leads to the consent page.

`sign_in` and `answer_consent` return `stale_login` for a sign-in that does not exist, belongs to another browser, has expired or is complete.

### Session number at sign-in

The rules choose the session number as follows:

- The Cookie secret matches, the session of the Cookie is ongoing and within its deadlines, and it belongs to the same user. The rules then start a new session with the same number. The new session carries over no consent.
- In every other case, the rules open a session with a new number.

The host may send the same sign-in again before the consent answer. The rules keep the session that the sign-in opened earlier only if all of the following are true:

- The session is ongoing and within its deadlines.
- The session belongs to the same user.
- The number of the session equals the number of the Cookie, the candidate number or the spare number.

Otherwise the rules choose the number as above.

The host supplies a candidate number and a spare number for a new number. If both are in use, the rules return `number_in_use`.

### Sessions that sign-in ends

After the rules choose the number, they end the following sessions if their numbers differ from it. The rules do not compare the users of these sessions.

- the session that this sign-in in progress opened earlier
- the ongoing session of the Cookie, if the Cookie secret matches

If the user who signs in is not the expected user, the rules return `login_required`. The rules still open the session of that user and end the sessions above.

When the rules answer a consent answer with `code_allowed` or `access_denied`, they also end the session that the sign-in in progress opened earlier if the Cookie secret matches and the Cookie has an ongoing session with another number. When the rules return the sign-in page for the answer, the next `sign_in` ends the earlier session.

## Users of codes and tokens

[`spec/ownership.lyr`](../spec/ownership.lyr) checks the user of a code and of an access token with the bindings that `login_rule` creates.

- `exchange_for_user`: applies `rule` to an exchange request. It accepts the exchange only if the code has a binding, the client matches the binding, and the bound session is ongoing and belongs to the bound user. If this check fails for an exchange that `rule` accepts, the function returns `invalid_grant` with no event.
- `judge_bearer`: applies `judge_access` to the result of `access_view` for the session in the terms of the token. It also checks that the user, the client and the session match the binding of the code. It returns the user or `bearer_refused`.

The expiry of a session alone does not make these functions refuse a token. A token ends by its own expiry time. The end of a session makes them refuse the codes and tokens of the session. Sign-out, a sign-in and a consent answer can end a session.

A user may sign in again with the Cookie of their session. Within the deadlines of the session, the number stays the same, so the sign-in does not make these functions refuse the earlier codes and tokens. After a deadline, the sign-in ends the previous session, so the functions refuse them.

`grant_access` takes an `access_state`, so the host passes it the result of `access_view` for the session of the grant.

## Sign-out

The rules for sign-out judge a logout request, ask the user to confirm the sign-out and end a session. [`spec/departure.lyr`](../spec/departure.lyr) defines the function `choose_departure`, which decides whether the rules accept a request and where the user goes afterwards. [`spec/logout.lyr`](../spec/logout.lyr) defines the function `logout_rule`, which handles a logout request and the answer on the confirmation page.

[`login_rule`](#sign-in-and-consent) still has the command `sign_out`. `sign_out` ends a session without checking that the user has confirmed the sign-out. The host therefore uses `logout_rule` to ask the user for this confirmation.

### State

The type `logout_state` has two fields. The first state is `initial_logout`.

- `login`: the state of sign-in, `login_state`. `logout_rule` reads and ends the sessions in this field, so the host does not keep the sessions twice.
- `logouts`: a table of the logout requests that led to the confirmation page

A record in `logouts` holds the browser, the session to end, the destination, the expiry time of the confirmation and the progress. The progress is `awaiting_answer`, `logout_done` or `kept_signed_in`. The session to end is the session that the latest `confirmation_page` for the logout request showed.

`logout_rule` takes the state of `rule`, a `logout_state`, the lifetime of a confirmation and a command. It reads only the current time from the state of `rule`. It returns a reply, the session to end and a change to `logouts`. `apply_logout` applies the session to end and the change.

`logout_rule` has two commands, `request_logout` and `answer_logout`. It returns these replies:

- `logout_refused`: the rules refuse the logout request
- `logout_complete`: the host sends the user to the destination in the reply. The destination is `stays`, a page of the provider, or `returns_to` with a client
- `confirmation_page`: the host shows the confirmation page for a session. The reply holds the number of that session. The host includes the number in the page and receives it with the answer
- `cancel_page`: the host shows the page for a canceled sign-out
- `stale_logout`: the rules do not accept the answer
- `logout_number_in_use`: the number of the logout request is already in use

### Checks of `id_token_hint`

The host reports `id_token_hint` as `no_hint`, `unreadable_hint` or `readable_hint`. With `readable_hint`, the host supplies six facts. The rules trust the hint only if all of the following are true:

- The signature is verified: `signature_verified`.
- The signature algorithm is the expected one: `expected_algorithm`.
- The key is a key of the provider: `own_key`.
- The issuer is the provider: `own_issuer`.
- The hint has `sub`: `with_subject`.
- The audience identifies one client: `single_audience`, not `unusable_audience`.

If any of these is false, or the hint is unreadable, `choose_departure` returns `departure_refused`. The rules then refuse the whole logout request.

The rules do not refuse an expired hint. RP-Initiated Logout 1.0 section 2 says that the provider should accept an expired ID Token of a recent session. The facts about a hint therefore contain no expiry time. The rules do not check that the session of the hint is recent.

### Destination after sign-out

`choose_departure` takes a `departure_request` with four fields:

- `hint`: the facts about `id_token_hint`
- `asked`: `client_id`. The values are `client_omitted` and `client_asked` with a client.
- `registered`: the client whose registration the host used to compare the URI
- `uri`: the result of the comparison. The values are `return_uri_absent`, `return_uri_registered` and `return_uri_unregistered`.

The function returns `departure_refused`, or `departure_allowed` with `stays` or `returns_to`.

The rules return the user to a client only if all of the following are true:

- The request has a trusted hint.
- `client_id` is omitted or equals the audience of the hint.
- The URI is `return_uri_registered`.
- `registered` is the audience of the hint.

Besides an untrusted hint, the rules refuse a request in these cases:

- The URI is `return_uri_unregistered`.
- The request has a trusted hint, and `client_id` differs from its audience.
- The request has a trusted hint and a registered URI, but `registered` differs from the audience.
- The request has no hint, and `client_id` differs from `registered`.

In every other case the user stays on a page of the provider. This includes a request with a registered URI and no hint, because RP-Initiated Logout 1.0 section 3 does not allow a redirect without a hint or another proof of the target.

Without a hint, the rules compare `client_id` with `registered` even if the request has no URI. The host must therefore pass the client of `client_id` as `registered` in this case too.

### Logout request

With `request_logout`, the host supplies the `departure_request`, the session number in the Cookie, `session_proof`, a number for the logout request and the number of the browser. A valid session is a session with which the rules treat the user as signed in, as described in [Deadlines](#deadlines).

`logout_rule` decides in this order:

1. If `choose_departure` refuses the request, the reply is `logout_refused`.
2. If there is no valid session, the reply is `logout_complete` with the destination. The rules ask no question and end no session.
3. If the number of the logout request is in use, the reply is `logout_number_in_use`.
4. Otherwise the reply is `confirmation_page` with the session of the request. The rules record the browser, the session, the destination and the expiry time. The expiry time is the current time plus the lifetime of a confirmation.

With a valid session, the rules always ask the user, with or without a hint. RP-Initiated Logout 1.0 requires the question in cases such as a request without a hint. Asking even for a hint of the current session is a decision of this project. A logout request alone never ends a session.

### Answer to the confirmation page

With `answer_logout`, the host supplies the number of the logout request, the number of the browser, `shown`, the decision, the session number in the Cookie and `session_proof`. `shown` is the number of the session that the answered confirmation page showed. The decision is `logout_confirmed` or `logout_canceled`.

The reply is `stale_logout` and nothing changes in these cases:

- No record has the number of the logout request.
- The answer comes from another browser.
- The current time has reached the expiry time of the confirmation.

For a record in `awaiting_answer`, the rules handle `logout_confirmed` as follows:

- If `shown` differs from the recorded session, no session ends and the rules return `confirmation_page` again. If the answer has a valid session, the rules record that session as the session to end and the page shows it. Otherwise the page shows the recorded session. The expiry time does not change.
- If `shown` is the recorded session and the answer has a valid session other than the recorded one, no session ends. The rules record the session of the answer as the session to end and return `confirmation_page` for that session. The expiry time does not change.
- Otherwise the rules end the recorded session if it is ongoing, even past its deadlines. They return `logout_complete` with the recorded destination. This also applies without the Cookie of that session, because the browser proved the session when the rules asked.

For a record in `awaiting_answer`, `logout_canceled` ends no session and never returns the user to a client. With a valid session the reply is `cancel_page`. Without one the reply is `logout_complete` with `stays`.

A browser may send an answer again before the confirmation expires:

- After a confirmation, a second confirmation gets `logout_complete` with the same destination if it has no valid session. With a valid session it gets `stale_logout`.
- After a cancellation, a second cancellation gets `cancel_page` with a valid session and `logout_complete` with `stays` without one.
- An answer with the opposite decision gets `stale_logout`.
