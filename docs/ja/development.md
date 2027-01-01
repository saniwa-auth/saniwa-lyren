# 開発

[English](../development.md) | 日本語

この文書では、ディレクトリ構成と検査の実行方法を説明します。`spec/` に関数を追加するときに変更するファイルも説明します。

## ディレクトリ構成

- `spec/`: 正本の状態モデルと規則
- `proofs/`: 規則に関する定理と具体例
- `runtime/`: 手書きの判定と、その表を出力するプログラム
- `codegen/`: TypeScript の生成器。比較プログラムとテストと未対応のサンプルを含む
- `generated/`: 生成した TypeScript
- `conformance/`: 表と `spec/` の一致を示す証明
- `mutations/`: 誤りを加えるパッチと、誤りを加えた規則に対する反例。パッチの対象は次のとおり
  - 規則
  - 実行用の判定
  - 生成器が逆変換した規則
  - 生成した TypeScript
- `scripts/`: 検査スクリプトと生成スクリプト
- `toolchain/`: 使用する Lyren のバージョンの指定と、インストール用および Docker 用のスクリプト
- `docs/`: 詳しい説明の文書

## 使用する Lyren

検証には Lyren の `nightly-2026-12-31.244` を使用します。`toolchain/lyren.lock` は、このバージョンと Linux x86_64 版アーカイブの SHA-256 ハッシュを固定しています。`toolchain/install.sh` はアーカイブをダウンロードし、ハッシュを検証してから展開します。

## 規則の検査

この文書のコマンドは、リポジトリのルートディレクトリで実行してください。`scripts/check.sh` の検査内容は [検証](verification.md) で説明します。

### 必要なツール

- Linux x86_64: `curl` と `git` と `sha256sum` と `tar`
- macOS: Docker と `curl` と `tar`。加えて `sha256sum` か `shasum` のいずれか

### Lyren のインストール

```sh
sh toolchain/install.sh "$HOME/lyren"
```

### Linux x86_64 での検査

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check.sh
```

### macOS と Docker での検査

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh
```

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

検査の内容は [コード生成](code-generation.md) と [TypeScript のコード生成](code-generation-typescript.md) で説明します。

### 型チェックと生成器のテスト

Node.js 24 以降と pnpm が必要です。Lyren と Docker は不要です。

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
```

### 生成した TypeScript の検査

前述の手順で Lyren をインストールしてください。Linux x86_64 では、Node.js 24 以降と `git` も必要です。macOS では、コマンドが `node:24-bookworm` イメージを使用します。

Linux x86_64 で検査します。

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-codegen.sh
```

macOS で Docker を使って検査します。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen.sh
```

## CI

GitHub Actions は、すべてのプルリクエストと `main` へのすべてのプッシュで次の2つのジョブを実行します。ジョブは `.github/workflows/ci.yml` で定義しています。

- `check`: Lyren をインストールして `scripts/check.sh` を実行
- `codegen`: Node.js 24 で型チェックと生成器のテストを実行。その後 Lyren をインストールして `scripts/check-codegen.sh` を実行

## `spec/` に関数を追加する場合

生成対象の関数を追加する場合は、次の順にファイルを変更します。

1. `spec/`: 関数を追加します。
2. `codegen/representation.ts`: 宣言を追加します。生成の起点にする関数は `generated` に、起点から呼び出される関数は `helpers` に追加します。詳しくは [表現の宣言](code-generation.md#表現の宣言) を参照してください。
3. `generated/typescript/exchange.ts`: [再生成](code-generation-typescript.md#再生成) します。
4. `codegen/testdata/`: エクスポートを更新します。
5. `codegen/cases.ts`: 関数の比較ケースを追加します。

変更後は、規則の検査とコード生成の検査を実行してください。

Linux x86_64 でエクスポートを取得するには、`lyr` を `PATH` に追加して `scripts/generate.sh` に既存のディレクトリを引数として渡します。エクスポートはそのディレクトリに残ります。次の対応でコピーしてください。

- `representation_fields.exp`: `codegen/testdata/exchange.exp`
- `representation_base.exp`: `codegen/testdata/standard.exp`

`scripts/check-codegen.sh` は、コミットしたエクスポートが型検査器の出力と一致することを確認します。
