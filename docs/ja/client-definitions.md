# クライアントの定義

[English](../client-definitions.md) | 日本語

## 概要

IdP の設定とクライアントの定義を JSON で宣言します。CLI `saniwa` は宣言を読み込み、認可サーバーが登録してはならないクライアントを検出します。そのため、宣言を IdP に適用する前にこのようなクライアントを発見できます。

**CLI は未公開で、動作するサーバーもまだありません。** 宣言を稼働中の IdP に適用する機能はありません。宣言と稼働中の IdP の差分を検出する機能もありません。

## 検査が保証すること

- CLI は、[クライアントの登録の規則](rules.md#クライアントの登録)による拒否と警告を `spec/` から生成した Rust で判定します。CLI が独自に判定することはありません。
- CLI は、`spec/` の規則ではない[2つの拒否](#spec-にない拒否)を追加します。出力は、この2つを根拠の種類で区別します。
- 証明の対象は `spec/` の Lyren の規則です。拒否に関する定理は [`proofs/registration_refusals.lyr`](../../proofs/registration_refusals.lyr) と [`proofs/registration_post_logout.lyr`](../../proofs/registration_post_logout.lyr) にあります。

## 検査が保証しないこと

- 生成コード・CLI の URI の解析・ファイルの読み込みは、証明の対象外です。これらはテストで確認します。
- `spec/` の規則ではない2つの拒否も、証明の対象外です。
- URI の private-use URI scheme をだれが所有しているかは検査しません。
- 参照名に対応する秘密情報の有無は検査しません。秘密情報の強さも検査しません。
- IdP のファイルに書いた有効期間の長さが妥当かどうかは、検査しません。
- `change_reason` などの他の項目に書いた秘密情報は検出しません。
- 結果の `accepted` は、クライアントが標準仕様に準拠することを証明しません。規則の対象は OAuth の一部だけです。

## 宣言

1回の検査が読み込むのは、1つの IdP のファイルとクライアントごとのファイルです。どちらのファイルでも、形式が定義していない項目はエラーです。

### IdP のファイル

```json
{
  "$schema": "https://raw.githubusercontent.com/saniwa-auth/saniwa-lyren/main/declarations/idp.schema.json",
  "issuer": "https://idp.example.com",
  "allowed_oauth_versions": ["2.1"],
  "authorization_code_lifetime_seconds": 60,
  "access_token_lifetime_seconds": 3600,
  "id_token_lifetime_seconds": 300,
  "session_idle_lifetime_seconds": 3600,
  "session_lifetime_seconds": 43200
}
```

必須の項目:

- `issuer`: `https://` で始まり、パス・クエリ・fragment のない絶対 URI。OpenID Connect Discovery 1.0 はパスを認めている。末尾の `/` を含めてパスを拒否するのは、[サーバー](server.md#宣言の適用)の最初の版に向けたこのプロジェクトの判断
- `allowed_oauth_versions`: `"2.0"` と `"2.1"` から選ぶ1つか2つの異なる値
- `authorization_code_lifetime_seconds`: 1 から 9007199254740991 までの整数
- `access_token_lifetime_seconds`: 1 から 9007199254740991 までの整数
- `id_token_lifetime_seconds`: 1 から 9007199254740991 までの整数
- `session_idle_lifetime_seconds`: 1 から 9007199254740991 までの整数。セッションは、使われないままこの時間が過ぎると終了する
- `session_lifetime_seconds`: 1 から 9007199254740991 までの整数。セッションは、使用中でもこの時間が過ぎると終了する

省略できる項目:

- `$schema`: 文字列。CLI は無視する

### クライアントのファイル

1つのファイルは1つのクライアントを宣言します。

```json
{
  "$schema": "https://raw.githubusercontent.com/saniwa-auth/saniwa-lyren/main/declarations/client.schema.json",
  "client_id": "web-app",
  "client_kind": "confidential",
  "application_type": "web",
  "oauth_version": "2.1",
  "token_endpoint_auth_method": "client_secret_basic",
  "client_secret_refs": ["WEB_APP_SECRET"],
  "redirect_uris": ["https://app.example.com/callback"]
}
```

ファイルの例は [`declarations/example/`](../../declarations/example) にあります。

必須の項目:

- `client_id`: `%x20` から `%x7E` までの文字を1文字以上。根拠は RFC 6749 の付録 A.1
- `client_kind`: `confidential` か `public`
- `application_type`: `web` か `native`
- `oauth_version`: 文字列の `"2.0"` か `"2.1"`
- `token_endpoint_auth_method`: 次のいずれかの値
  - `client_secret_basic`
  - `client_secret_post`
  - `client_secret_jwt`
  - `private_key_jwt`
  - `tls_client_auth`
  - `self_signed_tls_client_auth`
  - `none`
- `redirect_uris`: 互いに異なる文字列の配列。形式は空の配列を許すが、規則はリダイレクト URI がないクライアントを拒否する

条件付きの項目:

- `client_secret_refs`: `^[A-Z][A-Z0-9_]{0,63}$` に一致する、1つか2つの異なる名前。`token_endpoint_auth_method` が `client_secret_` で始まる場合は必須。その他の認証方式では指定できない

省略できる項目:

- `post_logout_redirect_uris`: 互いに異なる文字列の配列。各文字列は有効な絶対 URI である必要がある
- `allow_pkce_omission`: 真偽値。既定値は `false`。`true` は[規則](rules.md#クライアントの登録)の `pkce_optional` に対応する
- `change_reason`: 文字列
- `$schema`: 文字列。CLI は無視する

### 項目名の由来

次の項目名は標準仕様の名前です。

- `client_id`・`token_endpoint_auth_method`・`redirect_uris`: RFC 7591
- `application_type`: OpenID Connect Dynamic Client Registration 1.0
- `post_logout_redirect_uris`: OpenID Connect RP-Initiated Logout 1.0

`client_kind`・`oauth_version`・`client_secret_refs`・`allow_pkce_omission`・`change_reason` は、このプロジェクトが定義した名前です。

### 項目を省略できない理由

RFC 7591 と OpenID Connect は、一部の項目に既定値を定義しています。この形式では、上の必須の項目をすべて記述する必要があります。標準仕様の既定値では、省略した `token_endpoint_auth_method` は `client_secret_basic` を意味します。その場合、パブリッククライアントやネイティブアプリの宣言漏れに気付けません。

### JSON Schema

スキーマは JSON Schema draft 2020-12 で記述しています。

- [`declarations/idp.schema.json`](../../declarations/idp.schema.json)
- [`declarations/client.schema.json`](../../declarations/client.schema.json)

スキーマに一致するファイルでも、問題や拒否になる場合があります。次の問題はスキーマで表せないため、CLI だけが報告します。

- 項目名の重複
- URI の構文の誤り
- 同じ `client_id` を持つ2つのクライアントのファイル
- `client_secret_refs` に同じ参照名を持つ2つのクライアント
- `60.0` のように小数で書いた数値

## ダイジェスト

CLI は、問題がない場合に宣言のダイジェストを計算します。同じ内容の宣言は同じダイジェストになるため、ファイルを読まずに宣言を比較できます。拒否されたクライアントがあっても、CLI はダイジェストを計算します。

計算方法は次のとおりです。

1. CLI は各ファイルを [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785) の正規形で書き出し、SHA-256 を小文字の16進数で計算します。
2. CLI は `version`・`idp`・`clients` を持つオブジェクトを作ります。`version` の値は数値の `1`、`idp` の値は IdP のファイルのダイジェストです。`clients` の値は、`client_id` と `digest` を持つオブジェクトを `client_id` の順に並べた配列です。
3. CLI はこのオブジェクトのダイジェストを同じ方法で計算します。この値が全体のダイジェストです。

ファイル名・ファイルの順序・空白・項目の順序は、ダイジェストを変えません。`change_reason` と `$schema` を含むすべての項目は、ダイジェストを変えます。配列の要素の順序もダイジェストを変えます。

テキストの出力は、全体のダイジェストだけを示します。JSON の出力は、すべてのダイジェストを示します。ダイジェストは秘密情報の値を対象にしません。

## 秘密情報

宣言に秘密情報を書いてはいけません。`client_secret_refs` には参照名だけを書きます。参照名は、デプロイ環境が秘密情報を保管する場所を示します。

クライアントのファイルに `client_secret` があると、CLI は問題を報告して終了コード2で終了します。次の順に対応してください。

1. ファイルから `client_secret` を削除します。
2. 漏えいした可能性があるため、秘密情報を交換します。
3. `client_secret_refs` に参照名を宣言します。

リポジトリの履歴に残った秘密情報は、漏えいしたものとして交換してください。

すべてのインストールに同じ秘密情報を含むアプリでは、その秘密情報でクライアントを識別できません。このようなアプリは、`client_kind` を `public`、`token_endpoint_auth_method` を `none` と宣言します。その秘密情報は認証に使用しないでください。

参照名を2つ指定できるのは、将来の無停止での秘密情報の変更に備えるためです。参照名を読み込むサーバーはまだ実装していません。

## 結果

クライアントの結果は `accepted`・`warned`・`refused` のいずれかです。

- `accepted`: 検査はクライアントの宣言に問題を検出しなかった
- `warned`: ホストはクライアントを登録できるが、宣言には非推奨の選択がある
- `refused`: ホストはクライアントを登録してはならない

規則が拒否や警告にする条件は、[クライアントの登録](rules.md#クライアントの登録)に一覧があります。

### `spec/` にない拒否

CLI は2つの拒否を追加します。該当するクライアントも、生成した規則で判定します。

- `unsupported_authentication_method`: `token_endpoint_auth_method` が `client_secret_basic` でも `none` でもない場合。根拠は `unsupported`。このプロジェクトは、その他の認証方式を実装していません。この拒否は、認証方式が標準仕様に違反することを意味しません。
- `oauth_version_not_allowed`: クライアントの `oauth_version` を IdP のファイルが許可していない場合。根拠は `configuration`。IdP のファイルに問題がある場合、CLI はこの検査を省略します。

### 根拠

各指摘は、規則の名前・重大度・項目・根拠を持ちます。根拠は次のいずれかです。

- `standard`: 標準仕様の要求。文書・節・要求の強さを示す
- `project_decision`: このプロジェクトの判断。理由を示す
- `unsupported`: このプロジェクトが宣言の選択を実装していない
- `configuration`: IdP のファイルが宣言の選択を許可していない

出力に含まれる宣言の値は `client_id` だけです。出力は、値の場所を `redirect_uris[0]` のような項目名と添字で示します。

### 問題

問題は、CLI が検査を完了できなかったことを表します。例は次のとおりです。

- ファイルを読み込めない
- ファイルが JSON でないか、有効な宣言でない
- 2つのクライアントのファイルが同じ `client_id` を持つ
- 2つのクライアントが `client_secret_refs` に同じ参照名を持つ。秘密情報を共有すると、一方のクライアントがもう一方として認証できるため
- パスが存在しないか、ディレクトリに `*.json` のファイルがない
- 出力を書き込めない
- 規則の判定と CLI が示す理由が一致しない。これは内部エラー

CLI は、1つのファイルの問題を最初の1件だけでなくすべて報告します。別のファイルに問題があっても、読み込めたクライアントはすべて判定して報告します。

### 終了コード

- `0`: 問題がなく、拒否したクライアントもない
- `1`: 拒否したクライアントがある。`--deny-warnings` を指定した場合は、警告のあるクライアントも該当する
- `2`: 問題があるか、使い方が誤っている

終了コードは `2` が `1` より優先します。使い方が誤っている場合、CLI はメッセージと使い方を stderr に出力します。この場合、JSON は出力しません。`--help` と `-h` は使い方を表示して終了コード0で終了します。

### テキストの出力

この形式が既定です。CLI は、クライアントと集計を stdout に出力します。問題は stderr に出力します。CLI は、ファイル名などの入力に含まれる制御文字と GitHub Actions のワークフローコマンドの記号をエスケープします。そのため、プルリクエストのファイル名でログに行やコマンドを追加することはできません。次の例の `...` の行は、他の2つのクライアントの省略です。

```text
clients/web.json (web-app): refused
  refused: redirect_uris[0]: http is allowed only for a native application that uses the loopback interface [http_refused]
    basis: RFC 9700 section 2.6, MUST NOT, http_redirect_uri_is_not_allowed
...
3 clients: 1 accepted, 1 warned, 1 refused
digest: <64 hexadecimal digits>
```

問題の出力は次の形式です。

```text
error: clients/a.json: client_secret: a declaration must not contain the secret: remove it, replace the secret because it may have leaked, and declare a name in client_secret_refs
```

### JSON の出力

`--format json` を指定すると、CLI は1つのオブジェクトを stdout に出力します。問題もこのオブジェクトに含まれ、stderr には出力しません。次の例は、拒否したクライアントが1つの場合の結果です。

```json
{
  "format_version": 1,
  "result": "refused",
  "problems": [],
  "clients": [
    {
      "file": "clients/web.json",
      "client_id": "web-app",
      "result": "refused",
      "findings": [
        {
          "rule": "http_refused",
          "severity": "refused",
          "field": "redirect_uris[0]",
          "message": "http is allowed only for a native application that uses the loopback interface",
          "basis": {
            "kind": "standard",
            "document": "RFC 9700",
            "section": "2.6",
            "strength": "MUST NOT",
            "requirement": "http_redirect_uri_is_not_allowed",
            "url": "https://www.rfc-editor.org/rfc/rfc9700"
          }
        }
      ]
    }
  ],
  "digests": {
    "version": 1,
    "overall": "<64 hexadecimal digits>",
    "idp": "<64 hexadecimal digits>",
    "clients": [
      {
        "client_id": "web-app",
        "digest": "<64 hexadecimal digits>"
      }
    ]
  }
}
```

オブジェクトの項目は次のとおりです。

- `format_version`: 数値の `1`
- `result`: `accepted`・`warned`・`refused`・`incomplete` のいずれか。問題がある場合は必ず `incomplete` で、問題がない場合は `incomplete` にならない
- `problems`: 問題の一覧。各要素は `file`・`field`・`message` を持つ。`field` は `null` の場合がある
- `clients`: 判定したクライアントの一覧。各要素の項目は次のとおり
  - `file` と `client_id`
  - `result`: `accepted`・`warned`・`refused` のいずれか
  - `findings`: 指摘の一覧。各指摘は `rule`・`severity`・`field`・`message`・`basis` を持つ
- `digests`: 宣言の[ダイジェスト](#ダイジェスト)。問題がある場合は `null`

`basis` のその他の項目は、`kind` で決まります。

- `standard`: `document`・`section`・`strength`・`requirement`・`url`。`requirement` は `null` の場合がある
- `project_decision`: `reason`
- `unsupported` と `configuration`: その他の項目はない

`--deny-warnings` が変えるのは終了コードだけです。出力の値は変わりません。

## 検査の実行

CLI はソースからビルドします。必要なツールは `git` と `rustup` です。`rustup` は `cli/rust-toolchain.toml` が指定する版の Rust を使います。

```sh
git clone https://github.com/saniwa-auth/saniwa-lyren.git
cd saniwa-lyren
(cd cli && rustup toolchain install && cargo install --locked --path .)
saniwa check-clients --idp declarations/example/idp.json declarations/example/clients
```

コマンドの形式は次のとおりです。

```text
saniwa check-clients --idp FILE [--format text|json] [--deny-warnings] PATH...
```

`PATH` はクライアントのファイルかディレクトリです。ディレクトリを指定すると、CLI は直下の `*.json` ファイルを名前順に読み込みます。サブディレクトリは読み込みません。複数のパスやシンボリックリンクが同じファイルを指す場合、CLI はそのファイルを1回だけ検査します。

## CI での検査の実行

次の GitHub Actions のワークフローは、利用者のリポジトリのすべてのプルリクエストで宣言を検査します。この例では、IdP のファイル `idp.json` とディレクトリ `clients/` がリポジトリのルートにあります。`<commit SHA>` は `saniwa-auth/saniwa-lyren` のコミットに置き換えてください。

```yaml
name: check-clients

on:
  pull_request:

permissions:
  contents: read

jobs:
  check-clients:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          path: config
          persist-credentials: false
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          repository: saniwa-auth/saniwa-lyren
          ref: <commit SHA>
          path: saniwa-lyren
          persist-credentials: false
      - name: Install saniwa
        working-directory: saniwa-lyren/cli
        run: |
          rustup toolchain install
          cargo install --locked --path .
      - name: Check the clients
        run: saniwa check-clients --idp config/idp.json config/clients
```

クライアントを判定する規則が意図せず変わらないように、`ref` はコミット SHA で固定します。警告でもジョブを失敗させる場合は、`--deny-warnings` を追加してください。

CLI の公開後は、ソースからのビルドをバイナリのインストールに変更する予定です。
