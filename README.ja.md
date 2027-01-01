# saniwa-lyren

[English](README.md) | 日本語

このプロジェクトの目的は、標準仕様への準拠と実装の自由度を両立した OpenID Provider を構築できるようにすることです。

saniwa-lyren は、OAuth 2.0 / OpenID Connect の認可サーバーの規則を [Lyren](https://github.com/lyren-lang/lyren) で直接記述する実験的なプロジェクトです。規則の証明も Lyren で記述し、Lyren で書いた規則を正本とします。

このプロジェクトは、これらの規則から各種のプログラミング言語の実装を生成することを目指しています。このプロジェクトは Rust、Blood、TypeScript の順に対応を予定しています。このプロジェクトは Go と Java への対応を後の課題にしています。現時点でリポジトリは Rust と TypeScript を生成します。Blood の生成にはまだ対応していません。

生成ファイル `generated/typescript/exchange.ts` は、規則の型と次の定義を含みます。

- `decide`: 判定関数
- `check_redirect`: コードの OAuth の区分に応じて `redirect_uri` を確認する関数
- `rule`: 応答と最大1つのイベントを返す関数
- `apply`: イベントを状態に適用する関数
- `initial`: 初期状態

生成ファイル `generated/rust/src/exchange.rs` はこれらの型と定義の Rust 版を含み、詳細は [Rust のコード生成](docs/ja/code-generation-rust.md)で説明しています。

現在の規則の対象は、認可コードをトークンと交換する処理だけです。saniwa-lyren を認可サーバーとして利用することはできません。

## 性質

規則のモデルは空の状態から始まり、操作を1つずつ実行します。操作は、認可コードの発行、交換のリクエスト、時刻の進行のいずれかです。以下では、認可コードを「コード」と呼びます。

次の定理は `proofs/` にあります。「発行先のクライアント」は、コードの発行を受けたクライアントを指します。「再提示」は、使用済みのコードをもう一度提示することです。

- `at_most_once`: 各コードの交換は最大1回です。
- `replayed_tokens_are_revoked`: 規則がコードの再提示を記録すると、そのコードから発行したトークンはすべて失効しています。
- `never_overwritten`: 発行済みのトークンは、後の操作で削除されません。トークンに対応するコードとクライアントも変更されません。
- `expired_unused_changes_nothing`: 期限切れで未使用のコードを指定したリクエストでは、何も変更されません。
- `stranger_changes_nothing`: 発行先以外のクライアントからのリクエストでは、何も変更されません。使用済みのコードを指定した場合も同じです。
- `owner_replay_is_detected`: 認証済みの発行先のクライアントが使用済みのコードを提示すると、規則は再提示を記録します。条件は、`redirect_uri` の確認に合格し `code_verifier` が一致することです。OAuth 2.1 の区分で発行したコードでは `redirect_uri` の省略も確認に合格します。
- `owner_wrong_redirect_changes_nothing` と `owner_wrong_verifier_changes_nothing`: 発行先のクライアントからのリクエストでも `redirect_uri` か `code_verifier` が一致しなければ、規則は何も変更しません。使用済みのコードを指定したリクエストでも結果は同じです。
- `owner_omitted_redirect_is_invalid_request` と `owner_omitted_redirect_changes_nothing`: これらの定理の対象は、発行先のクライアントが OAuth 2.0 の区分で発行したコードを `redirect_uri` なしで提示するリクエストです。クライアントが認証済みであれば、規則は `invalid_request` を返します。このリクエストは認証の結果にかかわらず何も変更しません。
- `accepted_only_on_exchange`: 規則が交換のリクエストを受け付けるのは、未使用のコードを交換する場合だけです。
- `unauthenticated_gets_invalid_client`: 認証されていない交換のリクエストには `invalid_client` を返し、何も変更しません。

## しくみ

`spec/` の規則は状態と操作を受け取り、応答と、最大1つのイベントを返します。イベントは、別の関数で状態に適用します。

応答は次の値のいずれかです。

- `accepted`
- `invalid_client`
- `invalid_grant`
- `invalid_request`
- `host_reused_number`

コードとトークンの番号は、規則を呼び出すプログラムが選択します。以下では、このプログラムを「ホスト」と呼びます。`host_reused_number` は、ホストの選択した番号が既に使用されていることを示します。クライアントに対するエラーではありません。

交換のリクエストに対して、規則は判定関数 `decide` を呼び出します。`decide` は6つの事実を引数として受け取ります。そのうち5つの引数は2つの値のいずれかを取ります。残りの引数は `redirect_uri` の確認の結果です。この引数は「問題なし」「不一致」「不足」の3つの値のいずれかを取ります。関数 `check_redirect` は、コードに記録した区分とリクエストの `redirect_uri` からこの値を求めます。

`decide` は次の結果のいずれかを返します。

- `redeem`
- `report_replay`
- `reject_client`
- `reject_grant`
- `reject_request`

Lyren には、証明用の方言 `dependent` と実行用の方言 `full` があります。2つの方言はモジュールを共有できません。そのため、`runtime/redemption.lyr` には `decide` を実行用の方言で手書きしています。手書きの `decide` が `spec/` の `decide` と同じ結果を返すことは、全96通りの入力で検査します。この検査を「規則との照合」と呼びます。手順は次のとおりです。

1. `runtime/main.lyr` が、すべての入力について実行用の判定を評価します。
2. 同じプログラムが、結果を `dependent` 方言の表として出力します。
3. `dependent` の型検査器が、表と `spec/` の一致を示す `conformance/` の証明を検証します。

`scripts/check.sh` は、意図的に誤りを加えた規則が検査で不合格になることも確認します。

- `mutations/runtime/` の各パッチは、実行用の判定に誤りを加えます。変更後の判定が、規則との照合で不合格になることを確認します。
- `mutations/spec/` の各パッチは、正本の規則に誤りを加えます。パッチごとに定めた補題の証明が失敗し、誤りを示す反例が型検査に合格することを確認します。

### OAuth 2.0 と OAuth 2.1 の違い

規則は認可コードを発行するときに、OAuth の区分 `oauth_2_0` か `oauth_2_1` を記録します。規則は交換のリクエストを処理するときに、記録した区分を使います。そのため、発行後にクライアントの登録が変わっても発行済みのコードの扱いは変わりません。

現時点で区分によって扱いが変わるのは `redirect_uri` だけです。規則はどちらの区分でも PKCE を必須とします。

認証済みの発行先のクライアントからのリクエストでは、規則は `redirect_uri` を次のように確認します。

- 区分が `oauth_2_0` のコードのリクエストに `redirect_uri` がない場合、規則は `invalid_request` を返して何も変更しません。
- 区分が `oauth_2_1` のコードのリクエストに `redirect_uri` がない場合、規則は省略を許可します。
- リクエストに `redirect_uri` がある場合、規則はどちらの区分でも値を比較します。値が一致しなければ、規則は `invalid_grant` を返します。

OAuth 2.1 は Internet-Draft であり、正式な標準ではありません。このプロジェクトは `draft-ietf-oauth-v2-1-18` を参照しています。モデルは、すべての認可リクエストが `redirect_uri` を含む OpenID Connect を前提とします。

### コード生成

Lyren の型検査器は `spec/` のモジュールを検査し、検査済みの項を `lyr check --dependent --export` でエクスポートします。項は、規則の定義を構成する式です。生成器の `codegen/main.ts` は、この項から規則を取り出して TypeScript と Rust を出力します。生成器が Lyren のソースコードから読み取るのは、公開する宣言の名前と import だけです。

生成器の検査は2段階です。

1. 読み取りの検査: 生成器は、読み取った規則を Lyren のコードに逆変換します。Lyren の型検査器は、逆変換後の規則が全入力で正本の規則と等しいことの証明を検証します。
2. 出力の検査: 検査のスクリプトは生成した TypeScript を代表的な入力で実行し、Lyren の型検査器が各結果を `spec/` と比較します。`decide` と `check_redirect` については、全入力の結果を比較します。

`scripts/check-codegen.sh` は読み取りの検査と、`decide` と `check_redirect` の比較を実行します。`scripts/check-codegen-rules.sh` は代表的な入力での比較を実行します。

`spec/` の関数や定数のうち1つでも比較の対象に含まれていない場合、出力の検査は失敗します。`pnpm test` のテストは、代表的な入力が規則から生成した関数の全分岐を実行することを確認します。このテストは、想定外の値に対して例外を送出する分岐を対象から除外します。

2つのスクリプトは次の点も確認します。

- `generated/` にコミットした TypeScript が生成器の出力と完全に一致すること。
- `mutations/readback/` の各パッチで誤りを加えた逆変換後の規則を、Lyren の型検査器が拒否すること。
- `mutations/typescript/` の各パッチで誤りを加えた TypeScript を、Lyren の型検査器が拒否すること。
- `codegen/unsupported/` の各サンプルが Lyren の型検査に合格し、生成器がそのサンプルを拒否すること。

Lyren の規則は、識別子と時刻を自然数で表現します。一方、生成した TypeScript はブランド型を使用します。

- `AuthorizationCode`、`ClientId`、`TokenId` は、それぞれ別の文字列のブランド型です。
- `Time` は整数のブランド型です。

`codegen/representation.ts` は、数値型の各レコードフィールドと各関数引数が保持する識別子または時刻の種類を宣言します。公開する関数、定数、レコードを `spec/` に追加する開発者は、このファイルにも宣言を追加する必要があります。次の場合、生成器はエラーを報告します。

- 宣言が不足している場合と、`spec/` にないものをこのファイルが宣言している場合。
- 規則が異なる種類の識別子を比較する場合。
- 規則が識別子の大小を比較するか、識別子を計算に使う場合。

生成器が対応する型は、コンストラクターの引数が0個または1個の直和型とレコードです。生成器は関数、場合分け、定数にも対応しています。生成器は再帰型、型パラメーター、乗算、`opaque` の定義には対応していません。対応していない項がある場合、生成器はエラーを報告して何も出力しません。

## 制限事項

- ホストは次の事実を渡します。このプロジェクトは、ホストがこれらの事実を求める方法を検証しません。ホストによる文字列の比較も検証の対象外です。
  - クライアント認証の結果
  - `redirect_uri` がリクエストに含まれていたかどうか
  - `redirect_uri` の比較結果
  - `code_verifier` の検証結果
- 手書きの実行用コードに含まれるのは判定だけです。そのため、規則との照合は状態、イベント、応答を対象にしていません。照合の対象は `decide` だけであり `check_redirect` も対象外です。
- 検査は、生成した `rule` と `apply` を代表的な入力でのみ `spec/` と比較します。検査は全入力での一致を保証しません。
- 識別子の一致判定、時刻の比較、テーブルの更新を行う TypeScript コードの正しさを示す根拠は、小さい数値の組み合わせでの比較だけです。
- 検査は、`codegen/representation.ts` が各フィールドと各引数に正しい種類の識別子を割り当てていることを確認できません。`codegen/representation.ts` の宣言は、人がレビューする必要があります。
- 生成した `rule` は `decide` を呼び出しません。`rule` は同じ場合分けを含むため、検査は `decide` と `rule` を別々に `spec/` と比較します。
- モデルは並行実行を対象としていません。
- モデルはパブリッククライアントと機密クライアントを区別しません。
- 規則は、OAuth 2.0 と OAuth 2.1 の間の PKCE の違いをまだ実装していません。
- モデルは、`redirect_uri` を含まない認可リクエストを扱いません。
- トークンの番号はホストが選択します。その番号が既に使用されている場合、規則は交換を行いません。
- Lyren の型検査器の処理能力には限りがあります。規則の規模によっては、証明の構造を変更する必要があります。
- `scripts/check.sh` は、表を出力する `runtime/main.lyr` が正しいことを前提とします。このプログラムの入力値は、手作業で列挙しています。
- `scripts/check-codegen.sh` はエクスポートの読み込み、出力の書き出し、結果の比較を行う `codegen/` のプログラムが正しいことを前提とします。このスクリプトは Node.js が正しいことも前提とします。
- `scripts/check-codegen.sh` が検査するのは、宣言された型に合う入力だけです。生成した TypeScript がそれ以外の値をどう処理するかは、証明の対象外です。
- Lyren のエクスポートは、レコードのフィールドを位置で識別します。生成器は、フィールド名を `codegen/representation.ts` から取得します。各フィールドの位置を特定するために、生成器はフィールドを読み取る関数を Lyren の型検査器にエクスポートさせます。
- Lyren のエクスポートには、引数名とコメントが含まれません。そのため、生成器は引数名を独自に作成します。
- Lyren のエクスポートは関数呼び出しを展開します。生成器が復元する呼び出しは一部だけです。そのため、生成したコードには呼び出される関数の場合分けが繰り返し現れることがあります。

## ディレクトリ構成

- `spec/`: 正本の状態モデルと規則
- `proofs/`: 規則に関する定理と具体例
- `runtime/`: 手書きの判定と、その表を出力するプログラム
- `codegen/`: TypeScript と Rust の生成器、生成器の比較プログラム、テスト、未対応のサンプル、誤用のサンプル
- `generated/`: 生成した TypeScript と Rust
- `conformance/`: 表と `spec/` の一致を示す証明
- `mutations/`: 規則、実行用の判定、生成器が逆変換した規則、生成した TypeScript、生成した Rust のいずれかに誤りを加えるパッチと、誤りを加えた規則に対する反例
- `scripts/`: 検査スクリプトと生成スクリプト
- `toolchain/`: 使用する Lyren のバージョンの指定と、インストール用および Docker 用のスクリプト

## 検証の実行

検証には Lyren の `nightly-2026-12-31.244` を使用します。このバージョンと、Linux x86_64 版アーカイブの SHA-256 ハッシュは、`toolchain/lyren.lock` で固定しています。`toolchain/install.sh` はアーカイブをダウンロードし、ハッシュを検証してから展開します。

GitHub Actions は、すべてのプルリクエストと `main` へのすべてのプッシュで `scripts/check.sh` を実行します。あわせて `scripts/check-codegen.sh`、`scripts/check-codegen-rules.sh`、型チェック、生成器のテストも実行します。

以下のコマンドは、リポジトリのルートディレクトリで実行してください。

### Linux (x86_64)

`curl`、`git`、`sha256sum`、`tar` が必要です。

```sh
sh toolchain/install.sh "$HOME/lyren"
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check.sh
```

### macOS (Docker)

Docker、`curl`、`tar` と、`sha256sum` または `shasum` のいずれかが必要です。

```sh
sh toolchain/install.sh "$HOME/lyren"
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh
```

引数を指定しない場合、`toolchain/docker.sh` は `linux/amd64` のコンテナで `scripts/check.sh` を実行します。このコンテナはネットワークに接続できず、リポジトリを読み取り専用でマウントします。コンテナの名前は、環境変数 `LYREN_CONTAINER` で変更できます。

### コード生成の検証

Node.js 24 以降と pnpm が必要です。Lyren は、前述のとおり `toolchain/install.sh` でインストールしてください。

型チェックと生成器のテストを実行します。

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
```

Linux x86_64 で、生成した TypeScript を検査します。

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-codegen.sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-codegen-rules.sh
```

macOS で Docker を使い、生成した TypeScript を検査します。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen.sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen-rules.sh correct
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen-rules.sh mutations
```

TypeScript を再生成する場合は、出力を一時ファイルに書き込んだ後、そのファイルを生成先に移動してください。出力先に直接リダイレクトすると、生成器が実行される前にファイルが空になります。

Linux x86_64 で再生成します。

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/generate.sh > generated/typescript/exchange.ts.tmp &&
  mv generated/typescript/exchange.ts.tmp generated/typescript/exchange.ts
```

macOS で Docker を使って再生成します。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/generate.sh > generated/typescript/exchange.ts.tmp &&
  mv generated/typescript/exchange.ts.tmp generated/typescript/exchange.ts
```

## ライセンス

saniwa-lyren は [MIT License](LICENSE) で公開しています。
