# 開発

[English](../development.md) | 日本語

この文書では、ディレクトリ構成と検査の実行方法を説明します。`spec/` に関数を追加するときに変更するファイルも説明します。

## ディレクトリ構成

- `spec/`: 正本の状態モデルと規則
- `proofs/`: 規則に関する定理と具体例
- `standards/`: 標準仕様の要求の扱い・設計判断・選択肢ごとの影響を示す宣言と、命題と証明。詳しくは [標準仕様の宣言](standards.md) で説明します
- `codegen/`: TypeScript と Rust の生成器。比較プログラム・テスト・未対応のサンプル・誤用のサンプルを含む。Blood の比較プログラムと誤用のサンプルも含む。`codegen/lyren/` には Lyren で書いた生成器があり、`generated/blood/` の Blood はこの生成器が出力する
- `generated/`: 生成した TypeScript と、生成した Rust を含むクレートと、生成した Blood を含むパッケージ
- `generated/program/`: 生成器が書き出して出力の検査が読む、宣言の JSON。詳しくは [コード生成](code-generation.md#宣言の-json) で説明します
- `generated/standards/`: `standards/` から生成した対応表
- `conformance/`: 生成した TypeScript の `decide` の表と `spec/` の一致を示す証明
- `plugins/`: 保存方式のモデル・要件・定理・例と、モデルに誤りを加えるパッチ。`plugins/rust/` には Rust の契約、PostgreSQL のプラグイン、それらの変異パッチがある
- `mutations/`: 誤りを加えるパッチと、誤りを加えた規則に対する反例。詳しくは [変異テスト](../../mutations/README.ja.md) で説明します。パッチの対象は次のとおり
  - 規則
  - 生成器が逆変換した規則
  - 生成した TypeScript
  - 生成した Rust
  - 生成した Blood
  - `standards/` の宣言と、そこから生成した対応表
- `scripts/`: 検査スクリプトと生成スクリプト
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

## コード生成の検査

検査の内容は [コード生成](code-generation.md)・[TypeScript のコード生成](code-generation-typescript.md)・[Rust のコード生成](code-generation-rust.md)・[Blood のコード生成](code-generation-blood.md) で説明します。

### 型チェックと生成器のテスト

Node.js 24 以降と pnpm が必要です。Lyren と Docker は不要です。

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
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen-rules.sh correct
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen-rules.sh mutations
```

`toolchain/docker.sh` は170秒を超えるとコマンドを停止します。そのため Docker では `scripts/check-codegen-rules.sh` の検査を2つに分けて実行します。

### 生成した Rust の検査

`scripts/check-codegen.sh` は次の点も確認します。

- `generated/rust/src/exchange.rs` が生成器の出力と完全に一致すること
- `generated/blood/exchange.blood` が Lyren 版の生成器の出力と完全に一致すること
- `codegen/testdata/exchange.exp` と `codegen/testdata/standard.exp` が型検査器の出力と一致すること
- `generated/program/` の3つの JSON ファイルが生成器の出力と完全に一致すること

生成した Rust を検査するコマンドは [Rust のコード生成](code-generation-rust.md#手順) で説明します。

### 生成した Blood の検査

生成した Blood を検査するコマンドは [Blood のコード生成](code-generation-blood.md#手順) で説明します。

## Lyren 版の生成器の検査

`codegen/lyren/` には、Lyren で書いた生成器があります。`generated/` の TypeScript と Rust のファイルは、現在も TypeScript 版の生成器が出力します。`generated/blood/exchange.blood` は Lyren 版の生成器が出力します。TypeScript 版の生成器には Blood の出力がありません。`scripts/check-lyren-generator.sh` の `blood` 以外の部分は、Lyren 版の結果が TypeScript 版の結果と一致することを検査します。検査の対象には、拒否する入力に対するエラーメッセージも含まれます。

`blood` の部分は、Lyren 版の生成器の結果を次のものと比較します。

- fixture に対する期待する出力の `codegen/lyren/fixture/expected/fixture.blood`
- `generated/blood/exchange.blood`
- `codegen/lyren/fixture/expected/blood/` の22件。生成器は3件で Blood を出力し、19件で入力を拒否する必要があります。拒否する入力ではエラーメッセージの全文を比較します

このスクリプトは、検査する部分の名前を引数で受け取ります。引数を指定しない場合は、すべての部分を検査します。Docker ですべての部分の検査が170秒を超える場合は、複数回に分けて実行してください。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-lyren-generator.sh lower lower-cases
```

`codegen/lyren/fixture/expected/` の期待する結果は、`fixture.blood` と `blood/` を除いて TypeScript 版の生成器が出力します。`codegen/testdata/`、生成器のテスト、生成器のどれかを変更した場合は、Node.js 24 で期待する結果を再生成してください。`codegen/representation.ts` を変更した場合は、`codegen/lyren/representation.lyr` にも同じ変更を加えてください。

```sh
node codegen/lyren/fixture/expected.mjs
node codegen/lyren/fixture/lower_expected.mjs
```

`blood/` は、以前の TypeScript 版の Blood の生成器のテストについて入力と結果を記録したものです。`fixture.blood` と `blood/` は `expected.mjs` と `lower_expected.mjs` では再生成できません。Blood の出力処理を意図して変更した場合は、この期待値も手で更新してください。

## 標準仕様の宣言の検査

`scripts/check-standards.sh` は、`standards/` の宣言・命題・証明と、対応表を検査します。確認する内容は [標準仕様の宣言](standards.md#検査が確認すること) で説明します。実行するコマンドは [要求の追加](standards.md#要求の追加) の最後の手順に記載しています。

## プラグインの検査

`scripts/check-plugins.sh` を実行するコマンドは [プラグインの検証](plugin-verification.md#手順) で説明します。`scripts/check-plugins-rust.sh` は [Rust の契約](plugin-verification.md#rust-の契約) の節で説明します。

## CI

GitHub Actions は、すべてのプルリクエストと `main` へのすべてのプッシュで次の8つのジョブを実行します。ジョブは `.github/workflows/ci.yml` で定義しています。

- `check`: Lyren をインストールして `scripts/check.sh` と `scripts/check-standards.sh` を実行
- `codegen`: Node.js 24 で型チェックと生成器のテストを実行。その後 Lyren をインストールして `scripts/check-codegen.sh` と `scripts/check-codegen-rules.sh` を実行
- `codegen-lyren`: Lyren をインストールし、`scripts/check-lyren-generator.sh` の部分ごとに分けてジョブを実行
- `codegen-rust`: Rust のクレートの Clippy とテストを実行した後、Node.js 24 で `scripts/observe-rust.sh` を実行。その後 Lyren をインストールして `scripts/check-rust.sh` を実行
- `demo`: Node.js 24 で `demo/` の依存パッケージをインストールし、Lyren もインストール。その後デモのビルド・型チェック・テストを実行。テストには workerd 上の実行を含む。最後に `pnpm check:deploy` でデプロイ設定を検査
- `plugins`: Lyren をインストールして `scripts/check-plugins.sh` を実行
- `codegen-blood`: Blood をインストールした後、`blood check` と `blood lint` と dev・release の両プロファイルでの Blood のパッケージのテストを実行。Node.js 24 で `scripts/observe-blood.sh` を実行し、その後 Lyren をインストールして `scripts/check-blood.sh` を実行
- `plugins-rust`: Rust と Kani をインストールして PostgreSQL を起動し、`scripts/check-plugins-rust.sh` を実行

## `spec/` に関数を追加する場合

生成対象の関数を追加する場合は、次の順にファイルを変更します。

1. `spec/`: 関数を追加します。
2. `codegen/representation.ts`: 宣言を追加します。生成の起点にする関数は `generated` に、起点から呼び出される関数は `helpers` に追加します。詳しくは [表現の宣言](code-generation.md#表現の宣言) を参照してください。
3. `generated/typescript/exchange.ts`: [再生成](code-generation-typescript.md#再生成) します。
4. `generated/rust/src/exchange.rs`: `sh scripts/generate.sh rust` の出力で [再生成](code-generation-rust.md#再生成) します。
5. `generated/blood/exchange.blood`: `sh scripts/generate.sh blood` の出力で [再生成](code-generation-blood.md#再生成) します。Lyren 版の生成器は宣言を `codegen/lyren/representation.lyr` から読みます。先に手順2の変更をこのファイルにも加えてください。
6. `mutations/typescript/`・`mutations/rust/`・`mutations/blood/`・`mutations/readback/`: すべてのパッチが新しい生成コードに適用できることを確認します。適用できないパッチは作り直してください。検査スクリプトはパッチを `git apply` で適用するため、適用できないパッチがあると検査が失敗します。`spec/` の変更箇所が `mutations/spec/` のパッチの対象に近い場合は、そのパッチを適用できることも確認します。適用できないと `scripts/check.sh` が停止します。
7. `codegen/testdata/`: [エクスポートを更新](#エクスポートの更新) します。
8. `generated/program/`: JSON ファイルを [再生成](#宣言の-json-の再生成) します。
9. `codegen/cases.ts`: 関数の比較ケースを追加します。このケースは TypeScript・Rust・Blood の検査で共通です。
10. `codegen/main.test.ts`: テストが期待する証明の件数を更新します。
11. `codegen/representation.test.ts`: テストが期待する関数名の一覧に、追加した関数を加えます。

手順9から11は、追加した関数が生成コードに独立した関数として出力される場合にだけ必要です。`judge` のように呼び出し元に展開される関数では不要です。

`spec/redemption.lyr` か `spec/issue.lyr` に関数を追加する場合は、次の内容も更新します。

- `scripts/check-codegen.sh` の照合の指定
- 照合の証明。例は `codegen/agrees_check_redirect.lyr`。証明のファイルを加えるだけでは検査されないため、ファイルをコピーする行と `lyr check` を実行する行を `scripts/check-codegen.sh` に加えます。これらの行を加え忘れても検査は合格するので注意してください
- `codegen/testdata/redemption.exp`。`spec/redemption.lyr` の関数の場合だけ
- `generated/program/issue.json`。`spec/redemption.lyr` の関数の場合は `generated/program/redemption.json` も
- `codegen/table.test.ts`・`codegen/export.test.ts`・`codegen/lower.test.ts` の期待値。`spec/redemption.lyr` の関数の場合だけ

`redemption.exp` を型検査器の出力と直接比較する検査はありません。`pnpm test` は `redemption.json` を、生成器が `redemption.exp` から作る出力と比較します。`scripts/check-codegen.sh` は `redemption.json` を、生成器が新しいエクスポートから作る出力と比較します。そのためこの2つの検査が古い `redemption.exp` を検出するのは、差分が JSON を変える場合だけです。

変更後は、規則の検査とコード生成の検査を実行してください。コード生成の検査には、Rust の [照合の実行](code-generation-rust.md#照合の実行) と Blood の [照合の実行](code-generation-blood.md#照合の実行) も含まれます。

`scripts/generate.sh` は、生成したコードを標準出力に出力します。このスクリプトは次の順に2つの引数を受け取ります。どちらの引数も省略できます。

- `typescript`・`rust`・`blood` のいずれか: 生成する言語。省略した場合は `typescript`
- 作業用のディレクトリ: エクスポートの出力先。省略した場合は一時ディレクトリを使用し、終了時に削除

### エクスポートの更新

`codegen/testdata/` には、規則の次の3つのエクスポートがあります。

- `exchange.exp`: `representation_fields.exp` のコピー
- `standard.exp`: `representation_base.exp` のコピー
- `redemption.exp`: `spec/redemption.lyr` のエクスポート

`mixed.exp` は、同じディレクトリの `mixed.lyr` のエクスポートです。使うのは生成器のテストだけで、`spec/` の変更の影響を受けません。

Linux x86_64 では、`lyr` を `PATH` に追加して `scripts/generate.sh` に既存のディレクトリを引数として渡します。最初の2つのエクスポートは、そのディレクトリに残ります。`redemption.exp` を取得するには、`spec/*.lyr` を一時ディレクトリにコピーします。そのディレクトリで `lyr check --dependent --export r.exp redemption.lyr` を実行してください。

取得したエクスポートは、次の対応でコピーしてください。

- `representation_fields.exp`: `codegen/testdata/exchange.exp`
- `representation_base.exp`: `codegen/testdata/standard.exp`
- `r.exp`: `codegen/testdata/redemption.exp`

macOS では次のコマンドを実行します。コンテナはリポジトリを読み取り専用でマウントするため、各コマンドはエクスポートを標準出力に出力します。

```sh
mkdir -p .work/export && LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh -c 'd=$(mktemp -d) && sh scripts/generate.sh "$d" >/dev/null && cat "$d/representation_fields.exp"' > .work/export/exchange.exp && mv .work/export/exchange.exp codegen/testdata/exchange.exp
mkdir -p .work/export && LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh -c 'd=$(mktemp -d) && sh scripts/generate.sh "$d" >/dev/null && cat "$d/representation_base.exp"' > .work/export/standard.exp && mv .work/export/standard.exp codegen/testdata/standard.exp
mkdir -p .work/export && LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh -c 'd=$(mktemp -d) && cp spec/*.lyr "$d" && cd "$d" && lyr check --dependent --export r.exp redemption.lyr >&2 && cat r.exp' > .work/export/redemption.exp && mv .work/export/redemption.exp codegen/testdata/redemption.exp
```

### 宣言の JSON の再生成

`spec/` や `codegen/representation.ts` を変更すると、`generated/program/` の JSON ファイルが変わることがあります。以下のコマンドは各出力を一時ファイルに書き込んだ後、そのファイルを移動します。

生成器は `exchange.json` と `redemption.json` を `codegen/testdata/` のエクスポートから作ります。そのため、先に [エクスポートを更新](#エクスポートの更新) してください。次のコマンドには Node.js 24 以降が必要で、Lyren は不要です。

```sh
mkdir -p .work/program &&
  cp codegen/testdata/exchange.exp .work/program/representation_fields.exp &&
  cp codegen/testdata/standard.exp .work/program/representation_base.exp &&
  node codegen/main.ts program spec .work/program > generated/program/exchange.json.tmp &&
  mv generated/program/exchange.json.tmp generated/program/exchange.json
node codegen/main.ts standalone codegen/testdata/redemption.exp > generated/program/redemption.json.tmp &&
  mv generated/program/redemption.json.tmp generated/program/redemption.json
```

`codegen/testdata/` には `spec/issue.lyr` のエクスポートがありません。`issue.json` を作るには、Lyren でこのモジュールをエクスポートして生成器に渡します。

Linux x86_64 で実行します。

```sh
mkdir -p .work/export && cp spec/*.lyr .work/export/ &&
  (cd .work/export && PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" lyr check --dependent --export issue.exp issue.lyr) &&
  node codegen/main.ts standalone .work/export/issue.exp > generated/program/issue.json.tmp &&
  mv generated/program/issue.json.tmp generated/program/issue.json
```

macOS で Docker を使って実行します。

```sh
mkdir -p .work/export &&
  LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh -c 'd=$(mktemp -d) && cp spec/*.lyr "$d" && cd "$d" && lyr check --dependent --export issue.exp issue.lyr >&2 && cat issue.exp' > .work/export/issue.exp &&
  node codegen/main.ts standalone .work/export/issue.exp > generated/program/issue.json.tmp &&
  mv generated/program/issue.json.tmp generated/program/issue.json
```
