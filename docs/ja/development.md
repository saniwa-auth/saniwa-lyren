# 開発

[English](../development.md) | 日本語

この文書では、ディレクトリ構成と検査の実行方法を説明します。`spec/` に関数を追加するときに変更するファイルも説明します。

## ディレクトリ構成

- `spec/`: 正本の状態モデルと規則
- `proofs/`: 規則に関する定理と具体例
- `standards/`: 標準仕様の要求の扱い・設計判断・選択肢ごとの影響を示す宣言と、命題と証明。詳しくは [標準仕様の宣言](standards.md) で説明します
- `codegen/`: 生成器と出力を検査するプログラム。テスト・未対応のサンプル・誤用のサンプルを含む。生成器は Lyren で書いてあり、`codegen/lyren/` にある
- `generated/`: 生成した TypeScript と、生成した Rust を含むクレートと、生成した Blood を含むパッケージ
- `generated/program/`: 生成器が書き出して出力の検査が読む、宣言の JSON。詳しくは [コード生成](code-generation.md#宣言の-json) で説明します
- `generated/standards/`: `standards/` から生成した対応表
- `packages/`: Rust と npm のパッケージの手書きの部分と、Blood のパッケージの README と利用例。詳しくは [ライブラリ](libraries.md) で説明します
- `conformance/`: 生成した TypeScript の `decide` の表と `spec/` の一致を示す証明
- `plugins/`: 保存方式のモデル・要件・定理・例と、モデルに誤りを加えるパッチ。`plugins/rust/` には Rust の契約、PostgreSQL のプラグイン、それらの変異パッチがある。`plugins/typescript/` には TypeScript の契約、その適合テスト、デモの保存のプラグインの変異パッチがある。デモはこのプラグインを workerd で検証する
- `mutations/`: 誤りを加えるパッチと、誤りを加えた規則に対する反例。詳しくは [変異テスト](../../mutations/README.ja.md) で説明します。パッチの対象は次のとおり
  - 規則
  - 生成器が逆変換した規則
  - 生成した TypeScript
  - 生成した Rust
  - 生成した Blood
  - `standards/` の宣言と、そこから生成した対応表
- `declarations/`: IdP とクライアントの宣言の JSON Schema・例・テストデータ。詳しくは [クライアントの定義](client-definitions.md) で説明します
- `cli/`: クライアントの定義を検査する CLI `saniwa`
- `cli/declarations/`: CLI とサーバーのために宣言を読み込んで判定するライブラリ crate
- `server/`: 認可サーバーのライブラリ crate。起動できる実行ファイルはまだない。詳しくは [サーバーの設計](server.md) で説明します
- `scripts/`: 検査・生成・パッケージ作成のスクリプト
- `toolchain/`: 使用する Lyren のバージョンの指定と、インストール用および Docker 用のスクリプト。使用する Blood のバージョンの指定と、インストール用のスクリプト
- `docs/`: 詳しい説明の文書
- `demo/`: Lyren を Wasm にコンパイルして Cloudflare Workers で動かす OpenID Provider のデモ。詳しくは [デモ](demo.md) で説明します

## 使用する Lyren

検証には Lyren の `nightly-2027-01-02.1` を使用します。`toolchain/lyren.lock` は、このバージョンと Linux x86_64 版アーカイブの SHA-256 ハッシュを固定しています。`toolchain/install.sh` はアーカイブをダウンロードし、ハッシュを検証してから展開します。

## 規則の検査

この文書のコマンドは、リポジトリのルートディレクトリで実行してください。必要なツールは README の [証明の検査](../../README.ja.md#証明の検査) に記載しています。Lyren のインストールと `scripts/check.sh` の実行のコマンドも同じ節にあります。`scripts/check.sh` の検査内容は [検証](verification.md) で説明します。

## コンテナの制約と環境変数

引数を指定しない場合、`toolchain/docker.sh` は `scripts/check.sh` を実行します。引数を指定した場合は、その引数をコマンドとして実行します。

コンテナには次の制約があります。

- プラットフォームは `linux/amd64`
- ネットワーク接続なし
- リポジトリと Lyren は読み取り専用でマウント
- CPU は1つ
- メモリは 2 GB
- 実行時間は170秒まで
- Linux capability はすべて削除
- 権限の追加は禁止

このスクリプトは次の環境変数を参照します。

- `LYREN_DIST`: 展開した Lyren のディレクトリ。必須
- `LYREN_IMAGE`: コンテナイメージ。既定値は `buildpack-deps:bookworm-scm`
- `LYREN_CONTAINER`: コンテナの名前。既定値は `saniwa-lyren-check`

## コードの生成と検査

`scripts/codegen.sh` はコードの生成と検査を実行します。検査の内容は [コード生成](code-generation.md)・[TypeScript のコード生成](code-generation-typescript.md)・[Rust のコード生成](code-generation-rust.md)・[Blood のコード生成](code-generation-blood.md) で説明します。

```sh
sh scripts/codegen.sh
```

このスクリプトは省略できる引数を1つ受け取ります。引数を省略した場合は、`generate` と `check` を順に実行します。

- `generate`: 出力を一時ディレクトリに作成。すべての手順が成功した場合だけ、出力を `generated/` と `codegen/testdata/` にコピー
- `check`: `node --test` のテストと `scripts/check-codegen.sh` と `scripts/check-codegen-rules.sh` と `scripts/check-lyren-generator.sh` を実行。Cargo がある場合は `scripts/observe-rust.sh` と `scripts/check-rust.sh` も実行。ない場合は Rust を CI で検査することを表示。`check` は Blood の [照合の実行](code-generation-blood.md#照合の実行) を含まない

`spec/` か生成器を変更した後は、`generate` でファイルを更新します。ファイルを再生成せずに検査する場合は、`check` を使います。

### Linux と Docker での Lyren

[証明の検査](../../README.ja.md#証明の検査) の手順で Lyren をインストールしてください。

`PATH` に `lyr` がある場合、スクリプトはその `lyr` を直接実行します。Linux x86_64 では次のように実行します。

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/codegen.sh
```

ない場合、スクリプトは `toolchain/docker.sh` を使って Docker で Lyren を実行します。Lyren のディレクトリは `LYREN_DIST` から読み取ります。macOS では次のように実行します。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh scripts/codegen.sh
```

Docker を使う場合、スクリプトは次のように動作します。

- 処理を複数回の実行に分割。`toolchain/docker.sh` が170秒を超える実行を停止するため
- `scripts/check-codegen-rules.sh` と `scripts/check-rust.sh` の `correct` と `mutations` をそれぞれ8分割し、分割ごとに別のコンテナで実行。失敗した分割があれば、その時点で停止
- 同時に実行するコンテナは1つだけ
- `node:24-bookworm` イメージを使用。別のイメージは `LYREN_IMAGE` で指定

`lyr` も `LYREN_DIST` もない場合、スクリプトは両方の設定方法を表示して終了コード2で終了します。

`generate` には Node.js が不要です。`PATH` に `lyr` がある場合の `check` には、Node.js 24 以降と `git` が必要です。Cargo がある場合の `check` には、Docker を使うときもホストに Node.js 24 以降が必要です。`scripts/observe-rust.sh` をホストで実行するためです。

### 生成されるファイル

`generate` は次のファイルを出力します。

- `generated/typescript/exchange.ts`
- `generated/rust/src/exchange.rs`
- `generated/blood/exchange.blood`
- `generated/program/exchange.json` と `redemption.json` と `issue.json`
- `codegen/testdata/exchange.exp`: `representation_fields.lyr` のエクスポート
- `codegen/testdata/standard.exp`: `representation_base.lyr` のエクスポート
- `codegen/testdata/redemption.exp`: `spec/redemption.lyr` のエクスポート

`codegen/testdata/mixed.exp` は、同じディレクトリの `mixed.lyr` のエクスポートです。このファイルを使うのは生成器の検査だけで、`spec/` の変更の影響を受けません。

### 型チェックとテスト

`sh scripts/codegen.sh check` は型チェックを実行しません。型チェックとテストの実行には、Node.js 24 以降と pnpm が必要です。Lyren と Docker は不要です。

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
```

### 生成した TypeScript の検査

[証明の検査](../../README.ja.md#証明の検査) の手順で Lyren をインストールしてください。Linux x86_64 では、Node.js 24 以降と `git` も必要です。macOS では、コマンドが `node:24-bookworm` イメージを使用します。

Linux x86_64 で検査します。

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-codegen.sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-codegen-rules.sh
```

macOS で Docker を使って検査します。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen.sh
```

`toolchain/docker.sh` は170秒を超えるとコマンドを停止します。`scripts/check-codegen-rules.sh` はどちらの検査も170秒を超えるため、Linux x86_64 で実行するか、CI で実行するか、検査を分割して実行してください。第2引数の `I/N` は、I 番目から N 個おきのモジュールかパッチを検査します。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen-rules.sh correct 1/8
```

上のコマンドは、`correct` の8分割のうち1つ目だけを検査します。macOS の Docker では、`sh scripts/codegen.sh check` が `correct` と `mutations` のすべての分割を1つずつ実行します。

### 生成した Rust の検査

`scripts/check-codegen.sh` は次の点も確認します。

- `generated/rust/src/exchange.rs` が生成器の出力と完全に一致すること
- `generate` が出力する `codegen/testdata/` の3つのエクスポートが、新しいエクスポートと完全に一致すること
- `generated/program/` の3つの JSON ファイルが生成器の出力と完全に一致すること

生成した Rust を検査するコマンドは [Rust のコード生成](code-generation-rust.md#手順) で説明します。

### 生成した Blood の検査

`scripts/check-codegen.sh` は、`generated/blood/exchange.blood` が生成器の出力と完全に一致することも確認します。生成した Blood を検査するコマンドは [Blood のコード生成](code-generation-blood.md#手順) で説明します。

## 生成器の検査

`scripts/check-lyren-generator.sh` は、`codegen/lyren/fixture/` の入力と期待する結果を使って `codegen/lyren/` の生成器を検査します。検査の対象は、出力と拒否する入力に対するエラーメッセージです。

`blood` の部分は、生成器の結果を次のものと比較します。

- fixture に対する期待する出力の `codegen/lyren/fixture/expected/fixture.blood`
- `codegen/lyren/fixture/expected/emit/blood.tsv` と `codegen/lyren/fixture/expected/emit/blood/` の25件。生成器は4件で Blood を出力し、21件で入力を拒否する必要があります。拒否する入力ではエラーメッセージの全文を比較します

最初の22件は、以前の TypeScript 版の Blood の生成器のテストについて入力と結果を記録したものです。`blood` の部分は `generated/blood/exchange.blood` を比較しません。このファイルを比較するのは `scripts/check-codegen.sh` だけです。

このスクリプトは、検査する部分の名前を引数で受け取ります。引数を指定しない場合は、すべての部分を検査します。Docker ですべての部分の検査が170秒を超える場合は、複数回に分けて実行してください。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-lyren-generator.sh lower lower-cases
```

期待する結果は、リポジトリのファイルが正です。大部分は `codegen/lyren/fixture/expected/` にあります。`mixed.exp` から生成する TypeScript の期待値は `codegen/testdata/mixed.ts` です。このファイルを書き出すスクリプトはありません。生成器の変更で検査が失敗した場合は、次の手順で更新します。

1. 失敗した検査が示す差を読みます。出力の検査は期待値のファイル名を表示し、`cmp` は最初に異なる位置を示します。拒否する入力の検査は、期待するメッセージと実際のメッセージを表示します。
2. その変更が意図したものであることを確認します。
3. 期待値のファイルを書き換えます。期待するエラーメッセージは、`codegen/lyren/fixture/expected/` の表か検査スクリプトにあります。

## 標準仕様の宣言の検査

`scripts/check-standards.sh` は、`standards/` の宣言・命題・証明と、対応表を検査します。確認する内容は [標準仕様の宣言](standards.md#検査が確認すること) で説明します。実行するコマンドは [要求の追加](standards.md#要求の追加) の最後の手順に記載しています。

## プラグインの検査

`scripts/check-plugins.sh` を実行するコマンドは [プラグインの検証](plugin-verification.md#手順) で説明します。`scripts/check-plugins-rust.sh` は [Rust の契約](plugin-verification.md#rust-の契約) の節で説明します。`scripts/check-plugins-typescript.sh` は [TypeScript の契約](plugin-verification.md#typescript-の契約) の節で説明します。デモの保存のプラグインの workerd での検証と、`demo/scripts/check-plugin-mutations.sh` の変異の検査も、同じ節で説明します。

## CLI の検査

`scripts/check-cli.sh` は `cli/` の CLI とライブラリ crate を検査します。このスクリプトには rustup と Cargo が必要です。Lyren は不要です。

```sh
sh scripts/check-cli.sh
```

## サーバーの検査

`scripts/check-server.sh` は OpenSSL でテスト用の証明書を作成し、Docker で PostgreSQL 16 を起動します。その後、このスクリプトは `server/` のライブラリ crate の Clippy とテストを実行します。このスクリプトには rustup・Cargo・OpenSSL・Docker が必要です。aws-lc-rs のビルドには C コンパイラーが必要です。

```sh
sh scripts/check-server.sh
```

## CI

GitHub Actions は、すべてのプルリクエストと `main` へのすべてのプッシュで次の15個のジョブを実行します。ジョブは `.github/workflows/ci.yml` で定義しています。

- `check`: Lyren をインストールして `scripts/check.sh` と `scripts/check-standards.sh` を実行
- `codegen`: Node.js 24 で型チェックとテストを実行。その後 Lyren をインストールして `scripts/check-codegen.sh` を実行
- `codegen-rules`: Node.js 24 と Lyren をインストールして `scripts/check-codegen-rules.sh` を実行。`correct` を3分割、`mutations` を3分割して実行
- `codegen-lyren`: Lyren をインストールし、`scripts/check-lyren-generator.sh` の部分ごとに分けてジョブを実行
- `codegen-rust`: Rust のクレートの Clippy とテストを実行
- `codegen-rust-rules`: Node.js 24 で `scripts/observe-rust.sh` を実行し、その後 Lyren をインストールして `scripts/check-rust.sh` を実行。`correct` を3分割、`mutations` を6分割して実行
- `demo`: Node.js 24 で `demo/` の依存パッケージをインストールし、Lyren もインストール。その後デモのビルド・型チェック・テストを実行。テストには workerd 上の実行を含む。ビルドは保存のプラグインを workerd で検証する。その後 `demo/scripts/check-plugin-mutations.sh` の変異の検査を実行し、最後に `pnpm check:deploy` でデプロイ設定を検査
- `plugins`: Lyren をインストールして `scripts/check-plugins.sh` を実行
- `codegen-blood`: Blood をインストールした後、`blood check` と `blood lint` と dev・release の両プロファイルでの Blood のパッケージのテストを実行。次に、ローカルの Git のタグからパッケージを取得する `scripts/check-blood-package.sh` を実行
- `codegen-blood-rules`: Blood をインストールし、Node.js 24 で `scripts/observe-blood.sh` を実行。その後 Lyren をインストールして `scripts/check-blood.sh` を実行。`correct` を3分割、`mutations` を6分割して実行
- `plugins-typescript`: Node.js 24 と依存パッケージをインストールし、型チェックと `scripts/check-plugins-typescript.sh` を実行
- `plugins-rust`: Rust と Kani をインストールして PostgreSQL を起動し、`scripts/check-plugins-rust.sh` を実行
- `packages`: Node.js 24 で依存パッケージをインストールし、Rust もインストール。`scripts/check-published.ts` で公開済みの版を読み取り、その後 `scripts/build-packages.sh` と `scripts/check-packages.sh` を実行。Release の実行では、検査済みのパッケージを `publish.yml` 向けに保存
- `cli`: Rust をインストールして `scripts/check-cli.sh` を実行
- `server`: Rust をインストールして `scripts/check-server.sh` を実行。このスクリプトは Docker で PostgreSQL 16 を起動

`.github/workflows/publish.yml` は、人が GitHub の Release を公開して承認した後にライブラリを公開します。詳しくは [ライブラリ](libraries.md#公開の流れ) で説明します。

## `spec/` に関数を追加する場合

どの関数を追加する場合も、次の2つの手順が必要です。

1. `spec/`: 関数を追加します。生成器は、プリミティブと展開する関数を除く `spec/` の公開する関数と定数をすべて生成します。
2. `generated/` と `codegen/testdata/`: `sh scripts/codegen.sh generate` を実行します。このコマンドは [生成されるファイル](#生成されるファイル) を出力します。

次の変更は、各項目の条件に当てはまる場合だけ必要です。`codegen/lyren/representation.lyr` は `generate` の実行前に変更します。詳しくは [表現の宣言](code-generation.md#表現の宣言) を参照してください。

- 数値のフィールドか表のフィールドに新しい名前を使う場合は、意味を `number_meanings` か `key_meanings` に宣言します。
- 直和型のコンストラクターが数値を持つ場合は、意味を `constructor_meanings` に宣言します。
- 表を持つレコードに初期状態の定数がない場合は、表の存在しないキーに対する値を `empty_values` に宣言します。
- 関数が数値の引数を持つ場合は、引数の意味を `measured_functions` に宣言します。
- `judge` のように呼び出し元に展開する関数を追加する場合は、生成器と検査の両方の一覧に追加します。生成器の一覧は `codegen/lyren/representation.lyr` の `expanded_functions` です。検査の一覧は `codegen/inventory.ts` の `EXPANDED` です。
- 新しい種類の識別子や数値を追加する場合は、`codegen/samples.ts` の `NUMBERS` にも1行を追加します。`codegen/lyren/` の生成器と `codegen/` の検査のプログラムは、ほかにも複数の箇所で種類を列挙しています。識別子の場合は、`codegen/lyren/blood.lyr` の `identifiers_of` もその1つです。変更する箇所は、`session_id` などの既存の種類を検索して特定します。新しい種類の識別子を追加する場合は、`codegen/misuse/` に例を追加し、`scripts/observe-rust.sh` と `scripts/observe-blood.sh` の一覧に登録します。
- [代表的な入力](code-generation.md#代表的な入力) が分岐に届かない場合か、誤りの検出を強めたい場合は、`codegen/cases.ts` に入力を手書きします。TypeScript の分岐のうち入力が実行しないものは、`codegen/coverage.test.ts` が報告します。
- `codegen/cases.ts` の手書きの入力が型に合わなくなる場合は、入力を更新します。手書きの入力が作るレコードにフィールドを追加する場合が該当します。ただし、引数を持たないコンストラクターだけの直和型のフィールドは除きます。手書きの入力が列挙する直和型にコンストラクターを追加する場合も該当します。
- `generated/blood/exchange_tests.blood` が作るレコードにフィールドを追加する場合は、このファイルのレコードのリテラルを更新します。このファイルは手書きであり、照合の検査はこのファイルをコンパイルしません。
- `mutations/` のパッチが適用できなくなる場合は、パッチを作り直します。検査スクリプトは、`mutations/typescript/`・`mutations/rust/`・`mutations/blood/` のパッチを `git apply` で新しい生成コードに適用します。`spec/` の変更箇所が `mutations/spec/` のパッチの対象に近い場合は、そのパッチを適用できることを確認します。適用できないと `scripts/check.sh` が停止します。
- `mutations/readback/` の変異が適用できなくなる場合は、そのファイルを更新します。指定された宣言か式がちょうど1つ見つからないと、`scripts/check-codegen.sh` が停止します。束縛変数の番号が変わっただけの場合、更新は不要です。

新しい規則の形に生成器が対応していない場合、`generate` はエラーを報告してリポジトリを変更しません。この場合は生成器を変更してから、`generate` を再び実行します。

- `codegen/lyren/lower_*.lyr` と `restore.lyr`: エクスポートから中間表現への変換を拡張
- `codegen/lyren/ir.lyr` と `program_text.lyr` と `program_read.lyr`: 中間表現に新しい形が必要な場合に変更
- `codegen/lyren/rust*.lyr` と `blood*.lyr` と `typescript.lyr` と `program_json.lyr` と `readback.lyr`: 出力を拡張
- `codegen/lyren/fixture/`: 新しい形の検査を追加

`spec/redemption.lyr` か `spec/issue.lyr` に関数を追加する場合は、次の内容も更新します。

- `scripts/check-codegen.sh` の照合の指定
- 照合の証明。例は `codegen/agrees_check_redirect.lyr`。証明のファイルを加えるだけでは検査されないため、ファイルをコピーする行と `lyr check` を実行する行を `scripts/check-codegen.sh` に加えます。これらの行を加え忘れても検査は合格するので注意してください
- `codegen/table.test.ts` の期待値。`spec/redemption.lyr` の関数の場合だけ
- `codegen/lyren/fixture/expected/lower/`。`spec/redemption.lyr` の関数の場合は、`the_redemption_export_in_declaration_order.txt` を更新します。`cases.tsv` のうち `redemption.exp` の行を書き換える項目も更新します。変更によってその行の位置が変わることがあるためです
- `scripts/check-lyren-generator.sh` の `export` が指定する `redemption.exp` の行番号と行の内容。`spec/redemption.lyr` の関数の場合だけ

生成器は `spec/` のすべての `.lyr` ファイルを読み取ります。そのため、新しいモジュールを生成器に列挙する必要はありません。モジュールを追加する場合は、次の点に注意してください。

- 生成器は `representation_fields`・`representation_base`・`readback` というモジュール名を拒否
- 生成器は公開する名前を宣言しないモジュールを拒否
- `generate` が個別の JSON ファイルを出力するのは `spec/redemption.lyr` と `spec/issue.lyr` だけ

変更後は、`sh scripts/codegen.sh check` と [`scripts/check.sh`](../../README.ja.md#証明の検査) と `pnpm typecheck` と Blood の [照合の実行](code-generation-blood.md#照合の実行) と Blood の [パッケージの検査](code-generation-blood.md#パッケージの検査) を実行してください。Cargo がない場合は、Rust の [照合の実行](code-generation-rust.md#照合の実行) を CI が実行します。
