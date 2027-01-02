# Rules

English | [日本語](ja/rules.md)

This document describes the structure of the rules in `spec/` and how they handle code issuance, exchange requests and the use of access tokens. [Properties](properties.md) defines the terms.

## Structure

The function `rule` takes a state and a command. It returns a reply and at most one event. A separate function, `apply`, applies the event to the state. The first state is `initial`.

- [`spec/model.lyr`](../spec/model.lyr): the types of states, commands, events and replies, and `initial`
- [`spec/rules.lyr`](../spec/rules.lyr): `rule`
- [`spec/issue.lyr`](../spec/issue.lyr): the function `check_issue`
- [`spec/redemption.lyr`](../spec/redemption.lyr): the decision function `decide` and the functions `check_client`, `check_redirect` and `check_verifier`
- [`spec/apply.lyr`](../spec/apply.lyr): `apply`
- [`spec/access.lyr`](../spec/access.lyr): the rules for [access tokens](#access-tokens), which have their own state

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

[`spec/access.lyr`](../spec/access.lyr) decides whether the host may accept an access token. It also limits the lifetime of a token. These rules read the state of `rule` but do not change it. The generator does not support them yet, so no generated code contains them.

### State

The type `access_state` has two tables. The first state is `initial_access`, in which both tables are empty.

- `terms`: the session that issued each token and the expiry time of the token
- `sessions`: the status of each session. The values are `unknown_session`, `session_ongoing` and `session_ended`

The rules do not define how a session starts or ends. The host supplies the status of each session.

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
