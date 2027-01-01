# 性質

[English](../properties.md) | 日本語

この文書では、規則について証明した主な定理を説明します。定理の前提となるモデルと用語も示します。

## モデル

モデルは空の状態から始まり、コマンドを1つずつ実行します。コマンドは次の3種類です。

- `issue_code`: コードの発行
- `exchange_code`: 交換のリクエスト
- `pass_time`: 時刻の進行

証明では、状態とは別にコードごとの交換と再提示の履歴を記録します。この履歴は [`proofs/history.lyr`](../../proofs/history.lyr) で定義しています。規則はこの履歴を参照できません。

モデルが空の状態から始まるという前提を使う定理は、`at_most_once`・`replayed_tokens_are_revoked`・`never_overwritten` の3つです。「何も変更しないリクエスト」と「応答」の節の定理、および `owner_replay_is_detected` は任意の状態で成り立ちます。モデルがその状態に到達できるかどうかは問いません。

## 用語

- コード: 認可コード
- 発行先のクライアント: コードの発行を受けたクライアント
- 再提示: 使用済みのコードをもう一度提示すること

## 定理

応答の値と、規則がリクエストを処理する流れは[規則](rules.md)で説明しています。

### トークンの発行と失効

- `at_most_once`: 各コードの交換は最大1回です。
  - 証明: [`proofs/properties.lyr`](../../proofs/properties.lyr)
- `replayed_tokens_are_revoked`: 規則がコードの再提示を記録すると、そのコードから発行したトークンはすべて失効しています。
  - 証明: [`proofs/properties.lyr`](../../proofs/properties.lyr)
- `never_overwritten`: 後のコマンドは、発行済みのトークンを削除しません。トークンに対応するコードとクライアントも変更しません。
  - 証明: [`proofs/overwrite.lyr`](../../proofs/overwrite.lyr)
- `owner_replay_is_detected`: 発行先のクライアントが使用済みのコードを提示すると、規則は再提示を記録します。条件はクライアントが認証済みであり、`redirect_uri` の確認に合格して `code_verifier` が一致することです。OAuth 2.1 の区分で発行したコードでは、`redirect_uri` の省略も確認に合格します。
  - 証明: [`proofs/replies.lyr`](../../proofs/replies.lyr)

### 何も変更しないリクエスト

- `expired_unused_changes_nothing`: 期限切れで未使用のコードを指定したリクエストは、何も変更しません。
  - 証明: [`proofs/expired.lyr`](../../proofs/expired.lyr)
- `stranger_changes_nothing`: 発行先以外のクライアントからのリクエストは、何も変更しません。使用済みのコードを指定した場合も同じです。
  - 証明: [`proofs/stranger_properties.lyr`](../../proofs/stranger_properties.lyr)
- `owner_wrong_redirect_changes_nothing` と `owner_wrong_verifier_changes_nothing`: 発行先のクライアントからのリクエストでも `redirect_uri` か `code_verifier` が一致しなければ、規則は何も変更しません。使用済みのコードを指定した場合も同じです。
  - 証明: [`proofs/owner_mismatch.lyr`](../../proofs/owner_mismatch.lyr)
- `owner_omitted_redirect_is_invalid_request` と `owner_omitted_redirect_changes_nothing`: これらの定理の対象は、OAuth 2.0 の区分で発行されたコードを発行先のクライアントが `redirect_uri` なしで提示するリクエストです。クライアントが認証済みであれば、規則は `invalid_request` を返します。このリクエストは認証の結果にかかわらず何も変更しません。
  - 証明: [`proofs/owner_mismatch.lyr`](../../proofs/owner_mismatch.lyr)

### 応答

- `accepted_only_on_exchange`: 規則が交換のリクエストを受け付けるのは、未使用のコードを交換する場合だけです。
  - 証明: [`proofs/replies.lyr`](../../proofs/replies.lyr)
- `unauthenticated_gets_invalid_client`: 認証されていない交換のリクエストには `invalid_client` を返し、何も変更しません。
  - 証明: [`proofs/replies.lyr`](../../proofs/replies.lyr)
