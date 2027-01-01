# Properties

English | [日本語](ja/properties.md)

This document describes the main theorems proved about the rules. It also describes the model and the terms that the theorems use.

## Model

The model starts from an empty state and runs one command at a time. There are three kinds of command:

- `issue_code`: issue a code
- `exchange_code`: request an exchange
- `pass_time`: advance the clock

Apart from the state, the proofs keep a history of the exchanges and replays of each code. [`proofs/history.lyr`](../proofs/history.lyr) defines this history. The rules cannot read it.

Only `at_most_once`, `replayed_tokens_are_revoked` and `never_overwritten` rely on the model starting from an empty state. `owner_replay_is_detected` and the theorems about requests that change nothing and about replies hold in any state, whether or not the model can reach the state.

## Terms

- Code: an authorization code
- Original client: the client that received the code
- Replay: a presentation of a used code

## Theorems

[Rules](rules.md) describes the replies and how the rules handle a request.

### Token issuance and revocation

- `at_most_once`: The rules exchange each code at most once.
  - Proof: [`proofs/properties.lyr`](../proofs/properties.lyr)
- `replayed_tokens_are_revoked`: Once the rules record a replay of a code, every token issued from the code is revoked.
  - Proof: [`proofs/properties.lyr`](../proofs/properties.lyr)
- `never_overwritten`: A later command never removes an issued token or changes its code or client.
  - Proof: [`proofs/overwrite.lyr`](../proofs/overwrite.lyr)
- `owner_replay_is_detected`: The rules record a replay when the authenticated original client presents a used code with the matching `redirect_uri` and `code_verifier`.
  - Proof: [`proofs/replies.lyr`](../proofs/replies.lyr)

### Requests that change nothing

- `expired_unused_changes_nothing`: A request with an expired and unused code changes nothing.
  - Proof: [`proofs/expired.lyr`](../proofs/expired.lyr)
- `stranger_changes_nothing`: A request from a client other than the original one changes nothing, even for a used code.
  - Proof: [`proofs/stranger_properties.lyr`](../proofs/stranger_properties.lyr)
- `owner_wrong_redirect_changes_nothing` and `owner_wrong_verifier_changes_nothing`: A request from the original client with a mismatched `redirect_uri` or `code_verifier` changes nothing, even for a used code.
  - Proof: [`proofs/owner_mismatch.lyr`](../proofs/owner_mismatch.lyr)

### Replies

- `accepted_only_on_exchange`: The rules accept an exchange request only if they exchange an unused code.
  - Proof: [`proofs/replies.lyr`](../proofs/replies.lyr)
- `unauthenticated_gets_invalid_client`: An unauthenticated exchange request gets `invalid_client` and changes nothing.
  - Proof: [`proofs/replies.lyr`](../proofs/replies.lyr)
