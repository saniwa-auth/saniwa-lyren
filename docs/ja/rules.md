# 規則

[English](../rules.md) | 日本語

この文書では、`spec/` の規則の構造と交換のリクエストを処理する流れを説明します。用語は[性質](properties.md)で定義しています。

## 構造

関数 `rule` は状態とコマンドを受け取り、応答と最大1つのイベントを返します。イベントは、別の関数 `apply` で状態に適用します。最初の状態は `initial` です。

- [`spec/model.lyr`](../../spec/model.lyr): 状態・コマンド・イベント・応答の型、および `initial`
- [`spec/rules.lyr`](../../spec/rules.lyr): `rule`
- [`spec/redemption.lyr`](../../spec/redemption.lyr): 判定関数 `decide`
- [`spec/apply.lyr`](../../spec/apply.lyr): `apply`

`apply` はイベントに応じて状態を次のように変更します。

- `code_issued`: 未使用のコードの追加
- `code_exchanged`: コードを使用済みに変更し、有効なトークンを追加
- `replay_detected`: コードから発行したトークンの失効
- `time_passed`: 時刻の値を1増加

## ホスト

ホストは、規則を呼び出すプログラムです。コードとトークンの番号はホストが選択します。次の結果もホストが渡します。

- クライアント認証の結果
- `redirect_uri` の比較結果
- `code_verifier` の検証結果

## 応答

- `accepted`: 規則がコマンドを受け付けたことを示す値
- `invalid_client`: クライアント認証の失敗を示すエラー
- `invalid_grant`: コードの交換の拒否を示すエラー
- `host_reused_number`: ホストの選択したコードかトークンの番号が使用済みであることを示す値。クライアントに対するエラーではない

## 交換のリクエストの処理

```mermaid
flowchart TD
    request["exchange_code"] --> issued{"コードは発行済みか"}
    issued -- いいえ --> unknown{"クライアントは認証済みか"}
    unknown -- いいえ --> unknownClient["invalid_client<br/>イベントなし"]
    unknown -- はい --> unknownGrant["invalid_grant<br/>イベントなし"]
    issued -- "はい: 未使用か使用済み" --> authentication

    subgraph decision["decide"]
        authentication{"クライアントは認証済みか"}
        client{"発行先のクライアントか"}
        redirect{"redirect_uri は一致するか"}
        verifier{"code_verifier は一致するか"}
        status{"コードは使用済みか"}
        time{"コードは期限切れか"}
        authentication -- はい --> client
        client -- はい --> redirect
        redirect -- はい --> verifier
        verifier -- はい --> status
        status -- いいえ --> time
    end

    authentication -- いいえ --> rejectClient["reject_client<br/>invalid_client<br/>イベントなし"]
    client -- いいえ --> rejectGrant["reject_grant<br/>invalid_grant<br/>イベントなし"]
    redirect -- いいえ --> rejectGrant
    verifier -- いいえ --> rejectGrant
    time -- はい --> rejectGrant
    status -- はい --> replay["report_replay<br/>invalid_grant<br/>replay_detected"]
    time -- いいえ --> redeem["redeem"]
    redeem --> free{"トークンの番号は未使用か"}
    free -- はい --> accepted["accepted<br/>code_exchanged"]
    free -- いいえ --> reused["host_reused_number<br/>イベントなし"]
```

## 判定関数 `decide`

`decide` は、それぞれ2つの値のいずれかを取る6つの引数を受け取ります。次の一覧は引数の順に並べ、各引数を型の名前で示しています。

1. `client_authentication`: クライアント認証が成功したかどうか。値は `authenticated` か `unauthenticated` です。ホストが渡します。
2. `client_match`: リクエストを送ったクライアントが発行先のクライアントかどうか。値は `same_client` か `different_client` です。規則が2つのクライアントを比較して求めます。
3. `code_status`: コードが使用済みかどうか。値は `code_unused` か `code_redeemed` です。規則が状態から求めます。
4. `redirect_match`: `redirect_uri` の比較結果。値は `same_redirect_uri` か `different_redirect_uri` です。ホストが渡します。
5. `verifier_match`: `code_verifier` の検証結果。値は `verifier_matches` か `verifier_differs` です。ホストが渡します。
6. `timeliness`: コードが有効期限内かどうか。値は `in_time` か `expired` です。現在の時刻がコードの有効期限より前であれば、規則は `in_time` とします。

戻り値は次の4つのいずれかです。

- `redeem`: コードの交換
- `report_replay`: 再提示の記録
- `reject_client`: クライアントの拒否
- `reject_grant`: コードの拒否
