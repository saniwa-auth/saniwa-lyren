# TypeScript のコード生成

[English](../code-generation-typescript.md) | 日本語

この文書では、生成した TypeScript の内容と検査方法および再生成の手順を説明します。言語に共通する部分は [コード生成](code-generation.md) で説明します。

## 生成ファイル

生成ファイル `generated/typescript/exchange.ts` は、規則の型と次の定義を含みます。

- `decide`: 判定関数
- `checkRedirect`: コードの OAuth の区分に応じて `redirect_uri` を確認する関数。規則での名前は `check_redirect`
- `checkClient`: コードのクライアントの種類に応じてクライアント認証を確認する関数。規則での名前は `check_client`
- `checkVerifier`: `code_verifier` をコードの `code_challenge` と照らして確認する関数。規則での名前は `check_verifier`
- `checkIssue`: `code_challenge` のない認可コードを発行できるかを確認する関数。規則での名前は `check_issue`
- `rule`: 応答と最大1つのイベントを返す関数
- `apply`: イベントを状態に適用する関数
- `initial`: 初期状態
- `judgeAccess`: アクセストークンを受理するかどうかを判定する関数
- `grantAccess` と `applyGrant`: アクセストークンの有効期間を制限する関数と、有効条件を記録する関数
- `initialAccess`: 有効条件とセッションの初期状態
- `judgeClient`・`judgeUri`・`judgePostLogoutUri`: クライアントの登録を判定する関数。規則での名前は `judge_client`・`judge_uri`・`judge_post_logout_uri`
- `checkRequest`: リクエストの `redirect_uri` へのリダイレクトの可否を判定する関数。規則での名前は `check_request`
- `loginRule` と `applyLogin` と `initialLogin`: ログインと同意の規則の判定、その結果の適用、初期状態
- `exchangeForUser` と `judgeBearer`: 利用者がセッションと一致しないコードとトークンを拒否する関数
- `answerUserinfo`: UserInfo の応答を決定する関数
- `metadataOf`: 公開するメタデータを決定する関数
- `issueNoted` と `applyNoted`: nonce を伴うコードの発行の判定と、その結果の適用
- `respond` と `applyResponse`: 交換に対する ID トークンのクレームを決定する関数と、その結果の適用
- `initialIdentity`: nonce がない初期状態
- `identityStateNoncesAt`: nonce の表から1件を読み取る関数
- `attemptRule` と `applyAttempt` と `initialAttempts`: サインインの試行回数の制限の規則の判定・その結果の適用・初期状態
- `attemptStateSourcesAt` と `attemptStatePairsAt`: サインインの試行の表から1件を読み取る関数
- `matchNumber`: 同じ種類の2つの識別子か2つの世代の一致を判定する関数
- `authorizationCode`・`clientId`・`tokenId`・`nonceValue`・`sessionId`・`userId`・`loginId`・`browserId`・`attemptSource`・`attemptPair`: 識別子の作成関数
- `time`・`duration`・`count`・`round`: 時刻・期間・回数・世代の作成関数
- `stateCodesAt`: 認可コードの表から1件を読み取る関数
- `stateTokensAt`: トークンの表から1件を読み取る関数
- `accessStateTermsAt`: トークンの有効条件の表から1件を読み取る関数
- `accessStateSessionsAt`: セッションの表から1件を読み取る関数
- `loginStateSessionsAt` と `loginStateLoginsAt` と `loginStateBindingsAt`: ログインの状態の表から1件を読み取る関数
- `sessionRecordConsentsAt`: セッションの同意を1件読み取る関数

このファイルは、これらの関数が使う関数とプリミティブの実装も公開します。

## ブランド型と整数の時刻

生成した TypeScript は、識別子・時刻・期間・回数・世代にブランド型を使用します。

- `AuthorizationCode`・`ClientId`・`TokenId`・`NonceValue`・`SessionId`・`UserId`・`LoginId`・`LogoutId`・`BrowserId`・`AttemptSource`・`AttemptPair`: それぞれ別の文字列のブランド型
- `Time`・`Duration`・`Count`・`Round`: それぞれ別の整数のブランド型

