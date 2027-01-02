# 性質

[English](../properties.md) | 日本語

この文書では、規則について証明した主な定理を説明します。定理の前提となるモデルと用語も示します。

## モデル

モデルは空の状態から始まり、コマンドを1つずつ実行します。コマンドは次の3種類です。

- `issue_code`: コードの発行
- `exchange_code`: 交換のリクエスト
- `pass_time`: 時刻の進行

証明では、状態とは別にコードごとの交換と再提示の履歴を記録します。この履歴は [`proofs/history.lyr`](../../proofs/history.lyr) で定義しています。規則はこの履歴を参照できません。

モデルが空の状態から始まるという前提を使う定理は、`at_most_once`・`replayed_tokens_are_revoked`・`never_overwritten`・`replayed_code_token_is_refused` の4つです。「何も変更しないリクエスト」と「応答」の節の定理、アクセストークンについての他の定理、および `owner_replay_is_detected` は任意の状態で成り立ちます。モデルがその状態に到達できるかどうかは問いません。

## 用語

- コード: 認可コード
- 発行先のクライアント: コードの発行を受けたクライアント
- 再提示: 使用済みのコードをもう一度提示すること
- 有効条件: アクセストークンに対して記録した、セッションと有効期限

## 定理

応答の値と、規則がリクエストを処理する流れは[規則](rules.md)で説明しています。

### トークンの発行と失効

- `at_most_once`: 各コードの交換は最大1回です。
  - 証明: [`proofs/properties.lyr`](../../proofs/properties.lyr)
- `replayed_tokens_are_revoked`: 規則がコードの再提示を記録すると、そのコードから発行したトークンはすべて失効しています。
  - 証明: [`proofs/properties.lyr`](../../proofs/properties.lyr)
- `never_overwritten`: 後のコマンドは、発行済みのトークンを削除しません。トークンに対応するコードとクライアントも変更しません。
  - 証明: [`proofs/overwrite.lyr`](../../proofs/overwrite.lyr)
- `owner_replay_is_detected`: 発行先のクライアントが使用済みのコードを提示すると、規則は再提示を記録します。条件はリクエストが `check_client`・`check_redirect`・`check_verifier` のすべてに合格することです。認証情報を送らないパブリッククライアントや、OAuth 2.1 の区分での `redirect_uri` の省略も対象です。機密クライアントが OAuth 2.0 の区分で PKCE なしで発行を受けたコードも対象です。どの場合も3つの確認に合格する必要があります。
  - 証明: [`proofs/replies.lyr`](../../proofs/replies.lyr)

### 何も変更しないリクエスト

- `expired_unused_changes_nothing`: 期限切れで未使用のコードを指定したリクエストは、何も変更しません。
  - 証明: [`proofs/expired.lyr`](../../proofs/expired.lyr)
- `stranger_changes_nothing`: 発行先以外のクライアントからのリクエストは、何も変更しません。使用済みのコードを指定した場合も同じです。
  - 証明: [`proofs/stranger_properties.lyr`](../../proofs/stranger_properties.lyr)
- `owner_wrong_redirect_changes_nothing` と `owner_wrong_verifier_changes_nothing`: 発行先のクライアントからのリクエストでも `redirect_uri` か `code_verifier` が一致しなければ、規則は何も変更しません。使用済みのコードを指定した場合も同じです。
  - 証明: [`proofs/owner_mismatch.lyr`](../../proofs/owner_mismatch.lyr)
- `owner_wrong_redirect_is_invalid_grant`: 発行先のクライアントが `check_client` に合格し、一致しない `redirect_uri` を送るリクエストが対象です。`check_verifier` が `verifier_unpaired` を返さなければ、規則は `invalid_grant` を返して何も変更しません。
  - 証明: [`proofs/owner_mismatch.lyr`](../../proofs/owner_mismatch.lyr)
- `owner_wrong_verifier_is_invalid_grant`: 発行先のクライアントが `check_client` に合格し、`code_challenge` のあるコードに一致しない `code_verifier` を送るリクエストが対象です。`check_redirect` が `redirect_missing` を返さなければ、規則は `invalid_grant` を返して何も変更しません。
  - 証明: [`proofs/owner_mismatch.lyr`](../../proofs/owner_mismatch.lyr)
- `owner_missing_verifier_is_invalid_grant` と `owner_missing_verifier_changes_nothing`: これらの定理の対象は、発行先のクライアントが `code_challenge` のあるコードを `code_verifier` なしで提示するリクエストです。このリクエストは何も変更しません。`check_client` に合格して `redirect_uri` が不足していなければ、規則は `invalid_grant` を返します。
  - 証明: [`proofs/owner_mismatch.lyr`](../../proofs/owner_mismatch.lyr)
