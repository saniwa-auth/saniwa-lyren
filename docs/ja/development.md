# 開発

[English](../development.md) | 日本語

この文書では、ディレクトリ構成と検査の実行方法を説明します。`spec/` に関数を追加するときに変更するファイルも説明します。

## ディレクトリ構成

- `spec/`: 正本の状態モデルと規則
- `proofs/`: 規則に関する定理と具体例
- `runtime/`: 手書きの判定と、その表を出力するプログラム
- `codegen/`: TypeScript と Rust の生成器。比較プログラム・テスト・未対応のサンプル・誤用のサンプルを含む
- `generated/`: 生成した TypeScript と、生成した Rust を含むクレート
- `conformance/`: 表と `spec/` の一致を示す証明
- `plugins/`: 保存方式のモデル・要件・定理・例と、モデルに誤りを加えるパッチ
- `mutations/`: 誤りを加えるパッチと、誤りを加えた規則に対する反例。パッチの対象は次のとおり
  - 規則
  - 実行用の判定
  - 生成器が逆変換した規則
  - 生成した TypeScript
  - 生成した Rust
- `scripts/`: 検査スクリプトと生成スクリプト
- `toolchain/`: 使用する Lyren のバージョンの指定と、インストール用および Docker 用のスクリプト
- `docs/`: 詳しい説明の文書
- `demo/`: Lyren を Wasm にコンパイルして Cloudflare Workers で動かす OpenID Provider のデモ

## 使用する Lyren

検証には Lyren の `nightly-2026-12-31.244` を使用します。`toolchain/lyren.lock` は、このバージョンと Linux x86_64 版アーカイブの SHA-256 ハッシュを固定しています。`toolchain/install.sh` はアーカイブをダウンロードし、ハッシュを検証してから展開します。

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

検査の内容は [コード生成](code-generation.md)・[TypeScript のコード生成](code-generation-typescript.md)・[Rust のコード生成](code-generation-rust.md) で説明します。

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
```

macOS で Docker を使って検査します。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen.sh
```

### 生成した Rust の検査

`scripts/check-codegen.sh` は次の点も確認します。

- `generated/rust/src/exchange.rs` が生成器の出力と完全に一致すること
- `codegen/testdata/` のエクスポートが型検査器の出力と一致すること

生成した Rust を検査するコマンドは [Rust のコード生成](code-generation-rust.md#手順) で説明します。

## プラグインの検査

`scripts/check-plugins.sh` を実行するコマンドは [プラグインの検証](plugin-verification.md#手順) で説明します。

## CI

GitHub Actions は、すべてのプルリクエストと `main` へのすべてのプッシュで次の5つのジョブを実行します。ジョブは `.github/workflows/ci.yml` で定義しています。

- `check`: Lyren をインストールして `scripts/check.sh` を実行
- `codegen`: Node.js 24 で型チェックと生成器のテストを実行。その後 Lyren をインストールして `scripts/check-codegen.sh` を実行
- `codegen-rust`: Rust のクレートの Clippy とテストを実行した後、Node.js 24 で `scripts/observe-rust.sh` を実行。その後 Lyren をインストールして `scripts/check-rust.sh` を実行
- `demo`: Node.js 24 で `demo/` の依存パッケージをインストールし、Lyren もインストール。その後デモのビルド・型チェック・テストを実行。テストには workerd 上の実行を含む
- `plugins`: Lyren をインストールして `scripts/check-plugins.sh` を実行

## `spec/` に関数を追加する場合

生成対象の関数を追加する場合は、次の順にファイルを変更します。

1. `spec/`: 関数を追加します。
2. `codegen/representation.ts`: 宣言を追加します。生成の起点にする関数は `generated` に、起点から呼び出される関数は `helpers` に追加します。詳しくは [表現の宣言](code-generation.md#表現の宣言) を参照してください。
3. `generated/typescript/exchange.ts`: [再生成](code-generation-typescript.md#再生成) します。
4. `generated/rust/src/exchange.rs`: `sh scripts/generate.sh rust` の出力で [再生成](code-generation-rust.md#再生成) します。
5. `codegen/testdata/`: エクスポートを更新します。
6. `codegen/cases.ts`: 関数の比較ケースを追加します。このケースは TypeScript と Rust の検査で共通です。
7. `codegen/main.test.ts`: テストが期待する証明の件数を更新します。
8. `codegen/representation.test.ts`: テストが期待する関数名の一覧に、追加した関数を加えます。

変更後は、規則の検査とコード生成の検査を実行してください。コード生成の検査には、Rust の [照合の実行](code-generation-rust.md#照合の実行) も含まれます。

`scripts/generate.sh` は、生成したコードを標準出力に出力します。このスクリプトは次の順に2つの引数を受け取ります。どちらの引数も省略できます。

- `typescript` か `rust`: 生成する言語。省略した場合は `typescript`
- 作業用のディレクトリ: エクスポートの出力先。省略した場合は一時ディレクトリを使用し、終了時に削除

このリポジトリのスクリプトでエクスポートを取得できるのは、Linux x86_64 だけです。`toolchain/docker.sh` はリポジトリを読み取り専用でマウントし、コマンドの終了後にコンテナを削除します。そのため macOS ではエクスポートが手元に残りません。

エクスポートを取得するには、`lyr` を `PATH` に追加して `scripts/generate.sh` に既存のディレクトリを引数として渡します。エクスポートはそのディレクトリに残ります。次の対応でコピーしてください。

- `representation_fields.exp`: `codegen/testdata/exchange.exp`
- `representation_base.exp`: `codegen/testdata/standard.exp`

`scripts/check-codegen.sh` は、コミットしたエクスポートが型検査器の出力と一致することを確認します。
