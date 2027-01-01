# TypeScript のコード生成

[English](../code-generation-typescript.md) | 日本語

この文書では、生成した TypeScript の内容と検査方法および再生成の手順を説明します。言語に共通する部分は [コード生成](code-generation.md) で説明します。

## 生成ファイル

生成ファイル `generated/typescript/exchange.ts` は、規則の型と次の定義を含みます。

- `decide`: 判定関数
- `rule`: 応答と最大1つのイベントを返す関数
- `apply`: イベントを状態に適用する関数
- `initial`: 初期状態
- `authorizationCode` と `clientId` と `tokenId`: 識別子の作成関数
- `time`: 時刻の作成関数
- `stateCodesAt`: 認可コードの表から1件を読み取る関数
- `stateTokensAt`: トークンの表から1件を読み取る関数

このファイルは、`rule` と `apply` が使う関数とプリミティブの実装も公開します。

## ブランド型と整数の時刻

生成した TypeScript は、識別子と時刻にブランド型を使用します。

- `AuthorizationCode` と `ClientId` と `TokenId`: それぞれ別の文字列のブランド型
- `Time`: 整数のブランド型

作成関数は値を検証して、`Parsed` 型の結果を返します。受け付けた値の結果は `{ kind: "ok", value }` で、拒否した値の結果は `{ kind: "rejected" }` です。作成関数は次の値を拒否します。

- 空文字列の識別子
- 0以上の安全な整数でない時刻

`pnpm typecheck` は、識別子の取り違えが型エラーになることも検査します。この検査は `codegen/identifiers.types.ts` にあります。

## 出力の検査

`scripts/check-codegen.sh` は生成した TypeScript を実行し、Lyren の型検査器が結果を `spec/` と比較します。比較する入力は対象によって異なります。

- `decide`: 全入力
- そのほかの定義: 代表的な入力

代表的な入力は `codegen/cases.ts` で定義しています。

生成器が出力する関数と定数とプリミティブのうち、1つでも比較の対象に含まれていない場合は検査が失敗します。`spec/` の `judge` と `choose` は呼び出し元に展開されるため、検査はこの2つを名前では比較しません。

このスクリプトは、`generated/` にコミットした TypeScript が生成器の出力と完全に一致することも確認します。

検査が保証しない範囲は [制限事項](limitations.md) で説明します。

## 分岐の網羅

`pnpm test` のテストは、代表的な入力が規則から生成した関数の全分岐を実行することを確認します。このテストは、想定外の値に対して例外を送出する分岐を対象から除外します。

## 誤りを加えた TypeScript の拒否

`mutations/typescript/` の各パッチは、生成した TypeScript に誤りを加えます。`scripts/check-codegen.sh` は、変更後の TypeScript を Lyren の型検査器が拒否することを確認します。

- 名前が `rule-` か `apply-` で始まるパッチ: 代表的な入力の比較で確認
- そのほかのパッチ: `decide` の全入力の比較で確認

## 再生成

Lyren と Node.js は [開発](development.md) の説明に従って準備してください。以下のコマンドは、リポジトリのルートディレクトリで実行してください。

出力は一時ファイルに書き込み、その後で生成先に移動します。これは、生成が失敗したときに対象のファイルが空になるのを防ぐためです。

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