- `owner_omitted_redirect_is_invalid_request` と `owner_omitted_redirect_changes_nothing`: これらの定理の対象は、OAuth 2.0 の区分で発行されたコードを発行先のクライアントが `redirect_uri` なしで提示するリクエストです。クライアントが `check_client` に合格すれば、規則は `invalid_request` を返します。このリクエストは `check_client` の結果にかかわらず何も変更しません。
  - 証明: [`proofs/owner_mismatch.lyr`](../../proofs/owner_mismatch.lyr)
- `owner_unpaired_verifier_is_invalid_request` と `owner_unpaired_verifier_changes_nothing`: これらの定理の対象は、`check_verifier` が `verifier_unpaired` を返す発行先のクライアントのリクエストです。このリクエストは何も変更しません。クライアントが `check_client` に合格すれば、規則は `invalid_request` を返します。
  - 証明: [`proofs/owner_mismatch.lyr`](../../proofs/owner_mismatch.lyr)
- `confidential_client_needs_authentication`: 発行先の機密クライアントが認証情報なしで交換を求めると、規則は `invalid_client` を返して何も変更しません。
  - 証明: [`proofs/owner_mismatch.lyr`](../../proofs/owner_mismatch.lyr)

### 応答

- `accepted_only_on_exchange`: 規則が交換のリクエストを受け付けるのは、未使用のコードを交換する場合だけです。
  - 証明: [`proofs/replies.lyr`](../../proofs/replies.lyr)
- `unauthenticated_gets_invalid_client`: クライアント認証に失敗した `unauthenticated` の交換のリクエストには、`invalid_client` を返して何も変更しません。認証情報がない `no_credentials` のリクエストは、この定理の対象外です。
  - 証明: [`proofs/replies.lyr`](../../proofs/replies.lyr)

### PKCE

- `oauth_2_1_requires_pkce` と `public_client_requires_pkce`: 対象は、OAuth 2.1 の区分のコードとパブリッククライアントのコードです。`code_verifier` のない交換に対して、`check_verifier` は `verifier_allowed` を返しません。コードが `code_challenge` を記録しているかどうかは問いません。
  - 証明: [`proofs/pkce.lyr`](../../proofs/pkce.lyr)
- `oauth_2_1_issue_requires_challenge`・`public_client_issue_requires_challenge`・`issue_without_nonce_requires_challenge`: `code_challenge` がない場合に `check_issue` が `challenge_missing` を返すことを示します。対象は OAuth 2.1 の区分・パブリッククライアント・`nonce` のない認可リクエストのそれぞれです。
  - 証明: [`proofs/pkce.lyr`](../../proofs/pkce.lyr)
- `missing_challenge_issues_nothing`: `check_issue` が `challenge_missing` を返すと、`rule` は `invalid_request` を返してコードを発行しません。
  - 証明: [`proofs/pkce.lyr`](../../proofs/pkce.lyr)

### アクセストークン