作成関数は値を検証して、`Parsed` 型の結果を返します。受け付けた値の結果は `{ kind: "ok", value }` で、拒否した値の結果は `{ kind: "rejected" }` です。作成関数は次の値を拒否します。

- 空文字列の識別子
- 0以上の安全な整数でない時刻・期間・回数・世代

期間の終わり・回数・世代が安全な整数の範囲を超える場合、`attemptRule` は `RangeError` を送出します。

`matchNumber` は、識別子の種類ごとと `Round` にオーバーロードを1つずつ持ちます。そのため、異なる2種類・時刻・期間・回数を渡す呼び出しは型エラーになります。`pnpm typecheck` は、識別子の取り違えと、時刻と期間の取り違えが型エラーになることも検査します。この検査は `codegen/identifiers.types.ts` にあります。

## 出力の検査

次の2つのスクリプトが生成した TypeScript を実行し、Lyren の型検査器が結果を `spec/` と比較します。

- `scripts/check-codegen.sh`: `checkRedirect`・`checkClient`・`checkVerifier`・`checkIssue`・`decide` を全入力で比較
- `scripts/check-codegen-rules.sh`: 代表的な入力で結果を比較

この2つのスクリプトは、型とシグネチャを[宣言の JSON](code-generation.md#宣言の-json) から読みます。`scripts/check-codegen.sh` は `redemption.json` と `issue.json` を読み、`scripts/check-codegen-rules.sh` は `exchange.json` を読みます。

比較に使う入力と失敗する条件は、コード生成の[出力の検査](code-generation.md#出力の検査)で説明しています。

`scripts/check-codegen-rules.sh` は引数を1つ受け取ります。この引数は省略できます。引数 `correct` は生成した TypeScript を検査し、引数 `mutations` は誤りを加えた TypeScript を検査します。省略した場合は両方を実行します。第2引数の `I/N` は、I 番目から N 個おきのモジュールかパッチを検査します。

検査が保証しない範囲は [制限事項](limitations.md) で説明します。

## 分岐の網羅

`pnpm test` のテストは、代表的な入力が規則から生成した関数の全分岐を実行することを確認します。このテストは、想定外の値に対して例外を送出する分岐を対象から除外します。

## 誤りを加えた TypeScript の拒否

`mutations/typescript/` の各パッチは、生成した TypeScript に誤りを加えます。検査は、変更後の TypeScript を Lyren の型検査器が拒否することを確認します。

- 名前が `rule-` か `apply-` で始まるパッチ: `scripts/check-codegen-rules.sh` が代表的な入力の比較で確認
- `accept-omitted-redirect.patch`: `scripts/check-codegen.sh` が `checkRedirect` の全入力の比較で確認
- `accept-confidential-client-without-credentials.patch`: `scripts/check-codegen.sh` が `checkClient` の全入力の比較で確認
- `accept-public-client-without-pkce.patch` と `accept-missing-verifier.patch`: `scripts/check-codegen.sh` が `checkVerifier` の全入力の比較で確認
- `accept-issue-without-challenge.patch`: `scripts/check-codegen.sh` が `checkIssue` の全入力の比較で確認
- そのほかのパッチ: `scripts/check-codegen.sh` が `decide` の全入力の比較で確認

## 再生成

[証明の検査](../../README.ja.md#証明の検査) の手順で Lyren をインストールしてください。再生成には Node.js が不要です。以下のコマンドは、リポジトリのルートディレクトリで実行してください。

このコマンドは、生成した Rust と生成した Blood と[宣言の JSON](code-generation.md#宣言の-json) を含むすべての生成ファイルを再生成します。リポジトリのファイルが変わるのは、すべての手順が成功した場合だけです。詳しくは [コードの生成と検査](development.md#コードの生成と検査) で説明します。

Linux x86_64 で再生成します。

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/codegen.sh generate
```

macOS で Docker を使って再生成します。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh scripts/codegen.sh generate
```
