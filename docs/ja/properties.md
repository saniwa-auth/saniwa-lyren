# 性質

[English](../properties.md) | 日本語

この文書では、規則について証明した主な定理を説明します。定理の前提となるモデルと用語も示します。

## モデル

モデルは空の状態から始まり、コマンドを1つずつ実行します。コマンドは次の3種類です。

- `issue_code`: コードの発行
- `exchange_code`: 交換のリクエスト
- `pass_time`: 時刻の進行

証明では、状態とは別にコードごとの交換と再提示の履歴を記録します。この履歴は [`proofs/history.lyr`](../../proofs/history.lyr) で定義しています。規則はこの履歴を参照できません。

[サインインの試行回数の制限](#サインインの試行回数の制限)の規則は、専用の状態 `attempt_state` を持ちます。証明では、受け付けた試行と返却した試行の履歴を送信元ごとと組ごとに記録します。この履歴は [`proofs/attempts_counted.lyr`](../../proofs/attempts_counted.lyr) で定義しており、規則は参照できません。`source_admissions_stay_within_the_limit`・`pair_admissions_stay_within_the_limit`・`source_counts_stay_within_the_limit`・`pair_counts_stay_within_the_limit` は、`initial_attempts` から始まることを前提とします。

モデルが空の状態から始まるという前提を使う定理は、`at_most_once`・`replayed_tokens_are_revoked`・`never_overwritten`・`replayed_code_token_is_refused`・`bound_user_is_session_user` の5つです。「何も変更しないリクエスト」と「応答」の節の定理、アクセストークンについての他の定理、および `owner_replay_is_detected` は任意の状態で成り立ちます。モデルがその状態に到達できるかどうかは問いません。セッション、ログイン、ログアウト、コードとトークンの利用者についての一般の定理も、任意の状態で成り立ちます。例外の1つは `session_that_was_never_shown_is_not_closed` です。この定理の対象は、空の `logouts` から始まるログアウトのコマンドの列です。`answer_ends_only_a_session_shown_to_its_browser` も同じ種類の列を対象とします。[セッションの終了後のリクエスト](#セッションの終了後のリクエスト)の定理は、任意の状態から始まる列を対象とします。[セッションとコードの利用者](#セッションとコードの利用者)の定理も任意の状態から始まる列を対象としますが、`bound_user_is_session_user` は空の状態から始まる列を対象とします。[ログインの例](#ログインの例)と[ログアウトの例](#ログアウトの例)は、特定の状態と値についての定理です。

## 用語

- コード: 認可コード
- 発行先のクライアント: コードの発行を受けたクライアント
- 再提示: 使用済みのコードをもう一度提示すること
- 有効条件: アクセストークンに対して記録した、セッションと有効期限
- コードの対応: `login_rule` がコードに対して記録した、クライアント、利用者、セッション、サインインの時刻
- ヒント: ログアウトのリクエストの `id_token_hint`
- 信頼できるヒント: [`id_token_hint` の確認](rules.md#id_token_hint-の確認)に合格したヒント
- 有効なセッション: 規則が利用者をログイン中と扱うセッション
- 試行: ホストがパスワードを照合するサインインの試行
- 送信元: ホストが識別する試行の発信元
- 組: 送信元と利用者の組み合わせ
- 予約: 規則が受け付けた試行
- 期間: 規則が試行を数える時間の範囲。現在の時刻が終わりの時刻に達すると終了する
- 上限: 数えた回数がこの値に達すると、規則がそれ以上受け付けない値
- 世代: 正しいパスワードが記録の回数を0に戻すたびに増える番号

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

`respond` と状態は[規則](rules.md#id-トークン)で説明しています。定理は任意の状態で成り立ちます。`requested_nonce_reaches_id_token` は、その後のコマンドと交換のすべての並びも対象とします。各交換の時点のログインの状態は任意です。

- `refused_exchange_issues_no_id_token`: `exchange_for_user` が交換を受理しなければ、`respond` は ID トークンなしでその判定を返します。
  - 証明: [`proofs/identity_claims.lyr`](../../proofs/identity_claims.lyr)
- `allowed_exchange_issues_id_token`: `exchange_for_user` が交換を受理し、有効期間が許可されれば、`respond` は ID トークンを返します。このため、規則はすべての ID トークンを拒否するわけではありません。
  - 証明: [`proofs/identity_lifetimes.lyr`](../../proofs/identity_lifetimes.lyr)
- `disallowed_lifetime_withholds_response`: `exchange_for_user` が交換を受理しても有効期間が許可されなければ、`respond` は `response_withheld` を返します。
  - 証明: [`proofs/identity_lifetimes.lyr`](../../proofs/identity_lifetimes.lyr)
- `id_token_is_for_client_of_code`: ID トークンの `audience` は、コードの発行先のクライアントです。
  - 証明: [`proofs/identity_claims.lyr`](../../proofs/identity_claims.lyr)
- `id_token_is_issued_now`: ID トークンの発行時刻は、状態が持つ時刻です。
  - 証明: [`proofs/identity_claims.lyr`](../../proofs/identity_claims.lyr)
- `id_token_expires_after_issue` と `id_token_lifetime_is_limited`: ID トークンの有効期限は、発行時刻より後です。また、発行時刻に最長の有効期間を足した時刻を超えません。
  - 証明: [`proofs/identity_lifetimes.lyr`](../../proofs/identity_lifetimes.lyr)
- `withheld_response_changes_nothing`: `response_withheld` を適用しても、状態は変わりません。
  - 証明: [`proofs/identity_refusals.lyr`](../../proofs/identity_refusals.lyr)
- `id_token_names_bound_user`: ID トークンの `subject` は、コードの対応が示す利用者です。
  - 証明: [`proofs/identity_users.lyr`](../../proofs/identity_users.lyr)
- `id_token_has_bound_authentication_time`: ID トークンの `authenticated_at` は、コードの対応が示すログインの時刻です。
  - 証明: [`proofs/identity_users.lyr`](../../proofs/identity_users.lyr)
- `id_token_has_bound_session`: ID トークンの `session` は、コードの対応が示すセッションです。
  - 証明: [`proofs/identity_users.lyr`](../../proofs/identity_users.lyr)
- `id_token_session_is_running_for_subject`: ID トークンの `session` は終了していないセッションで、その利用者は `subject` です。
  - 証明: [`proofs/identity_users.lyr`](../../proofs/identity_users.lyr)
- `code_without_binding_gets_no_id_token` と `code_bound_to_other_client_gets_no_id_token`: 対応のないコードと、対応が別のクライアントを示すコードに対して、`respond` は ID トークンを返しません。
  - 証明: [`proofs/identity_refusals.lyr`](../../proofs/identity_refusals.lyr)
- `finished_session_gets_no_id_token` と `session_of_other_user_gets_no_id_token`: 対応が示すセッションが終了している場合と、別の利用者のものである場合、`respond` は ID トークンを返しません。
  - 証明: [`proofs/identity_refusals.lyr`](../../proofs/identity_refusals.lyr)
- `requested_nonce_reaches_id_token`: 対象は、nonce のあるリクエストに対して規則がコードを発行した場合です。その後にどのコマンドと交換が続いても、そのコードに対する ID トークンの nonce は同じ値です。nonce のないリクエストに対する ID トークンには、nonce がありません。
  - 証明: [`proofs/identity_requests.lyr`](../../proofs/identity_requests.lyr)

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
- `other_user_session_is_closed`: Cookie に別の利用者の継続中のセッションがある状態で、利用者がサインインする場合の定理です。対象は、期限内の進行中のログインに対する最初の `sign_in` です。条件は、ブラウザーと Cookie の秘密が一致し、候補の番号が未使用であることです。その進行中のログインがまだセッションを開いていないか、開いたセッションが状態に存在して終了していないことも条件です。このとき規則は Cookie のセッションを終了します。
  - 証明: [`proofs/login_other_user.lyr`](../../proofs/login_other_user.lyr)
- `sign_in_is_refused_once_its_session_is_over` と `consent_is_refused_once_its_session_is_over`: 対象は、進行中のログインで先に開いたセッションが、終了しているか状態に存在しない場合です。このとき `sign_in` と `answer_consent` は `stale_login` を返します。効果は、どのセッションも進行中のログインも変更せず、コードを許可しません。効果を適用しても、ログインの状態は変わりません。これらの定理は、`other_user_session_is_closed` が除外する場合を対象とします。その場合、別の利用者のセッションは継続します。
  - 証明: [`proofs/login_over.lyr`](../../proofs/login_over.lyr)
- `finished_session_is_over` と `missing_session_is_over`: 上の2つの定理が使う確認は、終了したセッションと状態に存在しないセッションを終了済みと扱います。
  - 証明: [`proofs/login_over.lyr`](../../proofs/login_over.lyr)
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
  - 証明: [`proofs/ownership_exchanges.lyr`](../../proofs/ownership_exchanges.lyr)
- `backed_exchange_is_unchanged`: `rule` がコードを交換し、`backing_of` が `backed` を返せば、`exchange_for_user` は `rule` と同じ結果を返します。
  - 証明: [`proofs/ownership_exchanges.lyr`](../../proofs/ownership_exchanges.lyr)
- `replay_is_unchanged`: `rule` が再提示を記録する場合、`exchange_for_user` は `rule` と同じ結果を返します。
  - 証明: [`proofs/ownership_exchanges.lyr`](../../proofs/ownership_exchanges.lyr)

### UserInfo

`answer_userinfo` は[規則](rules.md#userinfo)で説明しています。一般的な定理は任意の状態について成り立ちます。これらの定理で「アクセストークンのコードが利用者に対応する」とは、状態がトークンとそのコードを記録し、そのコードの対応がその利用者を示すことです。

- `claims_come_from_bearer`: `answer_userinfo` がクレームを返す場合、`judge_bearer` はそのトークンを受理し、クレームの利用者を返しています。
  - 証明: [`proofs/userinfo_answers.lyr`](../../proofs/userinfo_answers.lyr)
- `claims_name_bound_user`: `answer_userinfo` がクレームを返す場合、クレームの利用者はトークンのコードに記録された利用者です。この定理は、状態がトークンとそのコードおよびコードの対応を記録していることを前提にします。
  - 証明: [`proofs/userinfo_answers.lyr`](../../proofs/userinfo_answers.lyr)
- `issuance_binds_token`: `respond` が ID トークンを発行した交換の直後、アクセストークンのコードは ID トークンの `sub` の利用者に対応します。
  - 証明: [`proofs/userinfo_subjects.lyr`](../../proofs/userinfo_subjects.lyr)
- `bound_code_keeps_its_binding` と `logout_keeps_code_binding`: `login_rule` と `logout_rule` のどのコマンドの結果を適用しても、既にあるコードと利用者の対応は変わりません。
  - 証明: [`proofs/login_bindings.lyr`](../../proofs/login_bindings.lyr)
- `step_keeps_token_bound`: 1つの操作は、どの状態からでもこの対応を保ちます。操作は、`rule` のコマンド・`respond` による交換・`login_rule` のコマンド・`logout_rule` のコマンドのどれかです。これらの操作は、発行・交換・再提示による失効・時間の経過・サインイン・同意・サインアウトを含みます。
  - 証明: [`proofs/userinfo_steps.lyr`](../../proofs/userinfo_steps.lyr)
- `bound_token_claims_name_bound_user`: この対応がある状態で `answer_userinfo` がトークンについてクレームを返す場合、クレームの利用者は対応の利用者です。
  - 証明: [`proofs/userinfo_subjects.lyr`](../../proofs/userinfo_subjects.lyr)
- `userinfo_subject_matches_id_token`: 対象は、`respond` が ID トークンを発行した交換の後に、`step_keeps_token_bound` の操作が任意の順序で任意の回数続く場合です。その後に `answer_userinfo` がその交換のアクセストークンについてクレームを返せば、クレームの利用者は ID トークンの `sub` の利用者と同じです。列は任意の状態から始まります。`answer_userinfo` がトークンを拒否する場合、この定理は何も示しません。
  - 証明: [`proofs/userinfo_history.lyr`](../../proofs/userinfo_history.lyr)
- `example_is_issued`・`example_exchange_reaches`・`example_pass_reaches`・`example_join_reaches`・`example_is_answered`・`example_history_reaches`: これらは特定の状態と値についての定理です。`example_is_issued` は、交換が ID トークンを発行することを示します。`example_exchange_reaches` は、交換の後の状態を示します。`example_pass_reaches` は、時刻が進んだ後の状態を示します。`example_join_reaches` は、別の利用者が最初のセッションの Cookie の秘密を持たずにサインインした後の状態を示します。`example_is_answered` は、最後の状態で UserInfo が ID トークンと同じ利用者を返すことを示します。各段階の最後の状態は、次の段階の最初の状態と同じ定義です。これらの状態は [`proofs/userinfo_example_states.lyr`](../../proofs/userinfo_example_states.lyr) で定義しています。`example_history_reaches` は、交換の直後の状態から2つの操作の列が最後の状態に達することを示します。
  - 証明: [`proofs/userinfo_example_exchange.lyr`](../../proofs/userinfo_example_exchange.lyr)・[`proofs/userinfo_example_join.lyr`](../../proofs/userinfo_example_join.lyr)・[`proofs/userinfo_examples.lyr`](../../proofs/userinfo_examples.lyr)・[`proofs/userinfo_history_examples.lyr`](../../proofs/userinfo_history_examples.lyr)

`userinfo_subject_matches_id_token` をこの例に直接当てはめた証明はありません。このような証明では、Lyren の検査が容量の上限を超えるためです。例の最初の状態は手で書いた値です。規則が空の状態からこの状態に到達できることは示していません。

OpenID Connect Core の 5.3.2 節は、UserInfo の応答の `sub` と ID トークンの `sub` の照合をクライアントに要求しています。`userinfo_subject_matches_id_token` により、交換の後の任意の操作の列の後で、規則が返すクレームについてこの照合は失敗しません。定理は利用者の番号を比較します。そのためホストは、2つの番号を同じ方法で `sub` に変換する必要があります。

### ログアウト後の戻り先

`choose_departure` は[規則](rules.md#ログアウト後の戻り先)で説明しています。定理は、記載した条件を満たすすべての `departure_request` で成り立ちます。

- `unverified_hint_is_refused`・`hint_of_other_algorithm_is_refused`・`hint_of_other_key_is_refused`・`hint_of_other_issuer_is_refused`: 読み取れるヒントの署名が未検証の場合、`choose_departure` はリクエストを拒否します。アルゴリズム、鍵、発行者が違う場合も同じです。
  - 証明: [`proofs/logout_departures.lyr`](../../proofs/logout_departures.lyr)
- `unreadable_hint_is_refused`: `choose_departure` は、読み取れないヒントを持つリクエストを拒否します。
  - 証明: [`proofs/logout_departures.lyr`](../../proofs/logout_departures.lyr)
- `unregistered_uri_is_refused`: `choose_departure` は、URI が `return_uri_unregistered` のリクエストを拒否します。
  - 証明: [`proofs/logout_departures.lyr`](../../proofs/logout_departures.lyr)
- `other_client_id_is_refused`: 信頼できるヒントを持つリクエストの `client_id` がヒントの対象者と違えば、`choose_departure` はそのリクエストを拒否します。
  - 証明: [`proofs/logout_departures.lyr`](../../proofs/logout_departures.lyr)
- `uri_of_other_client_is_refused`: 対象は、信頼できるヒントと登録済みの URI を持つリクエストです。`registered` がヒントの対象者と違えば、`choose_departure` は拒否します。
  - 証明: [`proofs/logout_departures.lyr`](../../proofs/logout_departures.lyr)
- `only_the_named_client_is_returned_to`: `choose_departure` が利用者をクライアントに戻す場合、リクエストには信頼できるヒントがあります。そのクライアントはヒントの対象者です。
  - 証明: [`proofs/logout_departures.lyr`](../../proofs/logout_departures.lyr)
- `request_without_hint_never_returns`: `no_hint` のリクエストは、利用者をクライアントに戻しません。
  - 証明: [`proofs/logout_departures.lyr`](../../proofs/logout_departures.lyr)
- `registered_uri_of_named_client_is_returned_to`: 規則は、次の条件をすべて満たすと利用者をヒントの対象者に戻します。ヒントは信頼できます。`client_id` は省略されるか対象者と一致します。`registered` は対象者です。URI は `return_uri_registered` です。このため、規則はすべての戻りを拒否するわけではありません。
  - 証明: [`proofs/logout_departures.lyr`](../../proofs/logout_departures.lyr)

`sub` のないヒントと `unusable_audience` のヒントを対象とする定理はありません。

### サインアウトの確認

`logout_rule` は[規則](rules.md#ログアウト)で説明しています。この節の定理で「記録」とは、コマンドが指定するログアウトのリクエストの番号を持つ `logouts` の記録です。

- `request_closes_no_session`: `request_logout` はセッションを終了しません。
  - 証明: [`proofs/logout_answers.lyr`](../../proofs/logout_answers.lyr)
- `refused_request_changes_nothing`: `choose_departure` がログアウトのリクエストを拒否すると、`logout_rule` は `logout_refused` を返して何も変更しません。
  - 証明: [`proofs/logout_answers.lyr`](../../proofs/logout_answers.lyr)
- `signed_in_user_is_asked`: 次の条件をすべて満たすと、`logout_rule` はヒントの有無にかかわらず、リクエストのセッションを示す `confirmation_page` を返します。`choose_departure` はリクエストを受け付けます。有効なセッションがあります。記録はありません。
  - 証明: [`proofs/logout_answers.lyr`](../../proofs/logout_answers.lyr)
- `request_without_user_completes`: `choose_departure` が受け付けるリクエストに有効なセッションがなければ、`logout_rule` は戻り先を持つ `logout_complete` を返して何も変更しません。
  - 証明: [`proofs/logout_answers.lyr`](../../proofs/logout_answers.lyr)
- `answer_to_unknown_request_changes_nothing`: 記録のない回答には、`stale_logout` を返して何も変更しません。
  - 証明: [`proofs/logout_answers.lyr`](../../proofs/logout_answers.lyr)
- `answer_from_other_browser_changes_nothing`: 記録と違うブラウザーからの回答には、`stale_logout` を返して何も変更しません。
  - 証明: [`proofs/logout_answers.lyr`](../../proofs/logout_answers.lyr)
- `answer_after_expiry_changes_nothing`: 現在の時刻が記録の有効期限に達した後の回答には、`stale_logout` を返して何も変更しません。
  - 証明: [`proofs/logout_answers.lyr`](../../proofs/logout_answers.lyr)
- `canceled_logout_closes_no_session` と `canceled_logout_never_returns`: `logout_canceled` の回答はセッションを終了せず、利用者をクライアントに戻しません。
  - 証明: [`proofs/logout_answers.lyr`](../../proofs/logout_answers.lyr)
- `changed_session_closes_no_session`: 記録がある回答の有効なセッションが記録のセッションと違う場合、その回答はセッションを終了しません。
  - 証明: [`proofs/logout_answers.lyr`](../../proofs/logout_answers.lyr)
- `changed_session_is_asked_about`: 次の条件をすべて満たすと、規則は回答のセッションを示す `confirmation_page` をもう一度返します。記録は `awaiting_answer` で、有効期限内です。回答は、記録のブラウザーからの `logout_confirmed` です。回答の有効なセッションは、記録のセッションと違います。
  - 証明: [`proofs/logout_answers.lyr`](../../proofs/logout_answers.lyr)
- `only_the_target_is_closed`: 記録がある場合、回答が終了できるのは記録のセッションだけです。
  - 証明: [`proofs/logout_answers.lyr`](../../proofs/logout_answers.lyr)
- `only_the_shown_session_is_closed`: どの状態でも、回答が終了できるのは `shown` のセッションだけです。
  - 証明: [`proofs/logout_answers.lyr`](../../proofs/logout_answers.lyr)
- `session_that_was_never_shown_is_not_closed`: ログアウトのコマンドの任意の列で、規則は確認画面で示したことのないセッションを終了しません。列は空の `logouts` から始まり、確認の有効期間はすべての手順で同じです。手順の間に、時刻とログインの状態はどのように変わってもかまいません。この定理は、すべての回答の `shown` が、それより前の手順で規則が返した確認画面のセッションであることを前提とします。この前提は利用者のブラウザーについてのもので、規則は確認しません。
  - 証明: [`proofs/logout_history.lyr`](../../proofs/logout_history.lyr)
- `answer_ends_only_a_session_shown_to_its_browser`: ログアウトのコマンドのどの列の後も、回答が終了できるのは、規則がその回答のブラウザーに確認画面で示したセッションだけです。列は空の `logouts` から始まります。時刻、有効期間、ログインの状態は、手順の間でどのように変わってもかまいません。定理は回答した画面について何も仮定しないため、偽造された回答も対象とします。
  - 証明: [`proofs/browser_confirmations.lyr`](../../proofs/browser_confirmations.lyr)
- `confirmed_logout_finishes_the_session`: 次の条件をすべて満たすと、確認は記録のセッションを終了します。記録は `awaiting_answer` で、有効期限内です。回答は、記録のブラウザーからの `logout_confirmed` です。記録のセッションは `session_running` です。回答の `shown` は、記録のセッションです。回答が持つセッションの番号は、記録のセッションです。
  - 証明: [`proofs/logout_answers.lyr`](../../proofs/logout_answers.lyr)
- `confirmed_logout_without_user_finishes_the_session`: 次の条件をすべて満たすと、確認は記録のセッションを終了します。記録は `awaiting_answer` で、有効期限内です。回答は、記録のブラウザーからの `logout_confirmed` です。記録のセッションは `session_running` です。回答の `shown` は、記録のセッションです。回答には有効なセッションがありません。
  - 証明: [`proofs/logout_answers.lyr`](../../proofs/logout_answers.lyr)
- `finished_session_stays_finished_after_logout`: `logout_rule` のどの操作の結果を `apply_logout` で適用しても、終了したセッションは終了したままです。
  - 証明: [`proofs/logout_answers.lyr`](../../proofs/logout_answers.lyr)

### セッションの終了後のリクエスト

次の定理は、`login_rule` と `logout_rule` のコマンドを任意の順序で並べた、任意の長さのすべての列を対象とします。列には、複数のタブからのリクエスト、再送されたリクエスト、攻撃者のリクエストも含まれます。列は、セッションが終了している任意の状態から始まります。時刻、有効期間、`rule` の状態は、コマンドの間でどのように変わってもかまいません。モデルは[脅威モデル](threat-model.md)で説明しています。

- `ended_session_never_resumes`: どの列の後も、セッションは終了したままです。
  - 証明: [`proofs/browser_ended_sessions.lyr`](../../proofs/browser_ended_sessions.lyr)
- `ended_session_code_is_never_exchanged`: どの列の後も、`exchange_for_user` は、対応がこのセッションを示すコードの交換を受理しません。
  - 証明: [`proofs/browser_ended_codes.lyr`](../../proofs/browser_ended_codes.lyr)
- `ended_session_never_gets_id_token`: どの列の後も、`respond` は、対応がこのセッションを示すコードに ID トークンを発行しません。
  - 証明: [`proofs/browser_ended_id_tokens.lyr`](../../proofs/browser_ended_id_tokens.lyr)
- `ended_session_bearer_is_always_refused`: どの列の後も、`judge_bearer` は、コードの対応がこのセッションを示すアクセストークンを拒否します。
  - 証明: [`proofs/browser_ended_tokens.lyr`](../../proofs/browser_ended_tokens.lyr)

後の3つの定理は、列の後の状態にあるコードの対応を使います。コードの対応が変わらないことは `code_binding_never_changes` が示します。

次の例は、この拒否が実際に起こることを示します。どちらの例でも、コードのセッションは終了しています。

- `code_of_ended_session_passes_the_other_checks`: `rule` はセッションを確認しないため、交換を受理します。
  - 証明: [`proofs/browser_ended_examples.lyr`](../../proofs/browser_ended_examples.lyr)
- `code_of_ended_session_is_refused`: 同じリクエストに、`exchange_for_user` は `invalid_grant` を返します。
  - 証明: [`proofs/browser_ended_examples.lyr`](../../proofs/browser_ended_examples.lyr)

### セッションとコードの利用者

次の定理は、[セッションの終了後のリクエスト](#セッションの終了後のリクエスト)の定理と同じ種類の列を対象とします。この列は、`login_rule` と `logout_rule` のコマンドを任意の順序で並べた任意の長さの列です。列には、複数の利用者と複数のブラウザーのリクエストが含まれます。

- `session_user_never_changes`: 列の前後でセッションが継続中であれば、そのセッションの利用者は同じです。
  - 証明: [`proofs/browser_session_users.lyr`](../../proofs/browser_session_users.lyr)
- `login_browser_and_client_never_change`: 進行中のログインの記録のブラウザーとクライアントは、どの列の後も同じです。
  - 証明: [`proofs/browser_login_starts.lyr`](../../proofs/browser_login_starts.lyr)
- `code_binding_never_changes`: コードの対応は、どの列の後も同じです。
  - 証明: [`proofs/browser_code_bindings.lyr`](../../proofs/browser_code_bindings.lyr)
- `bound_user_is_session_user`: 空の状態から始まるどの列の後も、コードの対応が示すセッションが継続中であれば、そのセッションの利用者はコードの対応の利用者と一致します。
  - 証明: [`proofs/browser_bound_users.lyr`](../../proofs/browser_bound_users.lyr)

次の例は、定理の条件を満たせることを示します。各例は、前の例の結果の状態から始まります。最初の例は空の状態から始まります。3件のリクエストを1つの列にまとめた例は、検査器の容量を超えるため証明していません。

- `request_starts_a_sign_in`・`sign_in_opens_a_session`・`consent_binds_a_code`: 例は次の手順を順に示します。リクエストがログインの記録を作ります。利用者5のサインインがセッション2を開始します。同意がコード4をセッション2と利用者5に対応させます。
  - 証明: [`proofs/browser_flow_examples.lyr`](../../proofs/browser_flow_examples.lyr)

### サインインの試行回数の制限

`attempt_rule` は[規則](rules.md#サインインの試行回数の制限)で説明しています。操作の列についての定理では、各手順のコマンドと時刻は任意です。この列の中で記録を変更するのは規則だけです。そのためこれらの定理は、ホストが記録を変更するか削除する場合を対象にしません。

- `source_admissions_stay_within_the_limit`: 1つの期間に規則が受け付ける送信元の試行は、最大 `source_limit` 件です。前提は3つあります。`window` は1以上です。列は `initial_attempts` から始まります。上限と `window` はすべての手順で同じです。
  - 証明: [`proofs/attempts_admissions.lyr`](../../proofs/attempts_admissions.lyr)
- `pair_admissions_stay_within_the_limit`: 組の1つの区切りでは、受け付けた数から返却した数を引いた値が `pair_limit` 以下です。区切りは、正しいパスワードが組の回数を0に戻すと終わります。受け付けた試行の期間の終わりが別の時刻になる場合も終わります。次の区切りでは、受け付けた数を数え直します。前提は3つあります。`window` は1以上です。列は `initial_attempts` から始まります。上限と `window` はすべての手順で同じです。
  - 証明: [`proofs/attempts_admissions.lyr`](../../proofs/attempts_admissions.lyr)
- `source_counts_stay_within_the_limit` と `pair_counts_stay_within_the_limit`: 送信元の記録の回数は `source_limit` を超えず、組の記録の回数は `pair_limit` を超えません。前提は2つあります。列は `initial_attempts` から始まります。上限と `window` はすべての手順で同じです。
  - 証明: [`proofs/attempts_history.lyr`](../../proofs/attempts_history.lyr)
- `a_limit_of_zero_admits_nothing` と `a_pair_limit_of_zero_admits_nothing`: `source_limit` か `pair_limit` が0の場合、規則はどの状態でもどの時刻でも試行を受け付けません。期間が終わった後も同じです。
  - 証明: [`proofs/attempts_properties.lyr`](../../proofs/attempts_properties.lyr)
- `an_admission_needs_room_on_both_sides`: 規則が試行を受け付けるのは、送信元と組の回数がどちらも上限未満の場合だけです。
  - 証明: [`proofs/attempts_rules.lyr`](../../proofs/attempts_rules.lyr)
- `a_full_source_is_refused_with_its_end` と `a_full_pair_is_refused_with_its_end`: 上限に達した送信元には、その期間の終わりを持つ `attempt_limited` を返します。送信元が上限未満で組が上限に達している場合、応答は組の期間の終わりを持つ `attempt_limited` です。どちらの拒否も何も保存しません。
  - 証明: [`proofs/attempts_rules.lyr`](../../proofs/attempts_rules.lyr)
- `a_refusal_changes_nothing`: `attempt_limited` になるコマンドは何も変更しません。
  - 証明: [`proofs/attempts_rules.lyr`](../../proofs/attempts_rules.lyr)
- `an_admitted_attempt_writes_both_records`: 受け付けた試行は、送信元の記録と組の記録の両方を保存します。保存する回数は、判定に使った回数に1を足した値です。終わりの時刻と世代は、判定に使った値と同じです。
  - 証明: [`proofs/attempts_properties.lyr`](../../proofs/attempts_properties.lyr)
- `a_first_attempt_of_a_source_starts_its_window` と `a_first_attempt_of_a_pair_starts_its_window`: 対象は、記録のない送信元と記録のない組です。受け付けた試行は、回数が1で世代が0の記録を保存します。期間の終わりは、現在の時刻に `window` を足した時刻です。
  - 証明: [`proofs/attempts_properties.lyr`](../../proofs/attempts_properties.lyr)
- `an_admission_counts_one_at_the_source` と `an_admission_counts_one_at_the_pair`: 対象は、期間の途中で1件以上を数えている記録です。受け付けた試行は回数に1を足し、終わりの時刻と世代を変えません。
  - 証明: [`proofs/attempts_properties.lyr`](../../proofs/attempts_properties.lyr)
- `a_running_window_is_kept`・`an_ended_window_starts_again`・`a_window_with_nothing_counted_starts_again`: これらの定理の対象は、規則が予約の判定に使う記録です。期間の途中で1件以上を数えている記録は、規則がそのまま判定に使います。期間が終わった記録と1件も数えていない記録では、規則は回数が0の新しい期間を判定に使います。新しい期間は世代を引き継ぎます。規則が記録を保存するのは、試行を受け付けた場合だけです。
  - 証明: [`proofs/attempts_rules.lyr`](../../proofs/attempts_rules.lyr)
- `a_source_window_never_moves_back`: 記録が1件以上を数えていれば、どのコマンドも送信元の期間の終わりを前の時刻に移しません。
  - 証明: [`proofs/attempts_windows.lyr`](../../proofs/attempts_windows.lyr)
- `a_source_limit_lifts_when_its_window_ends` と `a_pair_limit_lifts_when_its_window_ends`: 対象は、1以上の上限に達した記録です。その期間が終わった後は、もう一方の記録がその時点で上限未満であれば規則は試行を受け付けます。定理は、2つの時点で同じ記録を使います。
  - 証明: [`proofs/attempts_properties.lyr`](../../proofs/attempts_properties.lyr)
- `other_sources_are_kept` と `other_pairs_are_kept`: コマンドは、試行を予約しない送信元の記録を変更しません。指定しない組の記録も変更しません。
  - 証明: [`proofs/attempts_properties.lyr`](../../proofs/attempts_properties.lyr)
- `clearing_keeps_the_sources` と `returning_keeps_the_sources`: `clear_failures` と `return_attempt` は、送信元の記録を変更しません。
  - 証明: [`proofs/attempts_rules.lyr`](../../proofs/attempts_rules.lyr)
- `clearing_opens_a_new_round`: 記録がある組の `clear_failures` は `failures_cleared` になります。保存する記録の回数は0で、世代は1を足した値です。終わりの時刻は変わりません。
  - 証明: [`proofs/attempts_rules.lyr`](../../proofs/attempts_rules.lyr)
- `clearing_a_pair_without_a_record_stores_an_ended_window`: 記録がない組の `clear_failures` は `failures_cleared` になります。保存する記録は、回数も世代も0です。終わりの時刻は現在の時刻です。
  - 証明: [`proofs/attempts_rules.lyr`](../../proofs/attempts_rules.lyr)
- `a_return_in_its_own_window_counts_one_off`: 対象は、期間の途中で1件以上を数えている組の記録です。終わりの時刻と世代が記録と同じ返却は `attempt_returned` になります。保存する回数は1を引いた値です。終わりの時刻と世代は変わりません。
  - 証明: [`proofs/attempts_returns.lyr`](../../proofs/attempts_returns.lyr)
- `an_ended_window_takes_nothing_back`・`another_window_takes_nothing_back`・`another_round_takes_nothing_back`・`a_pair_without_a_record_takes_nothing_back`・`an_empty_count_takes_nothing_back`: 次のどれかに当てはまる返却は `nothing_returned` になり、何も保存しません。コマンドの終わりの時刻に達している場合。終わりの時刻か世代が記録と違う場合。組の記録がない場合。記録が1件も数えていない場合。
  - 証明: [`proofs/attempts_rules.lyr`](../../proofs/attempts_rules.lyr)
- `rounds_never_fall`: どの操作の列でも、組の記録はなくならず世代は減りません。前提として、上限と `window` はすべての手順で同じです。
  - 証明: [`proofs/attempts_rounds.lyr`](../../proofs/attempts_rounds.lyr)
- `nothing_is_returned_after_a_clear` と `a_reservation_from_before_a_clear_is_never_returned`: 組の正しいパスワードを通知した後は、それより前の予約の返却は回数を減らしません。後にどの操作が続いても同じです。1つ目の定理の対象は、通知の時点の記録の世代以下の世代を持つ返却です。2つ目の定理の対象は、組が以前に持っていた記録の終わりの時刻と世代を持つ返却です。どちらの定理も、上限と `window` がすべての手順で同じであることを前提とします。
  - 証明: [`proofs/attempts_rounds.lyr`](../../proofs/attempts_rounds.lyr)

### 確認画面の例

特定の値での、1件のリクエストと1件の回答の例です。ブラウザーが `answer_ends_only_a_session_shown_to_its_browser` の条件を満たせることを示します。

- `request_shows_the_session`: ブラウザー7のログアウトのリクエストに、規則はセッション2の確認画面を返します。
  - 証明: [`proofs/browser_confirmation_examples.lyr`](../../proofs/browser_confirmation_examples.lyr)
- `page_is_seen_by_its_browser` と `page_is_not_seen_by_another_browser`: モデルは、この画面をブラウザー7について記録し、ブラウザー8については記録しません。
  - 証明: [`proofs/browser_confirmation_examples.lyr`](../../proofs/browser_confirmation_examples.lyr)
- `answer_ends_the_shown_session`: ブラウザー7の回答は、セッション2を終了します。
  - 証明: [`proofs/browser_confirmation_examples.lyr`](../../proofs/browser_confirmation_examples.lyr)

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
  - 証明: [`proofs/login_earlier_examples.lyr`](../../proofs/login_earlier_examples.lyr)
- `sign_in_sent_twice_after_expiry_keeps_the_spare_session`: 先のセッションが期限切れの例です。1回目の再送で規則はそのセッションを終了し、予備の番号でセッションを開きます。2回目の再送で規則はそのセッションを維持し、同意画面を返します。
  - 証明: [`proofs/login_resend_examples.lyr`](../../proofs/login_resend_examples.lyr)
- `sign_in_sent_again_keeps_the_spare_number`: 最初のサインインで候補の番号が使用中のため、規則が予備の番号でセッションを開く例です。サインインを再送すると、規則は予備の番号を維持します。
  - 証明: [`proofs/login_spare_examples.lyr`](../../proofs/login_spare_examples.lyr)
- `cookie_session_of_the_same_user_is_closed_when_the_earlier_one_is_kept`: 再送で規則が先のセッションを維持する場合、規則は Cookie のセッションを終了します。この例の Cookie のセッションは、利用者が同じで番号が異なります。
  - 証明: [`proofs/login_earlier_examples.lyr`](../../proofs/login_earlier_examples.lyr)
- `earlier_session_is_closed_by_a_new_sign_in_of_the_same_user` と `earlier_session_is_closed_by_a_sign_in_of_another_user`: 進行中のログインがサインイン画面に戻った後の例です。次のサインインは、利用者が同じでも別でも、先に開いたセッションを終了します。
  - 証明: [`proofs/login_earlier_examples.lyr`](../../proofs/login_earlier_examples.lyr)
- `other_user_stays_signed_in_when_the_sign_in_is_over`: 進行中のログインで開いたセッションが終了していて、Cookie に別の利用者の継続中のセッションがある例です。`sign_in` は `stale_login` を返し、別の利用者のセッションは継続します。この例は、`other_user_session_is_closed` に先のセッションについての条件が必要な理由を示します。
  - 証明: [`proofs/login_over_examples.lyr`](../../proofs/login_over_examples.lyr)
- `consent_allowed_on_another_session_closes_the_earlier_one` と `consent_denied_on_another_session_closes_the_earlier_one`: 同意の回答が、サインインで開いたセッションとは別の継続中のセッションの Cookie で届く例です。利用者が同意を許可する場合も拒否する場合も、規則は先のセッションを終了します。
  - 証明: [`proofs/login_consent_examples.lyr`](../../proofs/login_consent_examples.lyr)

### ログアウトの例

この節の定理は、特定の状態と値に対する `logout_rule` の結果を示します。一般の性質ではありません。

- `request_shows_the_confirmation_page`・`confirmation_returns_to_the_client`・`confirmation_ends_the_session`: 信頼できるヒントと有効なセッションを持つリクエストは、確認画面になります。確認は利用者をクライアントに戻し、セッションを終了します。
  - 証明: [`proofs/logout_examples.lyr`](../../proofs/logout_examples.lyr)
- `request_without_session_returns_at_once` と `request_without_hint_stays`: セッションがない場合、信頼できるヒントを持つリクエストはすぐに利用者をクライアントに戻します。ヒントのないリクエストは `stays` になります。
  - 証明: [`proofs/logout_examples.lyr`](../../proofs/logout_examples.lyr)
- `request_with_a_used_number_is_refused`: 有効なセッションを持つ同じ番号の2回目のリクエストは、`logout_number_in_use` になります。
  - 証明: [`proofs/logout_examples.lyr`](../../proofs/logout_examples.lyr)
- `cancel_shows_the_cancel_page` と `cancel_without_a_proven_session_stays`: 取り消しは取り消しの画面になります。`session_unproven` の取り消しは `stays` になります。
  - 証明: [`proofs/logout_examples.lyr`](../../proofs/logout_examples.lyr)
- `confirmation_sent_twice_returns_again` と `confirmation_sent_twice_with_another_session_is_stale`: 確認がセッションを終了した後の2回目の確認は、利用者をもう一度クライアントに戻します。別の有効なセッションを持つ2回目の確認は `stale_logout` になります。
  - 証明: [`proofs/logout_repeats.lyr`](../../proofs/logout_repeats.lyr)
- `old_page_does_not_end_the_other_session`・`old_page_is_answered_with_the_new_page`・`new_page_ends_the_other_session`: 規則が別のセッションについて確認し直した場合の定理です。そのセッションを持つ古い画面からの2回目の確認は、どのセッションも終了せず、そのセッションについての確認画面になります。新しい画面からの確認は、そのセッションを終了します。
  - 証明: [`proofs/logout_repeats.lyr`](../../proofs/logout_repeats.lyr)
- `cancel_after_the_confirmation_is_stale` と `confirmation_after_the_cancel_is_stale`: 確認後の取り消しと、取り消し後の確認は `stale_logout` になります。
  - 証明: [`proofs/logout_repeats.lyr`](../../proofs/logout_repeats.lyr)

### サインインの試行回数の制限の例

この節の定理は、特定の状態と値に対する[サインインの試行の規則](rules.md#サインインの試行回数の制限)の結果を示します。一般の性質ではありません。

- `one_below_the_limit_of_the_pair_is_admitted`・`the_limit_of_the_pair_is_refused`・`the_limit_of_the_source_is_refused_with_its_own_end`: 上限まで残り1件の組は受け付けます。上限に達した組は拒否します。上限に達した送信元は、送信元の期間の終わりを示して拒否します。
  - 証明: [`proofs/attempts_examples.lyr`](../../proofs/attempts_examples.lyr)
- `a_limit_of_zero_refuses_the_first_attempt`: `source_limit` が0の場合、規則は最初の試行を拒否します。
  - 証明: [`proofs/attempts_examples.lyr`](../../proofs/attempts_examples.lyr)
- `the_first_attempt_starts_the_window`・`a_window_still_runs_one_second_before_its_end`・`a_window_ends_at_its_end`: 記録のない番号は新しい期間になります。期間は終わりの時刻の1単位前にはまだ続いており、終わりの時刻に終了します。
  - 証明: [`proofs/attempts_examples.lyr`](../../proofs/attempts_examples.lyr)
- `the_first_attempt_is_counted_on_both_sides` と `a_source_and_a_pair_with_one_number_stay_apart`: 最初に受け付けた試行は、送信元と組の両方で数えます。同じ番号の送信元と組は別の記録を持ちます。
  - 証明: [`proofs/attempts_rule_examples.lyr`](../../proofs/attempts_rule_examples.lyr)
- `the_right_password_keeps_the_end_and_opens_a_round` と `a_window_cleared_in_one_second_starts_again`: 正しいパスワードは、期間の終わりを変えずに世代に1を足します。正しいパスワードと同じ時刻の試行は、新しい期間を始めます。この例では、新しい期間の終わりは前の期間の終わりと同じです。
  - 証明: [`proofs/attempts_clear_examples.lyr`](../../proofs/attempts_clear_examples.lyr)
- `an_attempt_from_before_the_clear_is_not_returned` と `an_attempt_of_the_new_round_is_returned`: どちらの例でも、コマンドの終わりの時刻は記録の終わりの時刻と同じです。前の世代の試行は返却されません。現在の世代の試行は返却されます。
  - 証明: [`proofs/attempts_clear_examples.lyr`](../../proofs/attempts_clear_examples.lyr)
- `a_returned_attempt_is_counted_off`・`an_attempt_is_not_returned_when_its_window_ends`・`nothing_is_returned_from_an_empty_count`: 期間の途中の返却は回数を減らします。期間の終わりの返却と、回数が0の記録への返却は何も返却しません。
  - 証明: [`proofs/attempts_return_examples.lyr`](../../proofs/attempts_return_examples.lyr)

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
- `relative_post_logout_uri_is_refused`・`post_logout_fragment_is_refused`・`post_logout_wildcard_is_refused`・`post_logout_http_is_refused`・`post_logout_scheme_without_period_is_refused`: 規則は、絶対 URI でないログアウト後のリダイレクト URI を拒否します。fragment があるもの・ワイルドカードがあるもの・すべての `http` の URI も拒否します。scheme が `https` でも `http` でもなくピリオドを含まないものも拒否します。
  - 証明: [`proofs/registration_post_logout.lyr`](../../proofs/registration_post_logout.lyr)
- `web_post_logout_private_scheme_is_warned`: 規則は、scheme が `https` でも `http` でもなくピリオドを含む、Web アプリケーションのログアウト後のリダイレクト URI に警告を出します。対象は、fragment とワイルドカードのない URI です。
  - 証明: [`proofs/registration_post_logout.lyr`](../../proofs/registration_post_logout.lyr)
- `refused_post_logout_uri_refuses_client` と `refused_client_stays_refused_after_post_logout_uri`: 拒否すべきログアウト後のリダイレクト URI を渡すと、`judge_post_logout_uri` の結果は `refused` になります。後の URI を渡しても `refused` は変わりません。
  - 証明: [`proofs/registration_post_logout.lyr`](../../proofs/registration_post_logout.lyr)
- `https_post_logout_uri_is_clean` と `native_private_post_logout_scheme_is_clean`: これらの例の結果は `nothing_found` です。
  - 証明: [`proofs/registration_post_logout.lyr`](../../proofs/registration_post_logout.lyr)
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

### Discovery

これらの定理の対象は、[Discovery](rules.md#discovery) のメタデータを決める `metadata_of` です。

- `published_basic_is_accepted` と `accepted_basic_is_published`: 公開する文書が `client_secret_basic` を含むのは、設定が `client_secret_basic` を受け付けるときであり、そのときに限ります。
  - 証明: [`proofs/metadata_support.lyr`](../../proofs/metadata_support.lyr)
- `published_none_is_accepted` と `accepted_public_is_published`: 公開する文書が `none` を含むのは、設定が `none` を受け付けるときであり、そのときに限ります。
  - 証明: [`proofs/metadata_support.lyr`](../../proofs/metadata_support.lyr)
- `refusing_both_is_rejected`・`rejected_refuses_basic`・`rejected_refuses_public_clients`: 規則が公開を拒否するのは、設定がどちらの方式も受け付けないときであり、そのときに限ります。
  - 証明: [`proofs/metadata_rejections.lyr`](../../proofs/metadata_rejections.lyr)
- `basic_method_has_accepted_client` と `none_method_has_accepted_client`: 公開する各方式には、`judge_client` が `nothing_found` を返すクライアントの宣言があります。`client_secret_basic` についての宣言は、`client_secret` を使う機密クライアントです。`none` についての宣言は、`no_client_authentication` のパブリッククライアントです。
  - 証明: [`proofs/metadata_clients.lyr`](../../proofs/metadata_clients.lyr)