`judge_access` と `grant_access` は[規則](rules.md#アクセストークン)で説明しています。定理は、2つの状態のすべての組み合わせで成り立ちます。

- `revoked_token_is_refused`: `judge_access` は、失効したトークンを拒否します。
  - 証明: [`proofs/access_refusals.lyr`](../../proofs/access_refusals.lyr)
- `expired_token_is_refused`: 現在の時刻がトークンの有効期限に達していれば、`judge_access` はそのトークンを拒否します。
  - 証明: [`proofs/access_refusals.lyr`](../../proofs/access_refusals.lyr)
- `ended_session_token_is_refused` と `unknown_session_token_is_refused`: `judge_access` は、セッションが終了したトークンと、セッションの記録がないトークンを拒否します。
  - 証明: [`proofs/access_refusals.lyr`](../../proofs/access_refusals.lyr)
- `unissued_token_is_refused` と `token_without_terms_is_refused`: `judge_access` は、未発行のトークンと、有効条件の記録がないトークンを拒否します。
  - 証明: [`proofs/access_refusals.lyr`](../../proofs/access_refusals.lyr)
- `live_token_is_accepted`: `judge_access` は、失効も期限切れもしておらず、セッションが継続中のトークンを受理します。このため、規則はすべてのトークンを拒否するわけではありません。
  - 証明: [`proofs/access_refusals.lyr`](../../proofs/access_refusals.lyr)
- `replayed_code_token_is_refused`: 規則がコードの再提示を記録すると、`judge_access` はそのコードから発行したトークンをすべて拒否します。
  - 証明: [`proofs/access_replays.lyr`](../../proofs/access_replays.lyr)
- `granted_token_ends_in_time`: 対象は、有効条件の記録がないトークンについて `grant_access` が判定した場合です。判定の時刻から最長の有効期間が過ぎると、`judge_access` はそのトークンを拒否します。
  - 証明: [`proofs/access_lifetime.lyr`](../../proofs/access_lifetime.lyr)
- `refused_lifetime_grants_nothing` と `ended_session_grants_nothing`: `check_lifetime` が許可しない有効期間と、終了したセッションに対して、`grant_access` は `nothing_granted` を返します。
  - 証明: [`proofs/access_lifetime.lyr`](../../proofs/access_lifetime.lyr)
- `recorded_terms_are_kept`: 有効条件を記録済みのトークンに対して、`grant_access` は `nothing_granted` を返します。このため、トークンの有効期間は延びません。
  - 証明: [`proofs/access_lifetime.lyr`](../../proofs/access_lifetime.lyr)

### ID トークン

`respond` と状態は[規則](rules.md#id-トークン)で説明しています。定理は任意の状態で成り立ちます。`requested_nonce_reaches_id_token` は、その後のコマンドと交換のすべての並びも対象とします。

- `refused_exchange_issues_no_id_token`: `rule` が交換を受理しなければ、`respond` は ID トークンなしで `rule` の判定を返します。
  - 証明: [`proofs/identity_claims.lyr`](../../proofs/identity_claims.lyr)
- `allowed_exchange_issues_id_token`: `rule` が交換を受理し、有効期間が許可されれば、`respond` は ID トークンを返します。このため、規則はすべての ID トークンを拒否するわけではありません。
  - 証明: [`proofs/identity_claims.lyr`](../../proofs/identity_claims.lyr)
- `disallowed_lifetime_withholds_response`: `rule` が交換を受理しても有効期間が許可されなければ、`respond` は `response_withheld` を返します。
  - 証明: [`proofs/identity_claims.lyr`](../../proofs/identity_claims.lyr)
- `id_token_is_for_client_of_code`: ID トークンの `audience` は、コードの発行先のクライアントです。
  - 証明: [`proofs/identity_claims.lyr`](../../proofs/identity_claims.lyr)
- `id_token_is_issued_now`: ID トークンの発行時刻は、状態が持つ時刻です。
  - 証明: [`proofs/identity_claims.lyr`](../../proofs/identity_claims.lyr)
- `id_token_expires_after_issue` と `id_token_lifetime_is_limited`: ID トークンの有効期限は、発行時刻より後です。また、発行時刻に最長の有効期間を足した時刻を超えません。
  - 証明: [`proofs/identity_claims.lyr`](../../proofs/identity_claims.lyr)
- `requested_nonce_reaches_id_token`: 対象は、nonce のあるリクエストに対して規則がコードを発行した場合です。その後にどのコマンドと交換が続いても、そのコードに対する ID トークンの nonce は同じ値です。nonce のないリクエストに対する ID トークンには、nonce がありません。
  - 証明: [`proofs/identity_history.lyr`](../../proofs/identity_history.lyr)

### クライアントの登録

これらの定理の対象は、[クライアントの登録](rules.md#クライアントの登録)を判定する関数です。この関数はモデルの状態を使いません。

- `relative_uri_is_refused`・`fragment_is_refused`・`wildcard_is_refused`: 規則は、絶対 URI でないもの、fragment がある URI、ワイルドカードがある URI を拒否します。
  - 証明: [`proofs/registration_refusals.lyr`](../../proofs/registration_refusals.lyr)
- `scheme_without_period_is_refused`: 規則は、scheme が `https` でも `http` でもなくピリオドを含まない URI を拒否します。
  - 証明: [`proofs/registration_refusals.lyr`](../../proofs/registration_refusals.lyr)
- `http_outside_loopback_is_refused` と `web_http_is_refused`: 規則は、ホスト名の種類が `other_host` の `http` の URI を拒否します。Web アプリケーションの場合、規則はホスト名にかかわらず `http` の URI を拒否します。
  - 証明: [`proofs/registration_refusals.lyr`](../../proofs/registration_refusals.lyr)
- `public_client_cannot_omit_pkce` と `oauth_2_1_client_cannot_omit_pkce`: 規則は、パブリッククライアントか OAuth 2.1 のクライアントに PKCE の省略を許可する宣言を拒否します。
  - 証明: [`proofs/registration_refusals.lyr`](../../proofs/registration_refusals.lyr)
- `public_client_cannot_have_secret`・`public_client_cannot_have_key`・`confidential_client_needs_method`: 規則は、パブリッククライアントの `client_secret` と `client_key` を拒否します。認証方式のない機密クライアントも拒否します。
  - 証明: [`proofs/registration_refusals.lyr`](../../proofs/registration_refusals.lyr)
- `native_credentials_are_warned`: 規則は、`client_secret` か `client_key` を使う機密クライアントのネイティブアプリに警告を出します。
  - 証明: [`proofs/registration_refusals.lyr`](../../proofs/registration_refusals.lyr)
- `web_private_scheme_is_warned`: 規則は、scheme が `https` でも `http` でもなくピリオドを含む Web アプリケーションの URI に警告を出します。対象は、fragment とワイルドカードのない URI です。
  - 証明: [`proofs/registration_refusals.lyr`](../../proofs/registration_refusals.lyr)
- `refused_pkce_refuses_client`・`refused_method_refuses_client`・`missing_redirect_uris_refuse_client`: `judge_client` は、PKCE の判定か認証方式の判定が拒否する場合と、リダイレクト URI がない場合に `refused` を返します。
  - 証明: [`proofs/registration_refusals.lyr`](../../proofs/registration_refusals.lyr)
- `refused_uri_refuses_client` と `refused_client_stays_refused`: 拒否すべき URI を渡すと、`judge_uri` の結果は `refused` になります。後の URI を渡しても `refused` は変わりません。
  - 証明: [`proofs/registration_refusals.lyr`](../../proofs/registration_refusals.lyr)
- `refused_omission_never_issues`: ある区分と種別のクライアントに PKCE の省略を許可する宣言を登録の判定が拒否する場合、`check_issue` は `code_challenge` のないリクエストに `challenge_missing` を返します。`nonce` の有無は問いません。
  - 証明: [`proofs/registration_refusals.lyr`](../../proofs/registration_refusals.lyr)
- `discouraged_omission_issues_with_nonce`: PKCE の省略を許可する宣言を登録の判定が警告にとどめる場合、`check_issue` は `nonce` があり `code_challenge` のないリクエストに `issue_allowed` を返します。
  - 証明: [`proofs/registration_refusals.lyr`](../../proofs/registration_refusals.lyr)
- `https_web_uri_is_clean`・`native_loopback_address_uri_is_clean`・`native_scheme_with_period_uri_is_clean`・`confidential_web_client_is_clean`・`confidential_web_client_with_key_is_clean`: これらの例の判定結果は `nothing_found` です。
  - 証明: [`proofs/registration_examples.lyr`](../../proofs/registration_examples.lyr)
- `native_localhost_uri_is_warned` と `omitted_pkce_of_confidential_oauth_2_0_client_is_warned`: これらの例の判定結果は `warned` です。
  - 証明: [`proofs/registration_examples.lyr`](../../proofs/registration_examples.lyr)

定理 `refused_omission_never_issues` と `discouraged_omission_issues_with_nonce` は、登録の判定がコードの発行の判定 `check_issue` と矛盾しないことを示します。

### 認可リクエスト

これらの定理の対象は、[認可リクエスト](rules.md#認可リクエスト)を判定する `check_request` です。

- `missing_client_id_is_refused`・`repeated_client_id_is_refused`・`unknown_client_id_is_refused`: `client_id` の欠落・重複・未登録に対して、規則は `redirect_uri` の内容にかかわらず `client_refused` を返します。
  - 証明: [`proofs/request_refusals.lyr`](../../proofs/request_refusals.lyr)
- `missing_redirect_uri_is_refused`・`repeated_redirect_uri_is_refused`・`differing_uri_is_refused`: 登録済みのクライアントの `redirect_uri` の欠落・重複・不一致に対して、規則は `redirect_refused` を返します。
  - 証明: [`proofs/request_refusals.lyr`](../../proofs/request_refusals.lyr)
- `same_uri_may_redirect`: 登録済みのクライアントが登録済みの URI を指定すると、規則は `may_redirect` を返します。
  - 証明: [`proofs/request_refusals.lyr`](../../proofs/request_refusals.lyr)
- `web_application_needs_same_port` と `port_outside_loopback_is_refused`: ポート番号が異なる場合でも、対象が Web アプリケーションであるか、ホスト名の種類が `other_host` であれば、規則は `redirect_refused` を返します。
  - 証明: [`proofs/request_refusals.lyr`](../../proofs/request_refusals.lyr)
- `native_port_needs_http_loopback`: ネイティブアプリの URI のポート番号が異なり、scheme が `http` でない場合、規則はホスト名の種類によらず `redirect_refused` を返します。
  - 証明: [`proofs/request_refusals.lyr`](../../proofs/request_refusals.lyr)
- `native_loopback_port_may_vary` と `native_localhost_port_may_vary`: ネイティブアプリの場合、規則はループバックアドレスか `localhost` の `http` の URI でポート番号の違いを許可します。
  - 証明: [`proofs/request_refusals.lyr`](../../proofs/request_refusals.lyr)
