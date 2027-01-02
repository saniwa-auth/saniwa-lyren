# 性質

[English](../properties.md) | 日本語

この文書では、規則について証明した主な定理を説明します。定理の前提となるモデルと用語も示します。

## モデル

モデルは空の状態から始まり、コマンドを1つずつ実行します。コマンドは次の3種類です。

- `issue_code`: コードの発行
- `exchange_code`: 交換のリクエスト
- `pass_time`: 時刻の進行

証明では、状態とは別にコードごとの交換と再提示の履歴を記録します。この履歴は [`proofs/history.lyr`](../../proofs/history.lyr) で定義しています。規則はこの履歴を参照できません。

モデルが空の状態から始まるという前提を使う定理は、`at_most_once`・`replayed_tokens_are_revoked`・`never_overwritten`・`replayed_code_token_is_refused` の4つです。「何も変更しないリクエスト」と「応答」の節の定理、アクセストークンについての他の定理、および `owner_replay_is_detected` は任意の状態で成り立ちます。モデルがその状態に到達できるかどうかは問いません。セッション、ログイン、コードとトークンの利用者についての一般の定理も、任意の状態で成り立ちます。[ログインの例](#ログインの例)は、特定の状態と値についての定理です。

## 用語

- コード: 認可コード
- 発行先のクライアント: コードの発行を受けたクライアント
- 再提示: 使用済みのコードをもう一度提示すること
- 有効条件: アクセストークンに対して記録した、セッションと有効期限
- コードの対応: `login_rule` がコードに対して記録した、クライアント、利用者、セッション、サインインの時刻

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

### セッション

セッションの状態と期限は[規則](rules.md#セッション)で説明しています。

- `finished_session_is_nobody` と `unproven_session_is_nobody`: セッションが終了した場合と、Cookie の秘密が一致しない場合、規則は利用者を未ログインと扱います。
  - 証明: [`proofs/login_endings.lyr`](../../proofs/login_endings.lyr)
- `idle_session_is_nobody` と `old_session_is_nobody`: 現在の時刻がセッションのどちらかの期限に達すると、規則は利用者を未ログインと扱います。
  - 証明: [`proofs/login_endings.lyr`](../../proofs/login_endings.lyr)
- `finished_session_stays_finished`: `login_rule` のどの操作の効果を適用しても、終了したセッションは終了したままです。
  - 証明: [`proofs/login_endings.lyr`](../../proofs/login_endings.lyr)
- `signed_out_session_is_finished`: 継続中のセッションに `sign_out` の効果を適用すると、そのセッションは終了します。
  - 証明: [`proofs/login_endings.lyr`](../../proofs/login_endings.lyr)
- `touch_keeps_expiry`: `touch_session` は、サインインから数える期限を変更しません。
  - 証明: [`proofs/login_sessions.lyr`](../../proofs/login_sessions.lyr)
- `new_session_has_no_consent`: `start_session` が作るセッションには、同意がありません。
  - 証明: [`proofs/login_sessions.lyr`](../../proofs/login_sessions.lyr)
- `taken_numbers_open_no_session`: 候補の番号と予備の番号のどちらも未使用でない場合、`open_new` はセッションの番号を返しません。
  - 証明: [`proofs/login_sessions.lyr`](../../proofs/login_sessions.lyr)
- `replaced_cookie_session_is_closed`: Cookie の秘密が一致し、Cookie に継続中のセッションがあり、`sign_in` が進行中のログインに別の番号を記録する場合の定理です。効果を適用すると、Cookie のセッションは終了します。
  - 証明: [`proofs/login_sessions.lyr`](../../proofs/login_sessions.lyr)
- `replaced_earlier_session_is_closed`: 進行中のログインで先に開いたセッションが継続中で、`sign_in` がそのログインに別の番号を記録する場合の定理です。効果を適用すると、先のセッションは終了します。
  - 証明: [`proofs/login_earlier_session.lyr`](../../proofs/login_earlier_session.lyr)
- `expired_session_is_not_kept`: 先のセッションが期限切れの場合、`keep_session` はそのセッションを維持せず、`enter_session` と同じ判定をします。
  - 証明: [`proofs/login_replacing.lyr`](../../proofs/login_replacing.lyr)
- `sign_in_sent_again_keeps_the_session`: `sign_in` が同意画面を返し、ホストがその効果を適用した後に、ほかの操作を挟まず同じ `sign_in` を再送する場合の定理です。条件は、進行中のログインと、そのログインが記録するセッションが、期限内であることです。このとき規則は同意画面を返し、セッションの番号を維持し、どのセッションも変更しません。
  - 証明: [`proofs/login_resending.lyr`](../../proofs/login_resending.lyr)
- `other_user_session_is_closed`: Cookie に別の利用者の継続中のセッションがある状態で、利用者がサインインする場合の定理です。対象は、期限内の進行中のログインに対する最初の `sign_in` です。条件は、ブラウザーと Cookie の秘密が一致し、候補の番号が未使用であることです。このとき規則は Cookie のセッションを終了します。
  - 証明: [`proofs/login_other_user.lyr`](../../proofs/login_other_user.lyr)
- `allowed_consent_closes_the_replaced_session`: `answer_consent` が `code_allowed` を返す場合の定理です。対象は、進行中のログインで先に開いたセッションが継続中で、番号が回答のセッションと異なる場合です。効果を適用すると、先のセッションは終了します。
  - 証明: [`proofs/login_consent.lyr`](../../proofs/login_consent.lyr)
- `denied_consent_closes_the_replaced_session`: `answer_consent` が `access_denied` を返し、Cookie の秘密が一致し、Cookie に継続中のセッションがある場合の定理です。進行中のログインで先に開いたセッションが継続中で番号が異なれば、効果を適用すると、そのセッションは終了します。
  - 証明: [`proofs/login_consent.lyr`](../../proofs/login_consent.lyr)

### ログインで許可するコード

`login_rule` は[規則](rules.md#ログインと同意)で説明しています。この節の定理で「コードを許可しない」とは、`login_rule` の効果がコードの対応を記録しないことです。

- `request_without_user_allows_no_code` と `consent_without_user_allows_no_code`: 利用者が未ログインであれば、`request_login` と `answer_consent` はコードを許可しません。
  - 証明: [`proofs/login_codes.lyr`](../../proofs/login_codes.lyr)
- `request_without_consent_allows_no_code`: ログイン中の利用者がクライアントに未同意であれば、`request_login` はコードを許可しません。
  - 証明: [`proofs/login_codes.lyr`](../../proofs/login_codes.lyr)
- `request_for_sign_in_allows_no_code` と `request_for_consent_allows_no_code`: `prompt` が `login` か `consent` であれば、`request_login` はコードを許可しません。
  - 証明: [`proofs/login_codes.lyr`](../../proofs/login_codes.lyr)
- `request_for_other_user_allows_no_code`: ログイン中の利用者が期待する利用者でなければ、`request_login` はコードを許可しません。
  - 証明: [`proofs/login_codes.lyr`](../../proofs/login_codes.lyr)
- `request_with_old_sign_in_allows_no_code`: サインインからの経過時間が `max_age` を超える場合と `max_age` が0の場合、`request_login` はコードを許可しません。
  - 証明: [`proofs/login_codes.lyr`](../../proofs/login_codes.lyr)
- `none_with_another_demand_conflicts`: `none` に、サインインの要求、同意の要求、ほかの値のいずれかが付くと、`read_prompt` は `prompt_conflict` を返します。
  - 証明: [`proofs/login_codes.lyr`](../../proofs/login_codes.lyr)
- `silent_request_shows_no_sign_in_page` と `silent_request_shows_no_consent_page`: `prompt` が `none` の場合、`request_login` はログイン画面も同意画面も返しません。
  - 証明: [`proofs/login_codes.lyr`](../../proofs/login_codes.lyr)
- `consent_from_other_browser_allows_no_code` と `consent_after_expiry_allows_no_code`: 別のブラウザーからの回答と、進行中のログインの期限切れ後の回答に対して、`answer_consent` はコードを許可しません。
  - 証明: [`proofs/login_codes.lyr`](../../proofs/login_codes.lyr)
- `consent_before_sign_in_allows_no_code` と `consent_after_done_allows_no_code`: 進行中のログインがサインイン待ちか完了済みであれば、`answer_consent` はコードを許可しません。
  - 証明: [`proofs/login_codes.lyr`](../../proofs/login_codes.lyr)
- `consent_by_other_user_allows_no_code`: ログイン中の利用者が、その進行中のログインでサインインした利用者でなければ、`answer_consent` はコードを許可しません。
  - 証明: [`proofs/login_codes.lyr`](../../proofs/login_codes.lyr)
- `denied_consent_allows_no_code`: 利用者が同意を拒否すると、`answer_consent` はコードを許可しません。
  - 証明: [`proofs/login_codes.lyr`](../../proofs/login_codes.lyr)
- `sign_in_allows_no_code` と `sign_out_allows_no_code`: `sign_in` と `sign_out` はコードを許可しません。
  - 証明: [`proofs/login_codes.lyr`](../../proofs/login_codes.lyr)

ホストがコードの対応を確認せずに発行するコードは、これらの定理の対象外です。`login_rule` と `issue_code` を結び付ける規則はありません。

### コードとトークンの利用者

`exchange_for_user` と `judge_bearer` は[規則](rules.md#コードとトークンの利用者)で説明しています。

- `viewed_session_has_the_login_status`: `access_view` がセッションの番号について作る `access_state` では、その番号の状態は、ログインの状態のセッションに対する `status_of` の戻り値です。
  - 証明: [`proofs/ownership_refusals.lyr`](../../proofs/ownership_refusals.lyr)
- `finished_session_bearer_is_refused`: コードの対応のセッションが終了していれば、`judge_bearer` はトークンを拒否します。
  - 証明: [`proofs/ownership_refusals.lyr`](../../proofs/ownership_refusals.lyr)
- `other_user_bearer_is_refused`: コードの対応のセッションが継続中でも別の利用者のものであれば、`judge_bearer` はトークンを拒否します。
  - 証明: [`proofs/ownership_refusals.lyr`](../../proofs/ownership_refusals.lyr)
- `other_session_bearer_is_refused`: 有効条件のセッションがコードの対応のセッションと違えば、`judge_bearer` はトークンを拒否します。
  - 証明: [`proofs/ownership_refusals.lyr`](../../proofs/ownership_refusals.lyr)
- `unbound_bearer_is_refused`: `judge_bearer` は、コードに対応がないトークンを拒否します。
  - 証明: [`proofs/ownership_refusals.lyr`](../../proofs/ownership_refusals.lyr)
- `refused_access_is_refused`: 有効条件のセッションについての `access_view` の戻り値で `judge_access` がトークンを拒否する場合、`judge_bearer` もそのトークンを拒否します。有効条件の記録がないトークンも、この条件を満たします。
  - 証明: [`proofs/ownership_refusals.lyr`](../../proofs/ownership_refusals.lyr)
- `backed_bearer_is_accepted`: 有効条件のセッションについての `access_view` の戻り値で、`judge_access` がトークンを受理する場合の定理です。クライアント、セッション、利用者がコードの対応と一致し、セッションが継続中であれば、`judge_bearer` は対応の利用者を返します。このため、規則はすべてのトークンを拒否するわけではありません。
  - 証明: [`proofs/ownership_refusals.lyr`](../../proofs/ownership_refusals.lyr)
- `unbacked_exchange_is_refused`: `rule` がコードを交換する場合でも `backing_of` が `unbacked` を返せば、`exchange_for_user` は `invalid_grant` を返し、イベントを出しません。`backing_of` が `unbacked` を返すのは、対応がない場合、クライアントが違う場合、セッションが継続中でない場合、セッションが別の利用者のものである場合です。
  - 証明: [`proofs/ownership_refusals.lyr`](../../proofs/ownership_refusals.lyr)
- `backed_exchange_is_unchanged`: `rule` がコードを交換し、`backing_of` が `backed` を返せば、`exchange_for_user` は `rule` と同じ結果を返します。
  - 証明: [`proofs/ownership_refusals.lyr`](../../proofs/ownership_refusals.lyr)
- `replay_is_unchanged`: `rule` が再提示を記録する場合、`exchange_for_user` は `rule` と同じ結果を返します。
  - 証明: [`proofs/ownership_refusals.lyr`](../../proofs/ownership_refusals.lyr)

### ログインの例

この節の定理は、特定の状態と値に対する `login_rule` と `read_prompt` の結果を示します。一般の性質ではありません。

- `first_request_shows_the_sign_in_page`・`sign_in_shows_the_consent_page`・`consent_allows_a_code`: `initial_login` から始めると、リクエストはログイン画面になり、サインインは同意画面になり、同意はコードの許可になります。
  - 証明: [`proofs/login_examples.lyr`](../../proofs/login_examples.lyr)
- `second_request_allows_a_code_without_a_page`・`sign_out_ends_the_session`・`request_after_sign_out_shows_the_sign_in_page`: 同じ流れの続きです。2回目のリクエストは画面なしでコードの許可になります。`sign_out` はセッションを終了し、次のリクエストはログイン画面になります。
  - 証明: [`proofs/login_examples.lyr`](../../proofs/login_examples.lyr)
- `sign_in_of_max_age_is_accepted`・`sign_in_over_max_age_shows_the_sign_in_page`・`max_age_zero_shows_the_sign_in_page`: 経過時間が `max_age` と等しいリクエストはコードの許可になります。経過時間が `max_age` を超えるリクエストと、`max_age` が0のリクエストはログイン画面になります。
  - 証明: [`proofs/login_examples.lyr`](../../proofs/login_examples.lyr)
- `silent_request_without_user_is_login_required` と `silent_request_without_consent_is_consent_needed`: `prompt` が `none` の場合、未ログインのリクエストは `login_required` になります。未同意のリクエストは `consent_needed` になります。
  - 証明: [`proofs/login_examples.lyr`](../../proofs/login_examples.lyr)
- `wrong_password_is_refused`: パスワードが誤っている `sign_in` は `wrong_password` になります。
  - 証明: [`proofs/login_examples.lyr`](../../proofs/login_examples.lyr)
- `none_with_another_prompt_conflicts` と `none_with_sign_in_conflicts`: `none` にほかの値が付く場合と、サインインの要求が付く場合に、`read_prompt` は `prompt_conflict` を返します。
  - 証明: [`proofs/login_examples.lyr`](../../proofs/login_examples.lyr)
- `resent_sign_in_keeps_the_session`: 同意の回答より前にサインインを再送しても、セッションは維持されます。この例のセッションは期限内で、番号は候補の番号と等しい値です。
  - 証明: [`proofs/login_examples.lyr`](../../proofs/login_examples.lyr)
- `resent_sign_in_after_expiry_opens_a_new_session`: 先のセッションの期限切れの後にサインインを再送すると、規則はそのセッションを終了し、別の番号でセッションを開きます。
  - 証明: [`proofs/login_examples.lyr`](../../proofs/login_examples.lyr)
- `sign_in_sent_twice_after_expiry_keeps_the_spare_session`: 先のセッションが期限切れの例です。1回目の再送で規則はそのセッションを終了し、予備の番号でセッションを開きます。2回目の再送で規則はそのセッションを維持し、同意画面を返します。
  - 証明: [`proofs/login_resend_examples.lyr`](../../proofs/login_resend_examples.lyr)
- `sign_in_sent_again_keeps_the_spare_number`: 最初のサインインで候補の番号が使用中のため、規則が予備の番号でセッションを開く例です。サインインを再送すると、規則は予備の番号を維持します。
  - 証明: [`proofs/login_resend_examples.lyr`](../../proofs/login_resend_examples.lyr)
- `cookie_session_of_the_same_user_is_closed_when_the_earlier_one_is_kept`: 再送で規則が先のセッションを維持する場合、規則は Cookie のセッションを終了します。この例の Cookie のセッションは、利用者が同じで番号が異なります。
  - 証明: [`proofs/login_examples.lyr`](../../proofs/login_examples.lyr)
- `earlier_session_is_closed_by_a_new_sign_in_of_the_same_user` と `earlier_session_is_closed_by_a_sign_in_of_another_user`: 進行中のログインがサインイン画面に戻った後の例です。次のサインインは、利用者が同じでも別でも、先に開いたセッションを終了します。
  - 証明: [`proofs/login_examples.lyr`](../../proofs/login_examples.lyr)
- `consent_allowed_on_another_session_closes_the_earlier_one` と `consent_denied_on_another_session_closes_the_earlier_one`: 同意の回答が、サインインで開いたセッションとは別の継続中のセッションの Cookie で届く例です。利用者が同意を許可する場合も拒否する場合も、規則は先のセッションを終了します。
  - 証明: [`proofs/login_consent_examples.lyr`](../../proofs/login_consent_examples.lyr)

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
