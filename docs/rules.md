# Rules

English | [日本語](ja/rules.md)

This document describes the structure of the rules in `spec/` and how they handle an exchange request. [Properties](properties.md) defines the terms.

## Structure

The function `rule` takes a state and a command. It returns a reply and at most one event. A separate function, `apply`, applies the event to the state. The first state is `initial`.

- [`spec/model.lyr`](../spec/model.lyr): the types of states, commands, events and replies, and `initial`
- [`spec/rules.lyr`](../spec/rules.lyr): `rule`
- [`spec/redemption.lyr`](../spec/redemption.lyr): the decision function `decide`
- [`spec/apply.lyr`](../spec/apply.lyr): `apply`

`apply` changes the state as follows:

- `code_issued`: adds an unused code
- `code_exchanged`: marks the code as used and adds an active token
- `replay_detected`: revokes the token issued from the code
- `time_passed`: advances the clock by one

## Host

The host is the program that calls the rules. The host chooses the numbers of codes and tokens. The host also supplies the results of client authentication, the `redirect_uri` comparison and the `code_verifier` check.

## Replies

- `accepted`: the rules accept the command
- `invalid_client`: client authentication failed
- `invalid_grant`: the rules reject the exchange of the code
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
        redirect{"Does redirect_uri match?"}
        verifier{"Does code_verifier match?"}
        status{"Is the code used?"}
        time{"Has the code expired?"}
        authentication -- Yes --> client
        client -- Yes --> redirect
        redirect -- Yes --> verifier
        verifier -- Yes --> status
        status -- No --> time
    end

    authentication -- No --> rejectClient["reject_client<br/>invalid_client<br/>no event"]
    client -- No --> rejectGrant["reject_grant<br/>invalid_grant<br/>no event"]
    redirect -- No --> rejectGrant
    verifier -- No --> rejectGrant
    time -- Yes --> rejectGrant
    status -- Yes --> replay["report_replay<br/>invalid_grant<br/>replay_detected"]
    time -- No --> redeem["redeem"]
    redeem --> free{"Is the token number free?"}
    free -- Yes --> accepted["accepted<br/>code_exchanged"]
    free -- No --> reused["host_reused_number<br/>no event"]
```

## The decision function `decide`

`decide` takes six two-valued facts. The list follows the order of the parameters and names each parameter by its type.

1. `client_authentication`: whether client authentication succeeded. The values are `authenticated` and `unauthenticated`. The host supplies this fact.
2. `client_match`: whether the requesting client is the original client. The values are `same_client` and `different_client`. The rules compare the two clients.
3. `code_status`: whether the code has been used. The values are `code_unused` and `code_redeemed`. The rules read this fact from the state.
4. `redirect_match`: the result of the `redirect_uri` comparison. The values are `same_redirect_uri` and `different_redirect_uri`. The host supplies this fact.
5. `verifier_match`: the result of the `code_verifier` check. The values are `verifier_matches` and `verifier_differs`. The host supplies this fact.
6. `timeliness`: whether the code is still valid. The values are `in_time` and `expired`. The rules return `in_time` if the current time is less than the expiry time of the code.

The function returns one of four results:

- `redeem`: exchange the code
- `report_replay`: record a replay
- `reject_client`: reject the client
- `reject_grant`: reject the code
