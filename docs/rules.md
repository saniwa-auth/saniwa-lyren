# Rules

English | [日本語](ja/rules.md)

This document describes the structure of the rules in `spec/` and how they handle an exchange request. [Properties](properties.md) defines the terms.

## Structure

The function `rule` takes a state and a command. It returns a reply and at most one event. A separate function, `apply`, applies the event to the state. The first state is `initial`.

- [`spec/model.lyr`](../spec/model.lyr): the types of states, commands, events and replies, and `initial`
- [`spec/rules.lyr`](../spec/rules.lyr): `rule`
- [`spec/redemption.lyr`](../spec/redemption.lyr): the decision function `decide` and the function `check_redirect`
- [`spec/apply.lyr`](../spec/apply.lyr): `apply`

`apply` changes the state as follows:

- `code_issued`: adds an unused code
- `code_exchanged`: marks the code as used and adds an active token
- `replay_detected`: revokes the token issued from the code
- `time_passed`: advances the clock by one

## Host

The host is the program that calls the rules. The host chooses the numbers of codes and tokens. The host also supplies the following facts:

- the OAuth version of a code, when the code is issued
- the result of client authentication
- whether the request contained `redirect_uri`
- the result of the `redirect_uri` comparison
- the result of the `code_verifier` check

## Replies

- `accepted`: the rules accept the command
- `invalid_client`: client authentication failed
- `invalid_grant`: the rules reject the exchange of the code
- `invalid_request`: the request lacks a required parameter. The rules return this value when the authenticated original client omits `redirect_uri` for a code issued under OAuth 2.0
- `host_reused_number`: the host chose a code or token number that is already in use. It is not an error for the client

## Exchange requests

```mermaid
flowchart TD
    request["exchange_code"] --> issued{"Has the code been issued?"}
    issued -- No --> unknown{"Is the client authenticated?"}
    unknown -- No --> unknownClient["invalid_client<br/>no event"]
    unknown -- Yes --> unknownGrant["invalid_grant<br/>no event"]
    issued -- "Yes: unused or used" --> authentication

    subgraph decision["decide"]
        authentication{"Is the client authenticated?"}
        client{"Is it the original client?"}
        redirect{"What does check_redirect return?"}
        verifier{"Does code_verifier match?"}
        status{"Is the code used?"}
        time{"Has the code expired?"}
        authentication -- Yes --> client
        client -- Yes --> redirect
        redirect -- Allowed --> verifier
        verifier -- Yes --> status
        status -- No --> time
    end

    authentication -- No --> rejectClient["reject_client<br/>invalid_client<br/>no event"]
    client -- No --> rejectGrant["reject_grant<br/>invalid_grant<br/>no event"]
    redirect -- Mismatch --> rejectGrant
    redirect -- Missing --> rejectRequest["reject_request<br/>invalid_request<br/>no event"]
    verifier -- No --> rejectGrant
    time -- Yes --> rejectGrant
    status -- Yes --> replay["report_replay<br/>invalid_grant<br/>replay_detected"]
    time -- No --> redeem["redeem"]
    redeem --> free{"Is the token number free?"}
    free -- Yes --> accepted["accepted<br/>code_exchanged"]
    free -- No --> reused["host_reused_number<br/>no event"]
```

## The decision function `decide`

`decide` takes six facts. Five of the facts have two values, and the result of the `redirect_uri` check has three values. The list follows the order of the parameters and names each parameter by its type.

1. `client_authentication`: whether client authentication succeeded. The values are `authenticated` and `unauthenticated`. The host supplies this fact.
2. `client_match`: whether the requesting client is the original client. The values are `same_client` and `different_client`. The rules compare the two clients.
3. `code_status`: whether the code has been used. The values are `code_unused` and `code_redeemed`. The rules read this fact from the state.
4. `redirect_check`: the result of the `redirect_uri` check. The values are `redirect_allowed`, `redirect_mismatch` and `redirect_missing`. The rules derive this fact with [`check_redirect`](#the-function-check_redirect).
5. `verifier_match`: the result of the `code_verifier` check. The values are `verifier_matches` and `verifier_differs`. The host supplies this fact.
6. `timeliness`: whether the code is still valid. The values are `in_time` and `expired`. The rules return `in_time` if the current time is less than the expiry time of the code.

The function returns one of five results:

- `redeem`: exchange the code
- `report_replay`: record a replay
- `reject_client`: reject the client
- `reject_grant`: reject the code
- `reject_request`: reject the request

## The function `check_redirect`

`check_redirect` takes two arguments:

- `oauth_version`: the OAuth version recorded for the code. The values are `oauth_2_0` and `oauth_2_1`.
- `redirect_match`: the result of the comparison. The values are `same_redirect_uri`, `different_redirect_uri` and `no_redirect_uri`. The value `no_redirect_uri` means that the request did not contain `redirect_uri`.

The function returns `redirect_allowed`, `redirect_mismatch` or `redirect_missing`.

## Differences between OAuth 2.0 and OAuth 2.1

When the rules issue a code, they record the OAuth version `oauth_2_0` or `oauth_2_1`. The rules use the recorded version when they process an exchange request. A later change to the client registration therefore does not affect an issued code.

Currently, only the handling of `redirect_uri` depends on the version. The rules require PKCE for both versions.

The rules check `redirect_uri` in a request from the authenticated original client as follows:

- If the request for an OAuth 2.0 code has no `redirect_uri`, the rules return `invalid_request` and change nothing.
- If the request for an OAuth 2.1 code has no `redirect_uri`, the rules allow the omission.
- If the request has a `redirect_uri`, the rules compare it for both versions. The rules return `invalid_grant` for a mismatch.

OAuth 2.1 is an Internet-Draft, not a published standard. The project refers to `draft-ietf-oauth-v2-1-18`. The model assumes OpenID Connect, where every authorization request contains `redirect_uri`.
