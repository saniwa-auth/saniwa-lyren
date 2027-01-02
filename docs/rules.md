# Rules

English | [日本語](ja/rules.md)

This document describes the structure of the rules in `spec/` and how they handle code issuance, exchange requests, the use of access tokens, the claims of ID Tokens, sessions, sign-in, consent, sign-out and the limit on sign-in attempts. It also describes how the rules judge client registrations and the redirect of an authorization request. The document also describes how the rules decide the claims of a UserInfo response and the capabilities that the Discovery metadata publishes. [Properties](properties.md) defines the terms.

## Structure

The function `rule` takes a state and a command. It returns a reply and at most one event. A separate function, `apply`, applies the event to the state. The first state is `initial`.

- [`spec/model.lyr`](../spec/model.lyr): the types of states, commands, events and replies, and `initial`
- [`spec/rules.lyr`](../spec/rules.lyr): `rule`
- [`spec/issue.lyr`](../spec/issue.lyr): the function `check_issue`
- [`spec/redemption.lyr`](../spec/redemption.lyr): the decision function `decide` and the functions `check_client`, `check_redirect` and `check_verifier`
- [`spec/apply.lyr`](../spec/apply.lyr): `apply`
- [`spec/access.lyr`](../spec/access.lyr): the rules for [access tokens](#access-tokens), which have their own state
- [`spec/identity.lyr`](../spec/identity.lyr): the rules for the claims of [ID Tokens](#id-tokens), which keep the nonce of each code and take the user, the time of authentication and the session from the sign-in
- [`spec/session.lyr`](../spec/session.lyr): the rules for [sessions](#sessions)
- [`spec/prompts.lyr`](../spec/prompts.lyr): the [decision for a request](#decision-for-a-request)
- [`spec/login.lyr`](../spec/login.lyr): the function `login_rule` for [sign-in and consent](#sign-in-and-consent)
- [`spec/ownership.lyr`](../spec/ownership.lyr): the checks of the [users of codes and tokens](#users-of-codes-and-tokens)
- [`spec/userinfo.lyr`](../spec/userinfo.lyr): the function `answer_userinfo`, which decides the claims of a [UserInfo](#userinfo) response
- [`spec/departure.lyr`](../spec/departure.lyr): the function `choose_departure` for the [destination after sign-out](#destination-after-sign-out)
- [`spec/logout.lyr`](../spec/logout.lyr): the function `logout_rule` for [sign-out](#sign-out)
- [`spec/attempts.lyr`](../spec/attempts.lyr): the function `attempt_rule` for the [limit on sign-in attempts](#limit-on-sign-in-attempts), which has its own state
- [`spec/registration.lyr`](../spec/registration.lyr): the functions `judge_client`, `judge_uri` and `judge_post_logout_uri`, which judge a [client registration](#client-registration). `rule` does not call them
- [`spec/request.lyr`](../spec/request.lyr): the function `check_request`, which judges an [authorization request](#authorization-request). `rule` does not call it
- [`spec/metadata.lyr`](../spec/metadata.lyr): the function `metadata_of`, which decides the capabilities that the [Discovery](#discovery) metadata publishes. `rule` does not call it

The generated TypeScript, Rust and Blood contain the rules of `spec/identity.lyr`, `spec/session.lyr`, `spec/prompts.lyr`, `spec/login.lyr`, `spec/ownership.lyr`, `spec/userinfo.lyr`, `spec/departure.lyr`, `spec/logout.lyr`, `spec/attempts.lyr` and `spec/metadata.lyr`. The libraries do not make these rules public.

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

[`spec/access.lyr`](../spec/access.lyr) decides whether the host may accept an access token. It also limits the lifetime of a token. These rules read the state of `rule` but do not change it. The generated TypeScript, Rust and Blood contain them.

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

## ID Tokens

[`spec/identity.lyr`](../spec/identity.lyr) decides when the response to an exchange contains an ID Token. It also decides the values of `sub`, `aud`, `nonce`, `iat`, `exp`, `auth_time` and `sid`. These rules call `rule` for the issuance and [`exchange_for_user`](#users-of-codes-and-tokens) for the exchange, so a host that uses them does not call these functions separately.

The rules do not decide `iss`. [Limitations](limitations.md#outside-the-model) describes this.

### Results

The function `respond` returns one of three results:

- `response_issued`: the verdict of `exchange_for_user` and the claims of the ID Token
- `response_refused`: the verdict of `exchange_for_user`, which did not accept the exchange. There is no ID Token
- `response_withheld`: `exchange_for_user` accepted the exchange, but the lifetime of the ID Token is not allowed. The state does not change, so the code stays unused. The host must correct the lifetime

OpenID Connect Core section 3.1.3.3 requires an ID Token in a successful response. `respond` therefore never returns the verdict of an accepted exchange without the claims.

`respond` takes the state of sign-in and refuses an exchange that `rule` alone would accept in the following cases. The verdict is `invalid_grant` with no event, so the code stays unused.

- The code has no binding.
- The binding names another client than the one that received the code.
- The session of the binding does not exist or has ended.
- The session of the binding belongs to another user.

As for `exchange_for_user`, a session that has only reached a deadline does not cause a refusal.

### Claims

- `subject`: the user in the binding of the code. Section 2 of OpenID Connect Core requires `sub`
- `audience`: the client that received the code. OpenID Connect Core section 2 requires the `client_id` of the Relying Party in `aud`
- `nonce`: the nonce recorded for the code, or `no_nonce` if the authorization request had none. Section 2 requires the same value as in the request
- `issued_at`: the clock in the state
- `expires_at`: the expiry time that the host supplies
- `authenticated_at`: the time of the sign-in in the binding of the code, for the claim `auth_time`
- `session`: the session in the binding of the code, for the claim `sid`

`login_rule` creates the [binding](#users-of-codes-and-tokens) when it allows a code. The request to `respond` has no field for the user, the time or the session, so the caller cannot pass other values for them.

The rules always return `authenticated_at` and `session`. This is a decision of this project:

- Section 2 and section 3.1.2.1 require `auth_time` only if the authorization request uses `max_age` or requests the claim as an Essential Claim. Otherwise the claim is optional. The rules do not record whether the request needs the claim, and always including it meets the requirement.
- OpenID Connect Front-Channel Logout 1.0 section 3 and Back-Channel Logout 1.0 section 2.1 define `sid` as an optional claim. A provider that announces support for `sid` in these specifications also includes it in its ID Tokens.

`respond` checks the expiry time with `check_lifetime`, as for an [access token](#lifetime). The expiry time must be later than the current time and must not exceed the current time plus the longest lifetime. Section 2 requires `exp` but sets no limit on the lifetime. The limit is a decision of this project.

### State

The type `identity_state` contains the state of `rule` and a table with the nonce of each code. The first state is `initial_identity`. The rules represent each nonce as a number, and the generated code represents it as a string.

The host uses these functions:

1. `issue_noted` judges the issuance of a code together with its nonce. It derives the presence of the nonce from the nonce itself and ignores the field `nonce` of `issuance`. The result contains the verdict and the nonce.
2. `apply_noted` takes this result, applies the verdict and records the nonce in one step. It does not take the nonce separately, so the recorded nonce is the one that `issue_noted` judged.
3. `respond` judges an exchange with the state of sign-in.
4. `apply_response` applies the result of `respond`. It does not take a nonce.

### Responsibilities of the host for ID Tokens

- The host must put the nonce string into the ID Token without any other processing. In the generated code, `NonceValue` holds the string itself. The rules in `spec/` represent it as a number, so the same string must have the same number and different strings must have different numbers.
- The host must omit the claim `nonce` if the rules return `no_nonce`.
- The host must supply the expiry time and the longest lifetime in the unit of its clock. `iat` and `exp` are numbers of seconds since 1970-01-01T00:00:00Z.
- The host must pass the current state of sign-in to `respond`, and must read and change both states in one transaction.
- The host must convert `subject` to a `sub` value that is unique at the issuer and is never assigned to another user. The value must not exceed 255 ASCII characters.
- The host must convert `authenticated_at` to seconds since 1970-01-01T00:00:00Z for `auth_time`.
- The host must give each session its own `sid` value. The value must not contain the Cookie secret or another value that gives access to the session. The demo uses a digest of the session identifier.
- The host signs the ID Token and manages the keys.
- The host must use these rules only for an OpenID Connect request.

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

They also return `stale_login` if the session that the sign-in opened earlier has finished or is not in the state. The rules then change no session, leave the sign-in in progress as it is and allow no code. A user who signs out in one tab therefore cannot open a new session by sending the password again from an older tab of the same sign-in. The same reply goes to an older tab after another sign-in in the same browser has ended the session. The user can start again with a new authorization request. A session that is only past a deadline has not finished, so this check does not refuse it.

### Session number at sign-in

The rules choose the session number as follows:

- The Cookie secret matches, the session of the Cookie is ongoing and within its deadlines, and it belongs to the same user. The rules then start a new session with the same number. The new session carries over no consent.
- In every other case, the rules open a session with a new number.

The host may send the same sign-in again before the consent answer. The rules keep the session that the sign-in opened earlier only if all of the following are true:

- The session is ongoing and within its deadlines.
- The session belongs to the same user.
- The number of the session equals the number of the Cookie, the candidate number or the spare number.

If the earlier session has finished or is not in the state, the rules return `stale_login`, as described above. In every other case, the rules choose the number as above.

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

## UserInfo

[`spec/userinfo.lyr`](../spec/userinfo.lyr) decides the claims of a UserInfo response. The function `answer_userinfo` takes the state of `rule`, an `access_state`, the state of sign-in and a token number. The function does not change any of these states.

The function returns one of two replies:

- `userinfo_claims`: the claims of the user. The function returns this reply only if [`judge_bearer`](#users-of-codes-and-tokens) accepts the access token. The reply holds the number of the user that `judge_bearer` returns.
- `userinfo_refused`: `judge_bearer` refuses the access token.

The only claim is `sub`, which section 5.3.2 of OpenID Connect Core requires in the response. The state of the rules records neither the scope nor the attributes of a user. The rules therefore do not return the claims of the scopes `profile`, `email`, `address` and `phone`.

### Responsibilities of the host for UserInfo

- The host must return the user in `userinfo_claims` as `sub`.
- The host must convert the number of this user to `sub` in the same way as the `subject` of an [ID Token](#id-tokens).
- For `userinfo_refused`, the host must respond with the error `invalid_token` of RFC 6750.
- The host must use `answer_userinfo` only for an access token that was granted the scope `openid`. The rules do not record the scope, so `answer_userinfo` also returns the user for a token without `openid`. For such a token, the host must return the error `insufficient_scope`. Section 3.1 of RFC 6750 defines this error and recommends the status code 403.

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

## Limit on sign-in attempts

[`spec/attempts.lyr`](../spec/attempts.lyr) limits the number of sign-in attempts whose password the host checks. The rules count attempts separately for a source and for a pair of a source and a user. The host reserves an attempt before it checks the password, so attempts that arrive at the same time stay within the limits. When the password is correct, the host reports it and the rules clear the count of the pair.

The function `attempt_rule` takes the state of `rule`, an `attempt_state`, the limits and a command. It reads only the current time from the state of `rule`. It returns a verdict with a reply and the changes to the records, and `apply_attempt` applies the verdict to the `attempt_state`. [`login_rule`](#sign-in-and-consent) does not call `attempt_rule`, so the host calls both.

### State

The type `attempt_state` has two tables, `sources` and `pairs`. The rules keep two tables, so a source and a pair with the same number stay apart. The first state is `initial_attempts`, in which both tables are empty.

A record holds these values:

- `made`: the number of attempts that the rules count
- `until`: the end of the window
- `round`: a number that increases when a correct password clears the record

The limits are arguments of `attempt_rule`. The rules fix none of these values:

- `window`: the length of a window, in the unit of the clock
- `source_limit`: the limit for a source
- `pair_limit`: the limit for a pair

### Windows

A window starts when the rules admit an attempt and one of these conditions holds:

- The table has no record for the number.
- The window of the record has ended.
- The record counts no attempt.

The end of the new window is the current time plus `window`. The new record keeps the round of the previous record, and the round of a first record is 0. A window has ended when the current time is equal to or later than its end. A later attempt in a running window does not move the end.

### Commands

`attempt_rule` has three commands:

- `reserve_attempt`: reserves an attempt for a source and a pair
- `clear_failures`: reports a correct password for a pair
- `return_attempt`: returns a reserved attempt with the pair, the end of the window and the round

It returns these replies:

- `attempt_admitted`: the rules count the attempt
- `attempt_limited`: a limit is reached. The reply holds the end of a window
- `failures_cleared`: the rules cleared the count of the pair
- `attempt_returned`: the rules took one attempt off the count of the pair
- `nothing_returned`: the rules returned no attempt

### Reservation

For `reserve_attempt`, the rules decide in this order:

1. If the count of the source has reached `source_limit`, the reply is `attempt_limited` with the end of the window of the source.
2. If the count of the pair has reached `pair_limit`, the reply is `attempt_limited` with the end of the window of the pair.
3. Otherwise the reply is `attempt_admitted`, and the rules add 1 to the count of the source and to the count of the pair.

A refused reservation changes nothing. If both counts have reached their limits, the reply holds the end of the window of the source. The rules can therefore still refuse a reservation at that time because of the pair. With a limit of 0, the rules refuse every reservation, even after the time in the reply.

### Correct password

For `clear_failures`, the rules set the count of the pair to 0, keep the end of the window and add 1 to the round. The count of the source does not change. The pair now counts no attempt, so the next admitted reservation of the pair starts a new window. If the pair has no record, the rules store a record with a count of 0, the current time as the end and a round of 0.

### Return of an attempt

For `return_attempt`, the rules subtract 1 from the count of the pair only if all of the following are true:

- The pair has a record.
- The window of the record has not ended.
- The end in the command equals the end of the record.
- The round in the command equals the round of the record.
- The record counts at least one attempt.

The reply is then `attempt_returned`. Every other case gets `nothing_returned` and changes nothing. A return never changes the count of a source.

The round exists so that the return of a reservation made before a correct password does not lower the count of later attempts. A reservation, a correct password and the next reservation can happen at the same clock time. The new window then has the same end as the previous one, so the end alone cannot separate the two reservations.

### Responsibilities of the host for sign-in attempts

- The host decides how it identifies the source and the user of a request. The host must give one source the same number every time, and different sources different numbers. The same applies to pairs.
- The host must reserve an attempt before it checks the password, and must check the password only after `attempt_admitted`.
- The host must read the `attempt_state`, call `attempt_rule` and store the result of `apply_attempt` in one transaction.
- The host must keep the `until` and `round` of the pair record in `from_pair` of an admitted reservation. It passes these values to `return_attempt`.
- The host must return only an attempt whose password it did not check, and must return each attempt at most once.
- The host must send `clear_failures` only after a correct password.
- The host must not delete a record before its window ends.
- The host must pass a `window` of at least 1. With a `window` of 0, a window ends as soon as it starts, so the counts do not limit attempts.
- The host chooses the response for `attempt_limited`.

## Client registration

The rules find the client declarations that an authorization server should refuse to register. They separate these refusals from warnings. The generated TypeScript, Rust and Blood contain these rules.

### Results

`judge_client`, `judge_uri` and `judge_post_logout_uri` return one of three values of the type `severity`:

- `nothing_found`: the rules found no problem
- `warned`: the host can register the client, but the declaration contains a discouraged choice
- `refused`: the host must not register the client

### Use by the host

The host judges a client in this order:

1. The host passes the declaration of the client to `judge_client`.
2. For each URI to register, the host calls `judge_uri` with the latest result, the application type and the URI. A later call never improves the result.
3. For each URI to register for the redirect after sign-out, the host calls `judge_post_logout_uri` with the same three arguments. A later call never improves the result.
4. The host registers the client only if the final result is not `refused`.

The declaration contains these values:

- `kind`: `confidential` or `public`
- `application`: `web_application` or `native_application`
- `version`: `oauth_2_0` or `oauth_2_1`
- `pkce`: `pkce_required` or `pkce_optional`
- `method`: the authentication method, which is `client_secret`, `client_key` or `no_client_authentication`
- `redirects`: `no_redirect_uris` or `some_redirect_uris`. The host states only whether the client has a URI to register

The host parses each URI. The host passes `relative_uri` for a URI that is not absolute. For an absolute URI, the host passes `absolute_uri` with these values:

- `scheme`: `https_scheme`, `http_scheme`, `scheme_with_period` or `scheme_without_period`. The last two values describe any other scheme, with or without a period in its name
- `host`: `loopback_address` for a loopback IP address such as `127.0.0.1` or `[::1]`, `localhost_name` for `localhost`, or `other_host`
- `fragment`: `with_fragment` or `without_fragment`
- `wildcard`: `with_wildcard` or `without_wildcard`. The host passes `with_wildcard` if the URI contains `*` anywhere. `*` is a valid URI character, so the rules also refuse a URI that contains a literal `*`

### Refused URIs

- A URI that is not absolute.
  - Result: `uri_not_absolute`
  - Basis: RFC 6749 section 3.1.2, MUST. Not declared in `standards/`
- A URI with a fragment.
  - Result: `fragment_refused`
  - Basis: RFC 6749 section 3.1.2, MUST NOT. Not declared in `standards/`
- A URI with a wildcard. In the documents that we checked, no requirement with MUST NOT names wildcards in a registered URI.
  - Result: `wildcard_refused`
  - Basis: a decision of this project, which follows from the exact comparison of redirect URIs that RFC 9700 section 2.1 requires with MUST. RFC 9700 section 4.1.1 describes attacks on wildcard patterns. OAuth 2.1 draft section 7.3.2 says that authorization servers restrict redirect URIs to a fixed set and so prevent the use of wildcards, but it does not state this as a requirement. Declared in `standards/` as `redirect_uri_is_compared_exactly`
- An `http` URI, unless a native application uses it with a loopback address or `localhost`. A web application therefore cannot register a loopback `http` URI, even in a development environment.
  - Result: `http_refused`
  - Basis: RFC 9700 section 2.6, MUST NOT. Declared in `standards/` as `http_redirect_uri_is_not_allowed`
- A URI whose scheme is neither `https` nor `http` and has no period.
  - Result: `scheme_refused`
  - Basis: RFC 8252 section 8.4, SHOULD. Declared in `standards/` as `private_use_scheme_without_period_is_rejected`

### Post-logout redirect URIs

`judge_post_logout_uri` judges a value of `post_logout_redirect_uris`. OpenID Connect RP-Initiated Logout 1.0 defines this member, and `standards/` does not declare any requirement of that document. Every refusal and every warning in this section is a decision of this project. The results have the same names as the results for redirect URIs.

The rules refuse these URIs:

- A URI that is not absolute. A relative URI does not identify the application to return to.
  - Result: `uri_not_absolute`
- A URI with a fragment. RP-Initiated Logout 1.0 section 2 permits port, path and query components and does not mention fragments.
  - Result: `fragment_refused`
- A URI with a wildcard. RP-Initiated Logout 1.0 section 3 requires an exact match with MUST NOT, so a wildcard would never match.
  - Result: `wildcard_refused`
- Every `http` URI, including a loopback URI of a native application. RP-Initiated Logout 1.0 section 2 says that the URI SHOULD use `https`. The same section permits `http` only if the client is confidential and the OP allows `http`. The rules do not allow `http`. A native application can use a private-use URI scheme with a period or a claimed `https` URI.
  - Result: `http_refused`
- A URI whose scheme is neither `https` nor `http` and has no period. A browser can run or read some of these schemes itself, such as `javascript` and `data`. RFC 8252 section 8.4 recommends the refusal of such schemes for the redirect URI of an authorization request, and the rules apply the same condition here.
  - Result: `scheme_refused`

The rules warn about these URIs:

- An `https` URI whose host is `localhost`.
  - Result: `localhost_discouraged`
- A URI of a web application whose scheme is neither `https` nor `http` and has a period.
  - Result: `private_scheme_discouraged`

A scheme with a period is not proof that the scheme belongs to the application. The rules do not check the owner of a scheme.

### Refused declarations

The standards give the reason for these refusals:

- The client has no redirect URI. `check_request` allows a redirect only to a registered URI.
  - Result: `no_redirect_uris`
  - Basis: RFC 6749 section 3.1.2.2 requires the registration with MUST for public clients and for confidential clients that use the implicit grant type, and with SHOULD for all clients. OAuth 2.1 draft section 2.3.1 requires it with MUST. Refusing a confidential OAuth 2.0 client that uses the authorization code grant type is a decision of this project. Not declared in `standards/`

The following refusals are decisions of this project:

- The declaration allows a public client to omit PKCE with `pkce_optional`.
  - Result: `omission_refused`
  - Basis: a decision of this project. In the standards that we checked, no sentence requires the server to refuse this registration. The decision follows from RFC 9700 section 2.1.1, which requires public clients to use PKCE with MUST. Declared in `standards/` as `public_client_uses_pkce`
- The declaration allows an OAuth 2.1 client to omit PKCE with `pkce_optional`.
  - Result: `omission_refused`
  - Basis: a decision of this project. In the standards that we checked, no sentence requires the server to refuse this registration. The decision follows from OAuth 2.1 draft section 4.1.2.1, which requires the server to reject an authorization request without `code_challenge` with MUST. The draft permits an exception, and not using it is also a decision of this project. Declared in `standards/` as `request_without_challenge_is_rejected`
- A public client uses `client_secret` or `client_key`. The exchange rules do not require a public client to authenticate, so this client could exchange a code without the credential. An app that contains one secret common to all its instances must be registered as `public` with `no_client_authentication`. The server must not use that secret to identify the app. RFC 8252 section 8.5 requires with MUST that the server treats such a native app as a public client and does not accept the secret as proof of its identity. Declared in `standards/` as `shared_secret_does_not_identify_app`. The host must not change `kind` to `confidential` because the rules refused the declaration. A native application can be `confidential` only if credentials are issued to each instance, as RFC 8252 section 8.4 describes.
  - Result: `secret_of_public_client` for `client_secret`, and `key_of_public_client` for `client_key`
  - Basis: a decision of this project. RFC 6749 section 2.3 says that the authorization server MAY establish an authentication method with public clients, so this refusal is stricter than RFC 6749. The related requirement is RFC 6749 section 3.2.1, MUST. Declared in `standards/` as `clients_with_credentials_authenticate`
- A confidential client has no authentication method. A confidential client must authenticate at the token endpoint, so this client could not exchange a code.
  - Result: `method_missing`
  - Basis: a decision of this project. The related requirement is RFC 6749 section 4.1.3, MUST. Declared in `standards/` as `client_authentication_is_required`

### Warnings

- The host of a URI is `localhost`. The rules warn about an `https` URI and about an `http` URI of a native application.
  - Result: `localhost_discouraged`
  - Basis: RFC 8252 section 8.3 says that the use of `localhost` in an `http` redirect URI is NOT RECOMMENDED. Warning about an `https` URI with `localhost` is a decision of this project. Not declared in `standards/`
- A URI of a web application has a scheme that is neither `https` nor `http` and has a period.
  - Result: `private_scheme_discouraged`
  - Basis: a decision of this project. The project has found no standard that forbids such a URI
- The declaration allows a confidential OAuth 2.0 client to omit PKCE with `pkce_optional`. `check_issue` refuses to issue a code for a request of this client that has neither `code_challenge` nor `nonce`.
  - Result: `omission_discouraged`
  - Basis: RFC 9700 section 2.1.1, SHOULD. Declared in `standards/` as `confidential_client_uses_pkce`
- A confidential native application uses `client_secret` or `client_key`. RFC 6749 section 10.1 permits a credential for a specific installation on a specific device. A native application can be `confidential` only if credentials are issued to each instance. If all instances share one secret, the host must register the app again as `public` with `no_client_authentication`.
  - Result: `native_credentials_discouraged`
  - Basis: RFC 8252 section 8.4, MUST. Declared in `standards/` as `native_app_is_public_client`. The requirement has an exception for a secret that is provisioned for each instance. The declaration does not show whether the exception applies, so warning instead of refusing is a decision of this project

### Native applications with `https` URIs

The rules find no problem in an `https` redirect URI of a native application if the URI has no fragment and no wildcard and its host is not `localhost`. OpenID Connect Dynamic Client Registration defines `application_type`, and the definition says that native applications MUST register only URIs with a custom scheme or `http` loopback URIs. RFC 8252 section 7.2 permits claimed `https` URIs for native apps. The rules follow RFC 8252, and this choice is a decision of this project.

## Authorization request

Before the host redirects the user agent, `check_request` decides whether the host may redirect to the requested `redirect_uri`. The generated TypeScript, Rust and Blood contain this rule.

### Results

- `may_redirect`: the host may use the URI
- `client_refused`: the rules refuse `client_id`
- `redirect_refused`: the rules refuse `redirect_uri`

`may_redirect` does not accept the whole request. It means that the host can use the URI for the remaining checks and for their error responses.

After `client_refused` or `redirect_refused`, the host must not redirect, not even to report an error. RFC 6749 section 4.1.2.1 says that the server MUST NOT automatically redirect the user agent to an invalid redirect URI.

### Judgement of `client_id`

The rules return `client_refused` in these cases, whatever `redirect_uri` contains:

- `client_id` is missing.
- `client_id` is repeated.
- No registered client has the `client_id`.

For a registered client, the host passes `known_client_id` with its application type.

### Judgement of `redirect_uri`

For a registered client, the rules judge `redirect_uri` as follows:

- The rules return `redirect_refused` if `redirect_uri` is missing or repeated, or if it matches no registered URI. The rules assume OpenID Connect, so they refuse a missing `redirect_uri` for both OAuth versions.
- The rules return `may_redirect` if `redirect_uri` equals a registered URI.
- If only the port number differs, the rules return `may_redirect` only for a native application whose URI uses `http` with a loopback address or `localhost`. RFC 8252 section 7.3 requires this for loopback IP addresses, and RFC 9700 section 4.1.3 requires it for `localhost`. Every other case gets `redirect_refused`.

### Responsibilities of the host

- The host passes a parameter with an empty value as missing. RFC 6749 section 3.1 requires this treatment.
- The host compares URIs as strings. The host passes `same_uri` if the requested URI equals a registered URI.
- If only the port number differs from a registered URI and everything else matches exactly, the host passes `only_port_differs` for any kind of URI. The host must not pass it in any other case. The rules decide with `check_port` whether they allow the port difference. The host also passes the kinds of the scheme and the host of the URI.
- The host must not pass a client that was refused at registration as `known_client_id`.
- The host must judge every URI with `judge_uri` at registration. `check_request` does not check the scheme again, so it returns `may_redirect` for any URI that equals a registered URI.
- If a client that is registered with `pkce_required` sends an authorization request without `code_challenge`, the host must reject the request and must not issue a code. The issuance rules do not receive the registered policy. `check_issue` allows a confidential OAuth 2.0 client to get a code without PKCE if the request has a `nonce`.

## Discovery

[`spec/metadata.lyr`](../spec/metadata.lyr) decides the capabilities that the server metadata of Discovery publishes. The function `metadata_of` takes two inputs:

- `basic_support`: whether the server accepts `client_secret_basic`. The values are `basic_accepted` and `basic_refused`.
- `public_client_support`: whether the server accepts the authentication method `none`. The values are `public_clients_accepted` and `public_clients_refused`.

### Published values

The function returns `metadata_published` with a document, or `metadata_rejected`. The document holds these values:

- the accepted authentication methods: `basic_method_only`, `none_method_only` or `basic_and_none_methods`
- the scope `openid`
- the `response_type` `code`
- the `response_mode` `query`
- the `grant_type` `authorization_code`
- the subject type `public`
- the signature algorithm `RS256`
- the PKCE method `S256`
- the names of eight claims of an ID Token: `iss`, `sub`, `aud`, `exp`, `iat`, `auth_time`, `nonce` and `sid`
- no support for the parameters `request`, `request_uri` and `claims`

The document always states the grant type, the response mode and the missing support for `request_uri`. The defaults of these members claim more than the rules support:

- The default of `grant_types_supported` includes `implicit`.
- The default of `response_modes_supported` includes `fragment`.
- The default of `request_uri_parameter_supported` is `true`.

### Rejected configuration

The function returns `metadata_rejected` when the server accepts neither `client_secret_basic` nor `none`. Section 4.2 of OpenID Connect Discovery 1.0 and section 3.2 of RFC 8414 require the omission of an array with zero elements. An omitted `token_endpoint_auth_methods_supported` means that the server supports `client_secret_basic`. The function therefore returns no document when it has no method to list. The function does not handle other methods. See [Limitations](limitations.md) for servers that authenticate clients with a key.

### Issuer

The document of the rules has no `issuer`. The rules for ID Tokens do not decide `iss`. If the rules returned an input `issuer` unchanged, that would not prove that it equals the `iss` of an ID Token.

### Responsibilities of the host for Discovery

- The host must use one configuration value for both `issuer` and `iss`.
- The host builds the URLs, writes the JSON and sends the HTTP response.
- The host converts the names of the constructors into the values that the standards define.
- The host publishes the members that the rules do not return, such as the URLs of the endpoints and `ui_locales_supported`, according to its implementation.
