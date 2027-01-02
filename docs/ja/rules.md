# 規則

[English](../rules.md) | 日本語

この文書では、`spec/` の規則の構造を説明します。コードの発行・交換のリクエスト・アクセストークンの利用・ID トークンのクレーム・セッション・ログインと同意・ログアウト・サインインの試行回数の制限を処理する流れも説明します。クライアントの登録と認可リクエストのリダイレクトを判定する方法も説明します。この文書では、UserInfo の応答のクレームと Discovery のメタデータで公開する機能を規則が決める方法も説明します。用語は[性質](properties.md)で定義しています。

## 構造

関数 `rule` は状態とコマンドを受け取り、応答と最大1つのイベントを返します。イベントは、別の関数 `apply` で状態に適用します。最初の状態は `initial` です。

- [`spec/model.lyr`](../../spec/model.lyr): 状態・コマンド・イベント・応答の型、および `initial`
- [`spec/rules.lyr`](../../spec/rules.lyr): `rule`
- [`spec/issue.lyr`](../../spec/issue.lyr): 関数 `check_issue`
- [`spec/redemption.lyr`](../../spec/redemption.lyr): 判定関数 `decide` と関数 `check_client`・`check_redirect`・`check_verifier`
- [`spec/apply.lyr`](../../spec/apply.lyr): `apply`
- [`spec/access.lyr`](../../spec/access.lyr): 専用の状態を持つ[アクセストークン](#アクセストークン)の規則
- [`spec/identity.lyr`](../../spec/identity.lyr): [ID トークン](#id-トークン)のクレームの規則。コードごとの nonce を保持し、利用者・認証の時刻・セッションをログインの記録から取得する
- [`spec/session.lyr`](../../spec/session.lyr): [セッション](#セッション)の規則
- [`spec/prompts.lyr`](../../spec/prompts.lyr): [リクエストの判断](#リクエストの判断)
- [`spec/login.lyr`](../../spec/login.lyr): [ログインと同意](#ログインと同意)の関数 `login_rule`
- [`spec/ownership.lyr`](../../spec/ownership.lyr): [コードとトークンの利用者](#コードとトークンの利用者)の確認
- [`spec/userinfo.lyr`](../../spec/userinfo.lyr): [UserInfo](#userinfo) の応答のクレームを決める関数 `answer_userinfo`
- [`spec/departure.lyr`](../../spec/departure.lyr): [ログアウト後の戻り先](#ログアウト後の戻り先)を決める関数 `choose_departure`
- [`spec/logout.lyr`](../../spec/logout.lyr): [ログアウト](#ログアウト)の関数 `logout_rule`
- [`spec/attempts.lyr`](../../spec/attempts.lyr): 専用の状態を持つ[サインインの試行回数の制限](#サインインの試行回数の制限)の関数 `attempt_rule`
- [`spec/registration.lyr`](../../spec/registration.lyr): [クライアントの登録](#クライアントの登録)を判定する関数 `judge_client`・`judge_uri`・`judge_post_logout_uri`。`rule` はこの3つを呼び出さない
- [`spec/request.lyr`](../../spec/request.lyr): [認可リクエスト](#認可リクエスト)を判定する関数 `check_request`。`rule` はこの関数を呼び出さない
- [`spec/metadata.lyr`](../../spec/metadata.lyr): [Discovery](#discovery) のメタデータで公開する機能を決める関数 `metadata_of`。`rule` はこの関数を呼び出さない

生成した TypeScript・Rust・Blood は、`spec/identity.lyr`・`spec/session.lyr`・`spec/prompts.lyr`・`spec/login.lyr`・`spec/ownership.lyr`・`spec/userinfo.lyr`・`spec/departure.lyr`・`spec/logout.lyr`・`spec/attempts.lyr`・`spec/metadata.lyr` の規則を含みます。ライブラリはこれらの規則を公開しません。

`apply` はイベントに応じて状態を次のように変更します。

- `code_issued`: 未使用のコードの追加
- `code_exchanged`: コードを使用済みに変更し、有効なトークンを追加
- `replay_detected`: コードから発行したトークンの失効
- `time_passed`: 時刻の値を1増加

## ホスト

ホストは、規則を呼び出すプログラムです。コードとトークンの番号はホストが選択します。ホストは各リクエストの事実も渡します。

コードの発行で、ホストは次の事実を渡します。

- コードの発行先のクライアント
- コードの有効期限
- OAuth の区分
- クライアントの種別。値は `confidential` か `public`
- 認可リクエストに `code_challenge` があったかどうか
- 認可リクエストに `nonce` があったかどうか

交換のリクエストで、ホストは次の事実を渡します。

- リクエストを送ったクライアント
- クライアント認証の結果。成功・認証情報なし・失敗の3つ
- `redirect_uri` がリクエストに含まれていたかどうかと、その比較結果
- `code_verifier` がリクエストに含まれていたかどうかと、その検証結果

ホストは、状態が持つ時刻を現在の時刻に更新します。規則は、この時刻をコードの有効期限と比較します。

ホストは認証情報がないことをそのまま渡します。認証情報なしを許すかどうかは規則が決めます。

## 応答

- `accepted`: 規則がコマンドを受け付けたことを示す値
- `invalid_client`: クライアント認証の失敗を示すエラー。発行先の機密クライアントが認証情報を送らない場合も、規則はこの値を返す
- `invalid_grant`: コードの交換の拒否を示すエラー。`code_challenge` のあるコードの交換に `code_verifier` がない場合も、規則はこの値を返す
- `invalid_request`: 必須のパラメーターの不足か、`code_challenge` と `code_verifier` の有無の食い違いを示すエラー。交換の場合は、`check_client` が受け付ける発行先のクライアントに適用する。規則は次の場合にこの値を返す
  - コードの発行で、必要な `code_challenge` がない
  - OAuth 2.0 の区分のコードの交換で、`redirect_uri` がない
  - `code_challenge` のないコードの交換で、`code_verifier` が送られた
  - PKCE が必要なのにコードに `code_challenge` がなく、交換のリクエストにも `code_verifier` がない
- `host_reused_number`: ホストの選択したコードかトークンの番号が使用済みであることを示す値。クライアントに対するエラーではない

## コードの発行

規則は、コードと一緒に次の事実を記録します。

- クライアント
- 有効期限
- OAuth の区分
- クライアントの種別
- 認可リクエストに `code_challenge` があったかどうか

交換のリクエストの処理では、記録した値を使います。そのため、発行後にクライアントの登録が変わっても発行済みのコードの扱いは変わりません。

関数 `check_issue` は、規則がコードを発行できるかどうかを判定します。引数は次の4つです。

- `oauth_version`: `oauth_2_0` か `oauth_2_1`
- `client_kind`: `confidential` か `public`
- `code_challenge`: `with_challenge` か `without_challenge`
- `nonce_presence`: `with_nonce` か `without_nonce`

戻り値は `issue_allowed` か `challenge_missing` です。

- `code_challenge` がある場合、戻り値は常に `issue_allowed` です。
- `code_challenge` がない場合、戻り値が `issue_allowed` になる組み合わせは1つだけです。区分が `oauth_2_0` で種別が `confidential` の `with_nonce` です。ほかの場合はすべて `challenge_missing` です。

`check_issue` が `challenge_missing` を返すと、`rule` は `invalid_request` を返して何も変更しません。`rule` はこの判定をコードの番号の使用状況より先に行います。

## 交換のリクエストの処理

```mermaid
flowchart TD
    request["exchange_code"] --> issued{"コードは発行済みか"}
    issued -- いいえ --> unknown{"クライアント認証に失敗したか"}
    unknown -- はい --> unknownClient["invalid_client<br/>イベントなし"]
    unknown -- いいえ --> unknownGrant["invalid_grant<br/>イベントなし"]
    issued -- "はい: 未使用か使用済み" --> authentication

    subgraph decision["decide"]
        authentication{"check_client はクライアントを受け付けるか"}
        client{"発行先のクライアントか"}
        missing{"redirect_missing か verifier_unpaired があるか"}
        mismatch{"redirect_mismatch か verifier_mismatch があるか"}
        status{"コードは使用済みか"}
        time{"コードは期限切れか"}
        authentication -- はい --> client
        client -- はい --> missing
        missing -- いいえ --> mismatch
        mismatch -- いいえ --> status
        status -- いいえ --> time
    end

    authentication -- いいえ --> rejectClient["reject_client<br/>invalid_client<br/>イベントなし"]
    client -- いいえ --> rejectGrant["reject_grant<br/>invalid_grant<br/>イベントなし"]
    missing -- はい --> rejectRequest["reject_request<br/>invalid_request<br/>イベントなし"]
    mismatch -- はい --> rejectGrant
    time -- はい --> rejectGrant
    status -- はい --> replay["report_replay<br/>invalid_grant<br/>replay_detected"]
    time -- いいえ --> redeem["redeem"]
    redeem --> free{"トークンの番号は未使用か"}
    free -- はい --> accepted["accepted<br/>code_exchanged"]
    free -- いいえ --> reused["host_reused_number<br/>イベントなし"]
```

## 判定関数 `decide`

`decide` は6つの引数を受け取ります。`redirect_check` と `verifier_check` は3つの値のいずれかを取ります。ほかの4つの引数は2つの値のいずれかを取ります。次の一覧は引数の順に並べ、各引数を型の名前で示しています。

1. `client_check`: 規則がクライアントを受け付けるかどうか。値は `client_accepted` か `client_rejected` です。規則が [`check_client`](#関数-check_client) で求めます。
2. `client_match`: リクエストを送ったクライアントが発行先のクライアントかどうか。値は `same_client` か `different_client` です。規則が2つのクライアントを比較して求めます。
3. `code_status`: コードが使用済みかどうか。値は `code_unused` か `code_redeemed` です。規則が状態から求めます。
4. `redirect_check`: `redirect_uri` の確認の結果。値は `redirect_allowed`・`redirect_mismatch`・`redirect_missing` のいずれかです。規則が [`check_redirect`](#関数-check_redirect) で求めます。
5. `verifier_check`: `code_verifier` の確認の結果。値は `verifier_allowed`・`verifier_mismatch`・`verifier_unpaired` のいずれかです。規則が [`check_verifier`](#関数-check_verifier) で求めます。
6. `timeliness`: コードが有効期限内かどうか。値は `in_time` か `expired` です。現在の時刻がコードの有効期限より前であれば、規則は `in_time` とします。

戻り値は次の5つのいずれかです。

- `redeem`: コードの交換
- `report_replay`: 再提示の記録
- `reject_client`: クライアントの拒否
- `reject_grant`: コードの拒否
- `reject_request`: リクエストの拒否

## 関数 `check_client`

`check_client` は次の3つの引数を受け取ります。

- `client_match`: リクエストを送ったクライアントが発行先のクライアントかどうか。値は `same_client` か `different_client`
- `client_kind`: コードに記録したクライアントの種別。値は `confidential` か `public`
- `client_authentication`: クライアント認証の結果。値は `authenticated`・`no_credentials`・`unauthenticated` のいずれか。`no_credentials` は認証情報が送られなかったことを表す。`unauthenticated` は認証の失敗を表す

戻り値は `client_accepted` か `client_rejected` です。

- `authenticated` の場合、戻り値は `client_accepted` です。
- `unauthenticated` の場合、戻り値は `client_rejected` です。
- 発行先のクライアントが `no_credentials` の場合、戻り値は種別で決まります。パブリッククライアントは `client_accepted` です。機密クライアントは `client_rejected` です。
- 発行先と別のクライアントが `no_credentials` の場合、戻り値は `client_accepted` です。

記録した種別は発行先のクライアントのものです。そのため、規則は別のクライアントの判断にこの種別を使えません。別のクライアントに対しては、`decide` がクライアントの比較で `reject_grant` を返します。応答は `invalid_grant` です。

## 関数 `check_redirect`

`check_redirect` は次の2つの引数を受け取ります。

- `oauth_version`: コードに記録した OAuth の区分。値は `oauth_2_0` か `oauth_2_1`
- `redirect_match`: 比較の結果。値は `same_redirect_uri`・`different_redirect_uri`・`no_redirect_uri` のいずれか。`no_redirect_uri` はリクエストに `redirect_uri` がなかったことを表す

戻り値は `redirect_allowed`・`redirect_mismatch`・`redirect_missing` のいずれかです。

## 関数 `check_verifier`

`check_verifier` は次の4つの引数を受け取ります。

- `oauth_version`: コードに記録した OAuth の区分。値は `oauth_2_0` か `oauth_2_1`
- `client_kind`: コードに記録したクライアントの種別。値は `confidential` か `public`
- `code_challenge`: コードが `code_challenge` を記録しているかどうか。値は `with_challenge` か `without_challenge`
- `verifier_match`: ホストによる検証の結果。値は `verifier_matches`・`verifier_differs`・`no_verifier` のいずれか。`no_verifier` はリクエストに `code_verifier` がなかったことを表す

戻り値は `verifier_allowed`・`verifier_mismatch`・`verifier_unpaired` のいずれかです。

`code_challenge` のあるコードでは、戻り値は次のとおりです。

- `verifier_matches` の場合は `verifier_allowed` です。
- `verifier_differs` か `no_verifier` の場合は `verifier_mismatch` です。

`code_challenge` のないコードでは、戻り値は次のとおりです。

- リクエストに `code_verifier` がある場合は、値にかかわらず `verifier_unpaired` です。
- リクエストに `code_verifier` がなく、区分が `oauth_2_0` で種別が `confidential` の場合は `verifier_allowed` です。
- リクエストに `code_verifier` がないほかの場合は `verifier_unpaired` です。

## OAuth 2.0 と OAuth 2.1 の違い

コードの OAuth の区分は `oauth_2_0` か `oauth_2_1` です。2つの区分で規則が異なる点は、`redirect_uri` の省略と PKCE の2つです。

OAuth 2.1 は Internet-Draft であり、正式な標準ではありません。このプロジェクトは `draft-ietf-oauth-v2-1-18` を参照しています。モデルは、すべての認可リクエストが `redirect_uri` を含む OpenID Connect を前提とします。

### `redirect_uri` の省略

`check_client` が受け付ける発行先のクライアントからのリクエストでは、規則は `redirect_uri` を次のように確認します。

- 区分が `oauth_2_0` のコードのリクエストに `redirect_uri` がない場合、規則は `invalid_request` を返して何も変更しません。
- 区分が `oauth_2_1` のコードのリクエストに `redirect_uri` がない場合、規則は省略を許可します。
- リクエストに `redirect_uri` がある場合、規則はどちらの区分でも値を比較します。値が一致しなければ、規則は `invalid_grant` を返します。ただし `check_verifier` が `verifier_unpaired` を返す場合、規則は `invalid_request` を返します。

### PKCE

- 区分が `oauth_2_1` の場合、すべてのクライアントに PKCE が必須です。
- 区分が `oauth_2_0` の場合、パブリッククライアントには PKCE が必須です。
- 区分が `oauth_2_0` の場合、機密クライアントは PKCE を省略できることがあります。条件は認可リクエストに `nonce` があることです。

区分が `oauth_2_0` でも機密クライアントが `code_challenge` を送った場合、交換には `code_verifier` が必要です。`code_verifier` がない場合のエラーを名指しした標準はありません。規則は RFC 7636 の 4.6 節の解釈として `invalid_grant` を返します。理由は[対応表](../../generated/standards/conformance.ja.md#設計判断)の設計判断 `omitted_verifier_is_a_mismatch` に記載しています。

OAuth 2.0 の区分の要件の根拠は RFC 9700 の 2.1.1 節です。OAuth 2.1 の草案は PKCE の要件に例外を認めています。規則は `oauth_2_1` の区分でこの例外を使いません。

## アクセストークン

[`spec/access.lyr`](../../spec/access.lyr) は、ホストがアクセストークンを受理してよいかどうかを判定します。トークンの有効期間も制限します。この規則は `rule` の状態を参照しますが、変更しません。生成した TypeScript と Rust と Blood は、この規則を含みます。

### 状態

型 `access_state` は2つの表を持ちます。最初の状態は `initial_access` で、どちらの表も空です。

- `terms`: 各トークンを発行したセッションと、トークンの有効期限
- `sessions`: 各セッションの状態。値は `unknown_session`・`session_ongoing`・`session_ended`

`spec/access.lyr` はセッションの開始と終了を定義せず、`judge_access` は `access_state` からセッションの状態を読み取ります。[セッションの規則](#セッション)は、ログインの状態からこの値を作ります。

### 受理

関数 `judge_access` は、2つの状態とトークンの番号を受け取ります。次の条件をすべて満たす場合だけ `access_accepted` を返します。

- トークンが発行済みで、失効していない。
- トークンの有効期限が記録されていて、現在の時刻が有効期限より前である。
- トークンを発行したセッションが `session_ongoing` である。

それ以外の場合は `invalid_token` を返します。RFC 6750 の 3.1 節は、期限切れ・失効・その他の理由で無効なトークンに同じエラーを使います。そのため、応答は理由を区別しません。

対象の標準仕様には、終了したセッションのアクセストークンの拒否をサーバーに求める要求がありません。この拒否はこのプロジェクトの設計判断です。デモも同じ判断をしています。

### 有効期間

関数 `grant_access` は、新しいトークンの有効期限を記録できるかどうかを判定します。ホストは、トークン、セッション、有効期限、許可する最長の有効期間を渡します。記録は関数 `apply_grant` が行います。

`grant_access` は、次の条件をすべて満たす場合だけ `access_granted` を返します。

- 有効期限が現在の時刻より後である。
- 有効期限が、現在の時刻に最長の有効期間を足した時刻を超えない。
- セッションが `session_ongoing` である。
- トークンの有効期限がまだ記録されていない。2回目の記録を許可すると、トークンの有効期間が延びます。

それ以外の場合は `nothing_granted` を返し、状態は変わりません。

RFC 6750 の 5.2 節は有効期間の制限を求め、5.3 節は1時間以内を推奨しています。規則には時間の単位がないため、規則は1時間という値を確認できません。ホストは、最長の有効期間を時刻と同じ単位で渡す必要があります。

## ID トークン

[`spec/identity.lyr`](../../spec/identity.lyr) は、交換の応答に ID トークンを含める条件を決定します。`sub`・`aud`・`nonce`・`iat`・`exp`・`auth_time`・`sid` の値も決定します。この規則は、コードの発行では `rule` を、交換では [`exchange_for_user`](#コードとトークンの利用者) を呼び出します。そのため、この規則を使うホストは、これらの関数を別に呼び出しません。

規則は `iss` を決定しません。詳しくは[制限事項](limitations.md#モデルの対象外)で説明しています。

### 結果

関数 `respond` は、次の3つの結果のどれかを返します。

- `response_issued`: `exchange_for_user` の判定と、ID トークンのクレーム
- `response_refused`: 交換を受理しなかった `exchange_for_user` の判定。ID トークンはない
- `response_withheld`: `exchange_for_user` は交換を受理したが、ID トークンの有効期間が許可されない。状態は変わらず、コードは未使用のまま残る。ホストは有効期間を修正する必要がある

OpenID Connect Core の 3.1.3.3 節は、成功の応答に ID トークンを含めることを求めています。そのため `respond` は、受理した交換の判定をクレームなしで返しません。

`respond` はログインの状態を受け取ります。次の場合は、`rule` だけなら受理する交換も拒否します。判定は `invalid_grant` でイベントはなく、コードは未使用のまま残ります。

- コードに対応がない
- 対応が示すクライアントが、コードの発行先と異なる
- 対応が示すセッションが存在しないか、終了している
- 対応が示すセッションが、別の利用者のものである

セッションが期限に達しただけでは、交換を拒否しません。この動作は `exchange_for_user` と同じです。

### クレーム

- `subject`: コードの対応が示す利用者。OpenID Connect Core の 2 節は `sub` を必須としている
- `audience`: コードの発行先のクライアント。OpenID Connect Core の 2 節は、Relying Party の `client_id` を `aud` に含めることを求めている
- `nonce`: コードに対して記録した nonce。認可リクエストに nonce がなければ `no_nonce`。2 節は、リクエストと同じ値を求めている
- `issued_at`: 状態が持つ時刻
- `expires_at`: ホストが渡す有効期限
- `authenticated_at`: コードの対応が示すログインの時刻。クレーム `auth_time` に使用する
- `session`: コードの対応が示すセッション。クレーム `sid` に使用する

[対応](#コードとトークンの利用者)は、`login_rule` がコードを許可するときに作成します。`respond` へのリクエストには、利用者・時刻・セッションのフィールドがありません。そのため、呼び出し側はこれらに別の値を渡せません。

規則は `authenticated_at` と `session` を常に返します。これはこのプロジェクトの設計判断です。

- 2 節と 3.1.2.1 節が `auth_time` を必須とするのは、認可リクエストが `max_age` を使用する場合と、このクレームを Essential Claim として要求する場合だけです。それ以外の場合は任意です。規則は、リクエストがこのクレームを必要とするかどうかを記録しません。常に含めることで、この要求を満たします。
- OpenID Connect Front-Channel Logout 1.0 の 3 節と Back-Channel Logout 1.0 の 2.1 節は、`sid` を任意のクレームと定義しています。これらの仕様で `sid` の対応を表明するプロバイダーは、ID トークンにも `sid` を含めます。

`respond` は、[アクセストークン](#有効期間)と同じく `check_lifetime` で有効期限を確認します。有効期限は、現在の時刻より後でなければなりません。また、現在の時刻に最長の有効期間を足した時刻を超えてはなりません。2 節は `exp` を必須としていますが、有効期間の上限を定めていません。この上限はこのプロジェクトの設計判断です。

### 状態の構成

型 `identity_state` は、`rule` の状態と、コードごとの nonce の表を持ちます。最初の状態は `initial_identity` です。規則は nonce を番号で表し、生成したコードは nonce を文字列で表します。

ホストは次の関数を使用します。

1. `issue_noted` は、コードの発行を nonce とともに判定します。nonce の有無は nonce の値から決定し、`issuance` のフィールド `nonce` は使用しません。結果は、判定と nonce を含みます。
2. `apply_noted` は、この結果を受け取り、判定の適用と nonce の記録を1回で行います。nonce を別の引数で受け取らないため、記録する nonce は `issue_noted` が判定した値と同じです。
3. `respond` は、ログインの状態を使って交換を判定します。
4. `apply_response` は、`respond` の結果を適用します。nonce は受け取りません。

### ID トークンについてのホストの責任

- ホストは、nonce の文字列にほかの処理をせずに ID トークンへ含める必要があります。生成したコードでは、`NonceValue` が文字列そのものを保持します。`spec/` の規則は文字列を番号で表すため、同じ文字列は同じ番号に、異なる文字列は異なる番号に対応する必要があります。
- 規則が `no_nonce` を返した場合、ホストはクレーム `nonce` を省略する必要があります。
- ホストは、有効期限と最長の有効期間を、時刻と同じ単位で渡す必要があります。`iat` と `exp` は、1970-01-01T00:00:00Z からの秒数です。
- ホストは、現在のログインの状態を `respond` に渡す必要があります。また、2つの状態の読み取りと変更を1つのトランザクションで行う必要があります。
- ホストは、`subject` を `sub` の値に変換する必要があります。この値は発行者の中で一意とし、別の利用者に再び割り当ててはなりません。長さは ASCII で255文字以内です。
- ホストは、`authenticated_at` を 1970-01-01T00:00:00Z からの秒数に変換して `auth_time` に設定する必要があります。
- ホストは、セッションごとに異なる `sid` の値を設定する必要があります。Cookie の秘密など、セッションの利用を可能にする値を含めてはなりません。デモは、セッションの識別子のダイジェストを使用しています。
- ID トークンの署名と鍵の管理は、ホストが行います。
- ホストは、OpenID Connect のリクエストに対してだけ、この規則を使用する必要があります。

## セッション

[`spec/session.lyr`](../../spec/session.lyr) は、セッションの状態と期限を定義します。セッションは、利用者、サインインの時刻、2つの期限、利用者が同意したクライアントを記録します。

### 状態

各セッションの番号は、次の3つの状態のいずれかを取ります。

- `no_session`: 未ログイン
- `session_running`: 継続中
- `session_finished`: 終了

終了したセッションは、継続中に戻りません。

関数 `status_of` は、この3つの状態を[アクセストークン](#アクセストークン)の `unknown_session`・`session_ongoing`・`session_ended` に写します。関数 `access_view` はセッションの番号を1つ受け取ります。この関数は、`access_state` のその番号の状態を、ログインの状態からこの対応で設定します。このため、ホストはそのセッションの状態を二重に持ちません。

### 期限

セッションは次の2つの期限を持ちます。

- 操作がない期間の期限
- サインインから数える期限

規則が利用者をログイン中と扱う条件は3つです。セッションが継続中であること、Cookie の秘密が一致すること、現在の時刻が両方の期限より前であることです。セッションを利用して延びるのは、操作がない期間の期限だけです。規則は、リクエストに対して同意画面を返すときと、コードを許可するときを利用と数えます。

## リクエストの判断

[`spec/prompts.lyr`](../../spec/prompts.lyr) は、認可リクエストがログイン画面、同意画面、コードの許可、エラーのどれになるかを判定します。判定には `prompt`、`max_age`、期待する利用者、利用者の同意の有無を使います。

規則がセッションを再利用できるのは、次の条件をすべて満たす場合だけです。

- 利用者がログイン中である。
- サインインからの経過時間が `max_age` を超えない。経過時間が `max_age` と等しい場合は有効です。`max_age` が0の場合、規則は常にログインを要求します。
- リクエストに期待する利用者がある場合、セッションの利用者がその利用者である。

結果は `prompt` で次のように決まります。

- `login`: 規則はログイン画面を返します。
- `none`: 規則はセッションを再利用できなければ `login_required` を返します。利用者が未同意であれば `consent_needed` を返します。それ以外の場合はコードを許可します。
- `consent`: 規則はセッションを再利用できなければログイン画面を返します。それ以外の場合は同意画面を返します。
- 指定なし: 規則はセッションを再利用できなければログイン画面を返します。利用者が未同意であれば同意画面を返します。それ以外の場合はコードを許可します。

関数 `read_prompt` は `prompt` の値を読み取ります。`none` に、サインインの要求、同意の要求、ほかの値のいずれかが付く場合、`read_prompt` は `prompt_conflict` を返します。リクエストに `login` と `consent` の両方がある場合、規則は `login` として扱います。

## ログインと同意

[`spec/login.lyr`](../../spec/login.lyr) は関数 `login_rule` を定義します。`login_rule` は、`rule` の状態、ログインの状態、有効期間、コマンドを受け取ります。戻り値は応答と効果で、関数 `apply_login` が効果を状態に適用します。ログインの状態は、セッション、進行中のログイン、コードの対応を持ちます。コードの対応は、コードのクライアント、利用者、セッション、サインインの時刻の記録です。

`login_rule` の操作は次の4つです。

- `request_login`: 認可リクエストを受け取り、[リクエストの判断](#リクエストの判断)に従う操作
- `sign_in`: パスワードの照合結果を受け取る操作
- `answer_consent`: 同意画面での利用者の回答を受け取る操作
- `sign_out`: セッションを終了する操作

規則がコードを許可するのは、利用者がログイン中で、かつクライアントに同意済みか今回の操作で同意した場合だけです。`sign_in` が成功すると、規則は同意画面を返します。

`sign_in` と `answer_consent` は、ログインが存在しない場合、別のブラウザーのものである場合、期限切れの場合、完了している場合に `stale_login` を返します。

そのサインインで先に開いたセッションが終了しているか、状態に存在しない場合も、`sign_in` と `answer_consent` は `stale_login` を返します。このとき規則は、どのセッションも変更せず、進行中のログインをそのまま残し、コードを許可しません。そのため、あるタブでサインアウトした利用者は、同じサインインの古いタブからパスワードを再送しても、新しいセッションを開けません。同じブラウザーの別のサインインがそのセッションを終了した後も、規則は古いタブに同じ応答を返します。利用者は、新しい認可リクエストからやり直せます。期限を過ぎただけのセッションは終了していません。そのため、この確認を理由に規則がそのセッションを拒否することはありません。

### サインイン時のセッション番号

規則はセッションの番号を次のように決めます。

- Cookie の秘密が一致し、Cookie のセッションが継続中かつ期限内で、利用者が同じ場合、規則は同じ番号で新しいセッションを始めます。新しいセッションは同意を引き継ぎません。
- それ以外の場合、規則は新しい番号でセッションを開きます。

ホストは、同意の回答より前に同じサインインを再送できます。規則がそのサインインで先に開いたセッションを維持するのは、次の条件をすべて満たす場合だけです。

- セッションが継続中かつ期限内である。
- セッションの利用者が同じである。
- セッションの番号が、Cookie の番号、候補の番号、予備の番号のいずれかと等しい。

先のセッションが終了しているか状態に存在しない場合、規則は上で説明したとおり `stale_login` を返します。それ以外の場合、規則は上の決め方で番号を決めます。

ホストは、新しい番号の候補と予備を渡します。両方が使用済みであれば、規則は `number_in_use` を返します。

### サインインで終了するセッション

番号を決めた後、規則は次のセッションの番号が決めた番号と異なれば、そのセッションを終了します。規則は、これらのセッションの利用者を比較しません。

- その進行中のログインで先に開いたセッション
- Cookie の秘密が一致する場合の、Cookie の継続中のセッション

サインインした利用者が期待する利用者でなければ、規則は `login_required` を返します。この場合も、規則はサインインした利用者のセッションを開き、上のセッションを終了します。

同意の回答に `code_allowed` か `access_denied` を返す場合も、Cookie の秘密が一致し、Cookie に別の番号の継続中のセッションがあれば、規則はその進行中のログインで先に開いたセッションを終了します。回答に対して規則がサインイン画面を返す場合は、次の `sign_in` が先のセッションを終了します。

## コードとトークンの利用者

[`spec/ownership.lyr`](../../spec/ownership.lyr) は、`login_rule` が作るコードの対応を使って、コードとアクセストークンの利用者を確認します。

- `exchange_for_user`: 交換のリクエストに `rule` を適用する関数。この関数が交換を受け付ける条件は、コードに対応があること、クライアントが対応と一致すること、対応のセッションが継続中で対応の利用者のものであることです。`rule` が受け付ける交換でこの確認に失敗した場合、この関数は `invalid_grant` を返し、イベントを出しません。
- `judge_bearer`: トークンの有効条件のセッションについて `access_view` を適用し、その戻り値に `judge_access` を適用する関数。この関数は、利用者、クライアント、セッションがコードの対応と一致することも確認します。戻り値は利用者か `bearer_refused` です。

セッションの期限切れだけでは、これらの関数はトークンを拒否しません。トークンは自身の有効期限で終了します。セッションが終了すると、これらの関数はそのセッションのコードとトークンを拒否します。セッションは、サインアウト、サインイン、同意の回答で終了することがあります。

利用者は、自分のセッションの Cookie を持ってサインインし直すことがあります。セッションが期限内であれば番号が変わらないため、このサインインを理由にこれらの関数が以前のコードとトークンを拒否することはありません。期限切れの後は、サインインが前のセッションを終了するため、これらの関数は以前のコードとトークンを拒否します。

`grant_access` は `access_state` を受け取るため、ホストは記録するセッションについての `access_view` の戻り値を渡します。

## UserInfo

[`spec/userinfo.lyr`](../../spec/userinfo.lyr) は、UserInfo の応答のクレームを決めます。関数 `answer_userinfo` は、`rule` の状態・`access_state`・ログインの状態・トークンの番号を受け取ります。この関数は、どの状態も変更しません。

この関数は、次の2つの応答のどちらかを返します。

- `userinfo_claims`: 利用者のクレーム。この関数がこの応答を返すのは、[`judge_bearer`](#コードとトークンの利用者) がアクセストークンを受理した場合だけです。この応答は、`judge_bearer` が返した利用者の番号を持ちます。
- `userinfo_refused`: `judge_bearer` がアクセストークンを拒否したことを示す応答。

クレームは `sub` だけです。OpenID Connect Core の 5.3.2 節は、応答に `sub` を含めることを要求しています。規則の状態は、scope と利用者の属性を記録しません。そのため規則は、`profile`・`email`・`address`・`phone` の各 scope のクレームを返しません。

### UserInfo についてのホストの責任

- ホストは、`userinfo_claims` の利用者を `sub` として返す必要があります。
- ホストは、この利用者の番号を [ID トークン](#id-トークン)の `subject` と同じ方法で `sub` に変換する必要があります。
- `userinfo_refused` の場合、ホストは RFC 6750 のエラー `invalid_token` で応答する必要があります。
- ホストは、scope `openid` を付与されたアクセストークンに対してだけ、`answer_userinfo` を使用する必要があります。規則は scope を記録しないため、`answer_userinfo` は `openid` のないトークンに対しても利用者を返します。このようなトークンに対して、ホストはエラー `insufficient_scope` を返す必要があります。RFC 6750 の 3.1 節はこのエラーを定義し、ステータスコード 403 を推奨しています。

## ログアウト

ログアウトの規則は、ログアウトのリクエストを判定します。利用者にサインアウトを確認してから、セッションを終了します。[`spec/departure.lyr`](../../spec/departure.lyr) は関数 `choose_departure` を定義します。この関数は、リクエストを受け付けるかどうかと戻り先を決めます。[`spec/logout.lyr`](../../spec/logout.lyr) は関数 `logout_rule` を定義します。この関数は、ログアウトのリクエストと確認画面の回答を処理します。

[`login_rule`](#ログインと同意) には操作 `sign_out` が残っています。`sign_out` は、利用者の確認が済んだかどうかを調べずにセッションを終了します。そのためホストは、利用者への確認に `logout_rule` を使います。

### 状態

型 `logout_state` は2つのフィールドを持ちます。最初の状態は `initial_logout` です。

- `login`: ログインの状態 `login_state`。`logout_rule` はこのフィールドのセッションを参照して終了するため、ホストはセッションを二重に持ちません。
- `logouts`: 確認画面に進んだログアウトのリクエストの表

`logouts` の記録は、ブラウザー、終了するセッション、戻り先、確認の有効期限、進行状況を持ちます。進行状況は `awaiting_answer`・`logout_done`・`kept_signed_in` のいずれかです。終了するセッションは、そのログアウトのリクエストに対して直近の `confirmation_page` が示したセッションです。

`logout_rule` は、`rule` の状態、`logout_state`、確認の有効期間、コマンドを受け取ります。`rule` の状態から読み取るのは現在の時刻だけです。戻り値は、応答、終了するセッション、`logouts` の変更です。終了するセッションと変更は、関数 `apply_logout` が状態に適用します。

`logout_rule` の操作は `request_logout` と `answer_logout` の2つです。応答は次のとおりです。

- `logout_refused`: ログアウトのリクエストの拒否
- `logout_complete`: 応答が持つ戻り先への移動。戻り先はプロバイダーの画面にとどまる `stays` か、クライアントを指定する `returns_to`
- `confirmation_page`: セッションについての確認画面の表示。応答はそのセッションの番号を持ちます。ホストはその番号を画面に含め、回答と一緒に受け取ります
- `cancel_page`: サインアウトを取り消した画面の表示
- `stale_logout`: 回答を受け付けないことを示す値
- `logout_number_in_use`: ログアウトのリクエストの番号が使用済みであることを示す値

### `id_token_hint` の確認

ホストは `id_token_hint` を `no_hint`・`unreadable_hint`・`readable_hint` のいずれかとして渡します。`readable_hint` の場合、ホストは6つの事実を渡します。規則がヒントを信頼するのは、次の条件をすべて満たす場合だけです。

- 署名が検証済みである。値は `signature_verified`。
- 署名アルゴリズムが想定したものである。値は `expected_algorithm`。
- 鍵がプロバイダーの鍵である。値は `own_key`。
- 発行者がプロバイダーである。値は `own_issuer`。
- ヒントに `sub` がある。値は `with_subject`。
- 対象者が1つのクライアントを示す。値は `single_audience` で、`unusable_audience` ではない。

どれか1つでも満たさない場合と、ヒントを読み取れない場合、`choose_departure` は `departure_refused` を返します。このとき規則は、ログアウトのリクエスト全体を拒否します。

規則は、有効期限が切れたヒントを拒否しません。RP-Initiated Logout 1.0 の2節は、最近のセッションの ID Token をプロバイダーが期限切れでも受け入れるべきと定めています。そのため、ヒントの事実は有効期限を含みません。規則は、ヒントのセッションが最近のものかどうかを確認しません。

### ログアウト後の戻り先

`choose_departure` は、次の4つのフィールドを持つ `departure_request` を受け取ります。

- `hint`: `id_token_hint` の事実
- `asked`: `client_id`。値は `client_omitted` か、クライアントを指定する `client_asked`
- `registered`: ホストが URI の比較に使った登録のクライアント
- `uri`: 比較の結果。値は `return_uri_absent`・`return_uri_registered`・`return_uri_unregistered` のいずれか

戻り値は `departure_refused` か `departure_allowed` です。`departure_allowed` は `stays` か `returns_to` を持ちます。

規則が利用者をクライアントに戻すのは、次の条件をすべて満たす場合だけです。

- リクエストに信頼できるヒントがある。
- `client_id` が省略されているか、ヒントの対象者と一致する。
- URI が `return_uri_registered` である。
- `registered` がヒントの対象者である。

ヒントを信頼できない場合に加えて、規則は次の場合にリクエストを拒否します。

- URI が `return_uri_unregistered` である。
- 信頼できるヒントがあり、`client_id` がその対象者と違う。
- 信頼できるヒントと登録済みの URI があり、`registered` が対象者と違う。
- ヒントがなく、`client_id` が `registered` と違う。

それ以外の場合、利用者はプロバイダーの画面にとどまります。登録済みの URI があってもヒントがないリクエストは、この場合に含まれます。RP-Initiated Logout 1.0 の3節が、ヒントなどで対象を確認できないリダイレクトを認めないためです。

ヒントがない場合、規則はリクエストに URI がなくても `client_id` と `registered` を比較します。そのためホストは、この場合も `client_id` のクライアントを `registered` として渡す必要があります。

### ログアウトのリクエスト

`request_logout` でホストは、`departure_request`、Cookie が持つセッションの番号、`session_proof`、ログアウトのリクエストの番号、ブラウザーの番号を渡します。有効なセッションとは、規則が利用者をログイン中と扱うセッションです。条件は[期限](#期限)で説明しています。

`logout_rule` は次の順で判定します。

1. `choose_departure` がリクエストを拒否すれば、応答は `logout_refused` です。
2. 有効なセッションがなければ、応答は戻り先を持つ `logout_complete` です。規則は確認せず、セッションも終了しません。
3. ログアウトのリクエストの番号が使用済みであれば、応答は `logout_number_in_use` です。
4. それ以外の場合、応答はリクエストのセッションを示す `confirmation_page` です。規則はブラウザー、セッション、戻り先、有効期限を記録します。有効期限は、現在の時刻に確認の有効期間を足した時刻です。

有効なセッションがある場合、規則はヒントの有無にかかわらず必ず利用者に確認します。RP-Initiated Logout 1.0 は、ヒントのないリクエストなどで確認を必須としています。現在のセッションのヒントがある場合も確認するのは、このプロジェクトの設計判断です。ログアウトのリクエストだけでは、セッションは終了しません。

### 確認画面の回答

`answer_logout` でホストは、ログアウトのリクエストの番号、ブラウザーの番号、`shown`、回答、Cookie が持つセッションの番号、`session_proof` を渡します。`shown` は、回答した確認画面が示していたセッションの番号です。回答は `logout_confirmed` か `logout_canceled` です。

次の場合、応答は `stale_logout` で、何も変わりません。

- ログアウトのリクエストの番号を持つ記録がない。
- 回答が別のブラウザーから届いた。
- 現在の時刻が確認の有効期限に達している。

`awaiting_answer` の記録に対する `logout_confirmed` は、次のように処理します。

- `shown` が記録のセッションと違う場合、どのセッションも終了せず、規則はもう一度 `confirmation_page` を返します。回答に有効なセッションがあれば、規則はそのセッションを終了対象として記録し、画面はそのセッションを示します。なければ、画面は記録のセッションを示します。有効期限は変わりません。
- `shown` が記録のセッションで、回答の有効なセッションが記録のセッションと違う場合、どのセッションも終了しません。規則は回答のセッションを終了対象として記録し、そのセッションを示す `confirmation_page` を返します。有効期限は変わりません。
- それ以外の場合、規則は記録のセッションが継続中であれば終了します。期限を過ぎたセッションも終了します。応答は、記録した戻り先を持つ `logout_complete` です。そのセッションの Cookie がない場合も同じです。確認画面を返した時点で、ブラウザーがそのセッションを証明しているためです。

`awaiting_answer` の記録に対する `logout_canceled` は、どのセッションも終了せず利用者をクライアントに戻しません。有効なセッションがあれば、応答は `cancel_page` です。なければ、応答は `stays` を持つ `logout_complete` です。

ブラウザーは、確認の有効期限より前に回答を再送する場合があります。

- 確認の後に確認を再送すると、有効なセッションがない場合の応答は同じ戻り先を持つ `logout_complete` です。有効なセッションがある場合の応答は `stale_logout` です。
- 取り消しの後に取り消しを再送すると、有効なセッションがある場合の応答は `cancel_page` です。ない場合の応答は `stays` を持つ `logout_complete` です。
- 逆の回答を送る場合、応答は `stale_logout` です。

## サインインの試行回数の制限

[`spec/attempts.lyr`](../../spec/attempts.lyr) は、ホストがパスワードを照合するサインインの試行の回数を制限します。規則は、送信元の試行と送信元と利用者の組の試行を別々に数えます。ホストは、パスワードを照合する前に試行を予約します。そのため、同時に届く試行も上限を超えません。パスワードが正しい場合はホストがそのことを通知し、規則は組の回数を0に戻します。

関数 `attempt_rule` は、`rule` の状態・`attempt_state`・上限・コマンドを受け取ります。`rule` の状態から読み取るのは現在の時刻だけです。戻り値は、応答と記録の変更を持つ判定です。この判定は、関数 `apply_attempt` が `attempt_state` に適用します。[`login_rule`](#ログインと同意) は `attempt_rule` を呼び出さないため、ホストが両方を呼び出します。

### 状態

型 `attempt_state` は、2つの表 `sources` と `pairs` を持ちます。表を分けているため、同じ番号の送信元と組が混ざることはありません。最初の状態は `initial_attempts` で、両方の表が空です。

記録は次の値を持ちます。

- `made`: 規則が数えている試行の回数
- `until`: 期間の終わりの時刻
- `round`: 正しいパスワードが記録の回数を0に戻すたびに増える世代の番号

上限と期間は `attempt_rule` の引数です。規則は次の値を固定しません。

- `window`: 期間の長さ。単位は時刻と同じ
- `source_limit`: 送信元の上限
- `pair_limit`: 組の上限

### 期間

期間は、規則が試行を受け付けるときに次のいずれかに当てはまると始まります。

- 表にその番号の記録がない。
- 記録の期間が終わっている。
- 記録が数えている試行が1件もない。

新しい期間の終わりは、現在の時刻に `window` を足した時刻です。新しい記録は前の記録の世代を引き継ぎ、最初の記録の世代は0です。現在の時刻が終わりの時刻と等しいか後であれば、期間は終了しています。期間の途中の試行は、終わりの時刻を変えません。

### コマンドと応答

`attempt_rule` のコマンドは次の3つです。

- `reserve_attempt`: 送信元と組の試行の予約
- `clear_failures`: 組の正しいパスワードの通知
- `return_attempt`: 予約した試行の返却。指定する値は組・期間の終わり・世代

応答は次のとおりです。

- `attempt_admitted`: 規則が試行を数えたことを示す値
- `attempt_limited`: 上限に達していることを示す値。期間の終わりの時刻を持つ
- `failures_cleared`: 規則が組の回数を0に戻したことを示す値
- `attempt_returned`: 規則が組の回数を1減らしたことを示す値
- `nothing_returned`: 規則が何も返却しなかったことを示す値

### 試行の予約

`reserve_attempt` を、規則は次の順で判定します。

1. 送信元の回数が `source_limit` に達していれば、応答は送信元の期間の終わりを持つ `attempt_limited` です。
2. 組の回数が `pair_limit` に達していれば、応答は組の期間の終わりを持つ `attempt_limited` です。
3. それ以外の場合、応答は `attempt_admitted` です。規則は送信元と組の回数に1を足します。

拒否する予約は何も変更しません。両方の回数が上限に達している場合、応答が持つのは送信元の期間の終わりです。そのため、その時刻の予約を規則が組の上限で拒否することがあります。上限が0の場合、規則は応答の時刻を過ぎてもすべての予約を拒否します。

### 正しいパスワードの通知

`clear_failures` で、規則は組の回数を0にして世代に1を足します。期間の終わりは変えません。送信元の回数も変わりません。組の記録は試行を数えていない状態になります。そのため、次に受け付ける組の予約は新しい期間を始めます。組の記録がない場合、規則は回数が0で世代も0の記録を保存します。この記録の終わりの時刻は現在の時刻です。

### 予約の返却

`return_attempt` で規則が組の回数から1を引くのは、次の条件をすべて満たす場合だけです。

- 組の記録がある。
- 記録の期間が終わっていない。
- コマンドの終わりの時刻が、記録の終わりの時刻と等しい。
- コマンドの世代が、記録の世代と等しい。
- 記録が数えている試行が1件以上ある。

このとき応答は `attempt_returned` です。それ以外の場合の応答は `nothing_returned` で、何も変わりません。返却は送信元の回数を変えません。

世代の目的は、消去より前の予約の返却が消去より後の回数を減らさないようにすることです。予約と正しいパスワードの通知と次の予約が、同じ時刻に起きることがあります。この場合は新しい期間の終わりが前の期間の終わりと等しくなります。そのため、終わりの時刻だけでは2つの予約を区別できません。

### サインインの試行についてのホストの責任

- ホストは、リクエストの送信元と利用者を識別する方法を決めます。ホストは、同じ送信元には常に同じ番号を渡す必要があります。別の送信元には別の番号を渡します。組の番号も同じです。
- ホストは、試行を予約してからパスワードを照合する必要があります。照合するのは、応答が `attempt_admitted` の場合だけです。
- ホストは、`attempt_state` の読み取り・`attempt_rule` の呼び出し・`apply_attempt` の結果の保存を1つのトランザクションで行う必要があります。
- ホストは、受け付けた予約の `from_pair` が持つ組の記録の `until` と `round` を保持する必要があります。この値は `return_attempt` に渡します。
- ホストが返却してよいのは、パスワードを照合しなかった試行だけです。1つの試行の返却は1回までです。
- ホストは、正しいパスワードの場合にだけ `clear_failures` を送る必要があります。
- ホストは、期間が終わる前の記録を削除してはいけません。
- ホストは、1以上の `window` を渡す必要があります。`window` が0の場合は期間が始まると同時に終わるため、回数は試行を制限しません。
- `attempt_limited` への応答の形は、ホストが決めます。

## クライアントの登録

規則は、認可サーバーが登録を拒否すべきクライアントの宣言を検出します。規則は拒否と警告を分けます。生成した TypeScript と Rust と Blood は、この規則を含みます。

### 判定の結果

`judge_client`・`judge_uri`・`judge_post_logout_uri` は、型 `severity` の次の3つの値のいずれかを返します。

- `nothing_found`: 規則は問題を検出しなかった
- `warned`: ホストはクライアントを登録できるが、宣言には非推奨の選択がある
- `refused`: ホストはクライアントを登録してはならない

### ホストの使い方

ホストは、次の順でクライアントを判定します。

1. ホストは、クライアントの宣言を `judge_client` に渡します。
2. ホストは、登録する URI ごとに `judge_uri` を呼び出します。引数は、直前の結果、アプリケーションの種類、URI の3つです。後の呼び出しで結果が改善することはありません。
3. ホストは、ログアウト後のリダイレクト用に登録する URI ごとに `judge_post_logout_uri` を呼び出します。引数は `judge_uri` と同じ3つです。後の呼び出しで結果が改善することはありません。
4. ホストは、最後の結果が `refused` でない場合にだけクライアントを登録します。

宣言は次の値を持ちます。

- `kind`: `confidential` か `public`
- `application`: `web_application` か `native_application`
- `version`: `oauth_2_0` か `oauth_2_1`
- `pkce`: `pkce_required` か `pkce_optional`
- `method`: 認証方式。値は `client_secret`・`client_key`・`no_client_authentication` のいずれか
- `redirects`: `no_redirect_uris` か `some_redirect_uris`。ホストは、登録する URI があるかどうかだけを渡す

URI の解析はホストが行います。絶対 URI でなければ、ホストは `relative_uri` を渡します。絶対 URI の場合、ホストは `absolute_uri` に次の値を付けて渡します。

- `scheme`: `https_scheme`・`http_scheme`・`scheme_with_period`・`scheme_without_period` のいずれか。後の2つは、ほかの scheme を名前にピリオドがあるかどうかで分ける値
- `host`: `127.0.0.1` や `[::1]` などのループバック IP アドレスは `loopback_address`、`localhost` は `localhost_name`、それ以外は `other_host`
- `fragment`: `with_fragment` か `without_fragment`
- `wildcard`: `with_wildcard` か `without_wildcard`。URI のどこかに `*` があれば、ホストは `with_wildcard` を渡す。`*` は URI の文字として有効なため、規則は文字どおりの `*` を含む URI も拒否する

### 拒否する URI

- 絶対 URI でないもの。
  - 結果: `uri_not_absolute`
  - 根拠: RFC 6749 の 3.1.2 節の MUST。`standards/` では宣言していない
- fragment があるもの。
  - 結果: `fragment_refused`
  - 根拠: RFC 6749 の 3.1.2 節の MUST NOT。`standards/` では宣言していない
- ワイルドカードがあるもの。確認した範囲には、登録する URI のワイルドカードを MUST NOT で名指しする要求はありません。
  - 結果: `wildcard_refused`
  - 根拠: このプロジェクトの設計判断。この判断は、RFC 9700 の 2.1 節が MUST で求めるリダイレクト URI の完全一致の比較に基づく。RFC 9700 の 4.1.1 節は、ワイルドカードのパターンへの攻撃を説明している。OAuth 2.1 の草案の 7.3.2 節は、認可サーバーがリダイレクト URI を固定の集合に制限してワイルドカードの使用を防ぐと説明しているが、要求としては書いていない。`standards/` の識別子は `redirect_uri_is_compared_exactly`
- `http` の URI。ただし、ネイティブアプリがループバックアドレスか `localhost` で使うものを除きます。そのため、Web アプリケーションは開発環境であっても、ループバックの `http` の URI を登録できません。
  - 結果: `http_refused`
  - 根拠: RFC 9700 の 2.6 節の MUST NOT。`standards/` の識別子は `http_redirect_uri_is_not_allowed`
- scheme が `https` でも `http` でもなく、ピリオドを含まないもの。
  - 結果: `scheme_refused`
  - 根拠: RFC 8252 の 8.4 節の SHOULD。`standards/` の識別子は `private_use_scheme_without_period_is_rejected`

### ログアウト後のリダイレクト URI

`judge_post_logout_uri` は `post_logout_redirect_uris` の値を判定します。この項目は OpenID Connect RP-Initiated Logout 1.0 が定義しています。`standards/` は、この文書の要求を宣言していません。この節の拒否と警告は、すべてこのプロジェクトの判断です。結果の名前は、リダイレクト URI の結果と同じです。

規則は次の URI を拒否します。

- 絶対 URI でないもの。相対 URI は、戻り先のアプリケーションを特定しません。
  - 結果: `uri_not_absolute`
- fragment があるもの。RP-Initiated Logout 1.0 の2節は port・path・query を認めており、fragment には言及していません。
  - 結果: `fragment_refused`
- ワイルドカードがあるもの。RP-Initiated Logout 1.0 の3節は完全一致を MUST NOT で要求しているため、ワイルドカードは一致しません。
  - 結果: `wildcard_refused`
- すべての `http` の URI。ネイティブアプリケーションのループバックの URI も含みます。RP-Initiated Logout 1.0 の2節は、URI が `https` を使うことを SHOULD としています。同じ節が `http` を認めるのは、クライアントが confidential で、かつ OP が `http` を許可する場合だけです。規則は `http` を許可しません。ネイティブアプリケーションは、ピリオドを含む private-use URI scheme か、claimed `https` の URI を使えます。
  - 結果: `http_refused`
- scheme が `https` でも `http` でもなく、ピリオドを含まないもの。`javascript` や `data` のように、ブラウザが自身で実行または読み込む scheme があるためです。RFC 8252 の8.4節は、認可リクエストのリダイレクト URI についてこのような scheme の拒否を推奨しています。規則は同じ条件をここでも使います。
  - 結果: `scheme_refused`

規則は次の URI に警告を出します。

- ホストが `localhost` の `https` の URI。
  - 結果: `localhost_discouraged`
- Web アプリケーションの URI のうち、scheme が `https` でも `http` でもなく、ピリオドを含むもの。
  - 結果: `private_scheme_discouraged`

scheme がピリオドを含んでいても、その scheme がアプリケーションのものである証明にはなりません。規則は scheme の所有者を確認しません。

### 拒否する宣言

次の拒否は、標準仕様を根拠とします。

- リダイレクト URI がない宣言。`check_request` がリダイレクトを許可するのは、登録済みの URI だけです。
  - 結果: `no_redirect_uris`
  - 根拠: RFC 6749 の 3.1.2.2 節は、パブリッククライアントと implicit グラントを使う機密クライアントについて登録を MUST で求める。同じ節は、すべてのクライアントについて登録を SHOULD で求める。OAuth 2.1 の草案の 2.3.1 節は登録を MUST で求める。認可コードグラントを使う OAuth 2.0 の機密クライアントまで拒否することは、このプロジェクトの設計判断。`standards/` では宣言していない

次の拒否は、このプロジェクトの判断です。

- 宣言が `pkce_optional` でパブリッククライアントに PKCE の省略を許可する場合。
  - 結果: `omission_refused`
  - 根拠: このプロジェクトの設計判断。確認した標準仕様には、この登録の拒否をサーバーに求める文はない。この判断は、パブリッククライアントに PKCE を MUST で求める RFC 9700 の 2.1.1 節から導いた。`standards/` の識別子は `public_client_uses_pkce`
- 宣言が `pkce_optional` で OAuth 2.1 のクライアントに PKCE の省略を許可する場合。
  - 結果: `omission_refused`
  - 根拠: このプロジェクトの設計判断。確認した標準仕様には、この登録の拒否をサーバーに求める文はない。この判断は、OAuth 2.1 の草案の 4.1.2.1 節から導いた。同じ節は、`code_challenge` のない認可リクエストの拒否をサーバーに MUST で求める。草案は例外を認めていて、この例外を使わないこともこのプロジェクトの設計判断。`standards/` の識別子は `request_without_challenge_is_rejected`
- パブリッククライアントが `client_secret` か `client_key` を使う宣言。交換の規則はパブリッククライアントに認証を求めないため、このクライアントは認証情報なしでもコードを交換できます。全インスタンスに共通のシークレットを組み込んだアプリは、`public` かつ `no_client_authentication` で登録する必要があります。サーバーは、このシークレットを本人確認に使ってはいけません。RFC 8252 の 8.5 節は、このようなネイティブアプリについて2つのことを MUST でサーバーに求めています。パブリッククライアントとして扱うことと、シークレットを本人確認の証拠として受け付けないことです。`standards/` の識別子は `shared_secret_does_not_identify_app` です。ホストは、規則が宣言を拒否したことを理由に `kind` を `confidential` に変えてはいけません。ネイティブアプリを `confidential` にできるのは、インスタンスごとに認証情報を発行する場合だけです。この条件は RFC 8252 の 8.4 節が示しています。
  - 結果: `client_secret` の場合は `secret_of_public_client`、`client_key` の場合は `key_of_public_client`
  - 根拠: このプロジェクトの設計判断。RFC 6749 の 2.3 節は、認可サーバーがパブリッククライアントに認証方式を設けることを MAY で認めている。そのため、この拒否は RFC 6749 より厳しい。関連する要求は RFC 6749 の 3.2.1 節の MUST。`standards/` の識別子は `clients_with_credentials_authenticate`
- 機密クライアントに認証方式がない宣言。機密クライアントはトークンエンドポイントで認証する必要があるため、このクライアントはコードを交換できません。
  - 結果: `method_missing`
  - 根拠: このプロジェクトの設計判断。関連する要求は RFC 6749 の 4.1.3 節の MUST。`standards/` の識別子は `client_authentication_is_required`

### 警告

- URI のホスト名が `localhost` の場合。規則は、`https` の URI とネイティブアプリの `http` の URI に警告を出します。
  - 結果: `localhost_discouraged`
  - 根拠: RFC 8252 の 8.3 節は、`http` のリダイレクト URI で `localhost` を使うことを NOT RECOMMENDED としている。`https` の `localhost` の URI に警告を出すことは、このプロジェクトの設計判断。`standards/` では宣言していない
- Web アプリケーションの URI の scheme が `https` でも `http` でもなく、ピリオドを含む場合。
  - 結果: `private_scheme_discouraged`
  - 根拠: このプロジェクトの設計判断。この URI を禁止する標準仕様は確認できていない
- 宣言が `pkce_optional` で OAuth 2.0 の機密クライアントに PKCE の省略を許可する場合。このクライアントのリクエストに `code_challenge` も `nonce` もなければ、`check_issue` はコードの発行を拒否します。
  - 結果: `omission_discouraged`
  - 根拠: RFC 9700 の 2.1.1 節の SHOULD。`standards/` の識別子は `confidential_client_uses_pkce`
- 機密クライアントのネイティブアプリが `client_secret` か `client_key` を使う宣言。RFC 6749 の 10.1 節は、特定の端末のインストールごとに認証情報を発行することを認めています。ネイティブアプリを `confidential` にできるのは、インスタンスごとに認証情報を発行する場合だけです。全インスタンスが共通のシークレットを使う場合、ホストはアプリを `public` かつ `no_client_authentication` で登録し直す必要があります。
  - 結果: `native_credentials_discouraged`
  - 根拠: RFC 8252 の 8.4 節の MUST。`standards/` の識別子は `native_app_is_public_client`。この要求には、インスタンスごとにシークレットを発行する場合の例外がある。宣言からは例外に当たるかを判別できないため、警告にとどめることはこのプロジェクトの設計判断

### ネイティブアプリの `https` の URI

規則は、ネイティブアプリの `https` のリダイレクト URI を指摘なしで受け入れます。ただし、fragment かワイルドカードがある URI と、ホスト名が `localhost` の URI は除きます。OpenID Connect Dynamic Client Registration は `application_type` を定義しています。この定義は、ネイティブアプリが登録する URI を独自 scheme の URI か `http` のループバックの URI に限ることを MUST としています。一方、RFC 8252 の 7.2 節はネイティブアプリに claimed `https` の URI を認めています。規則は RFC 8252 に従います。これはこのプロジェクトの設計判断です。

## 認可リクエスト

ホストがユーザーエージェントをリダイレクトする前に、`check_request` がリクエストの `redirect_uri` へのリダイレクトの可否を判定します。生成した TypeScript と Rust と Blood は、この規則を含みます。

### 判定の結果

- `may_redirect`: ホストはその URI を使える
- `client_refused`: 規則は `client_id` を拒否する
- `redirect_refused`: 規則は `redirect_uri` を拒否する

`may_redirect` は、リクエスト全体の受理を意味しません。ホストが残りの検査とそのエラー応答でその URI を使えることを意味します。

`client_refused` か `redirect_refused` の場合、ホストはエラー応答を含めて一切リダイレクトしてはいけません。RFC 6749 の 4.1.2.1 節は、無効なリダイレクト URI への自動リダイレクトを MUST NOT としています。

### `client_id` の判定

次の場合、規則は `redirect_uri` の内容にかかわらず `client_refused` を返します。

- `client_id` がない
- `client_id` が重複している
- `client_id` に該当する登録済みのクライアントがない

登録済みのクライアントの場合、ホストは `known_client_id` をアプリケーションの種類とともに渡します。

### `redirect_uri` の判定

登録済みのクライアントの場合、規則は `redirect_uri` を次のように判定します。

- `redirect_uri` がないか重複している場合と、どの登録済みの URI にも一致しない場合は `redirect_refused` です。規則は OpenID Connect を前提とするため、どちらの OAuth の区分でも `redirect_uri` の欠落を拒否します。
- `redirect_uri` が登録済みの URI と一致する場合は `may_redirect` です。
- ポート番号だけが異なる場合に `may_redirect` になるのは、ループバックアドレスか `localhost` の `http` の URI を使うネイティブアプリだけです。根拠は、ループバック IP アドレスについては RFC 8252 の 7.3 節、`localhost` については RFC 9700 の 4.1.3 節です。ほかの場合はすべて `redirect_refused` です。

### ホストの責任

- ホストは、値が空のパラメーターを欠落として渡します。RFC 6749 の 3.1 節はこの扱いを要求しています。
- ホストは URI を文字列として比較します。リクエストの URI が登録済みの URI と一致すれば、ホストは `same_uri` を渡します。
- 登録済みの URI とポート番号だけが異なり、ほかのすべてが完全に一致する場合、ホストは URI の種類によらず `only_port_differs` を渡します。ホストは、ほかの場合にこの値を渡してはいけません。ポート番号の違いを許可するかどうかは、規則が `check_port` で判定します。ホストは、URI の scheme とホスト名の種類も渡します。
- ホストは、登録時に拒否されたクライアントを `known_client_id` として渡してはいけません。
- ホストは、登録時にすべての URI を `judge_uri` で判定する必要があります。`check_request` は scheme を改めて確認しないため、登録済みの URI と一致する URI には `may_redirect` を返します。
- `pkce_required` で登録したクライアントの認可リクエストに `code_challenge` がない場合、ホストはそのリクエストを拒否する必要があります。コードを発行してはいけません。理由は、発行の規則が登録の方針を受け取らないことです。`check_issue` は、`nonce` があれば OAuth 2.0 の機密クライアントに PKCE なしの発行を許可します。

## Discovery

[`spec/metadata.lyr`](../../spec/metadata.lyr) は、Discovery のサーバーメタデータで公開する機能を決めます。関数 `metadata_of` は、次の2つの入力を受け取ります。

- `basic_support`: サーバーが `client_secret_basic` を受け付けるかどうか。値は `basic_accepted` と `basic_refused`
- `public_client_support`: サーバーが認証方式 `none` を受け付けるかどうか。値は `public_clients_accepted` と `public_clients_refused`

### 公開する値

この関数は、文書を持つ `metadata_published` か `metadata_rejected` を返します。文書は次の値を持ちます。

- 受け付ける認証方式。値は `basic_method_only`・`none_method_only`・`basic_and_none_methods` のどれか
- scope の `openid`
- `response_type` の `code`
- `response_mode` の `query`
- `grant_type` の `authorization_code`
- subject type の `public`
- 署名アルゴリズムの `RS256`
- PKCE の方式の `S256`
- ID トークンの8個のクレームの名前。`iss`・`sub`・`aud`・`exp`・`iat`・`auth_time`・`nonce`・`sid`
- `request`・`request_uri`・`claims` の各パラメーターに対応しないこと

文書は、grant type・response mode・`request_uri` に対応しないことを常に示します。これらの項目の既定値は、規則が対応する範囲より広い機能を意味するためです。

- `grant_types_supported` の既定値は `implicit` を含みます。
- `response_modes_supported` の既定値は `fragment` を含みます。
- `request_uri_parameter_supported` の既定値は `true` です。

### 拒否する設定

サーバーが `client_secret_basic` と `none` のどちらも受け付けない場合、この関数は `metadata_rejected` を返します。OpenID Connect Discovery 1.0 の 4.2 節と RFC 8414 の 3.2 節は、要素が0個の配列の省略を要求しています。`token_endpoint_auth_methods_supported` の省略は、サーバーが `client_secret_basic` に対応するという意味になります。そのためこの関数は、一覧に載せる方式がない場合は文書を返しません。この関数は、ほかの方式を扱いません。鍵でクライアントを認証するサーバーについては、[制限事項](limitations.md)で説明しています。

### issuer

規則の文書は `issuer` を持ちません。ID トークンの規則は `iss` を決定しません。規則が入力の `issuer` をそのまま返しても、その値が ID トークンの `iss` と一致することの証明にはなりません。

### Discovery についてのホストの責任

- ホストは、1つの設定の値を `issuer` と `iss` の両方に使う必要があります。
- ホストは、URL の組み立て・JSON の出力・HTTP の応答を担当します。
- ホストは、構成子の名前を標準が定める値に変換します。
- ホストは、規則が返さない項目を実装に合わせて公開します。例は、エンドポイントの URL と `ui_locales_supported` です。
