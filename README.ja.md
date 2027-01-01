# saniwa-lyren

[English](README.md) | 日本語

このプロジェクトの目的は、標準仕様への準拠と実装の自由度を両立した OpenID Provider を構築できるようにすることです。

saniwa-lyren は、OAuth 2.0 / OpenID Connect の認可サーバーの規則を [Lyren](https://github.com/lyren-lang/lyren) で直接記述する実験的なプロジェクトです。規則の証明も Lyren で記述し、Lyren で書いた規則を正本とします。

このプロジェクトは、これらの規則から各種のプログラミング言語の実装を生成することを目指しています。現時点で生成できるのは、判定関数 `decide` とその型の TypeScript だけです。生成した TypeScript は `generated/typescript/redemption.ts` にあります。状態、イベント、応答の規則の生成には、まだ対応していません。

現在の規則の対象は、認可コードをトークンと交換する処理だけです。saniwa-lyren を認可サーバーとして利用することはできません。

## 性質

規則のモデルは空の状態から始まり、操作を1つずつ実行します。操作は、認可コードの発行、交換のリクエスト、時刻の進行のいずれかです。以下では、認可コードを「コード」と呼びます。

次の定理は `proofs/` にあります。「発行先のクライアント」は、コードの発行を受けたクライアントを指します。「再提示」は、使用済みのコードをもう一度提示することです。

- `at_most_once`: 各コードの交換は最大1回です。
- `replayed_tokens_are_revoked`: 規則がコードの再提示を記録すると、そのコードから発行したトークンはすべて失効しています。
- `never_overwritten`: 発行済みのトークンは、後の操作で削除されません。トークンに対応するコードとクライアントも変更されません。
- `expired_unused_changes_nothing`: 期限切れで未使用のコードを指定したリクエストでは、何も変更されません。
- `stranger_changes_nothing`: 発行先以外のクライアントからのリクエストでは、何も変更されません。使用済みのコードを指定した場合も同じです。
- `owner_replay_is_detected`: 発行先のクライアントが使用済みのコードを提示すると、規則は再提示を記録します。ただし、クライアントが認証済みで、`redirect_uri` と `code_verifier` が一致する場合に限ります。
- `owner_wrong_redirect_changes_nothing`: 発行先のクライアントからのリクエストでも、`redirect_uri` が一致しなければ、何も変更されません。使用済みのコードを指定した場合も同じです。
- `owner_wrong_verifier_changes_nothing`: 発行先のクライアントからのリクエストでも、`code_verifier` が一致しなければ、何も変更されません。使用済みのコードを指定した場合も同じです。
- `accepted_only_on_exchange`: 規則が交換のリクエストを受け付けるのは、未使用のコードを交換する場合だけです。
- `unauthenticated_gets_invalid_client`: 認証されていない交換のリクエストには `invalid_client` を返し、何も変更しません。

## しくみ

`spec/` の規則は状態と操作を受け取り、応答と、最大1つのイベントを返します。イベントは、別の関数で状態に適用します。

応答は `accepted`、`invalid_client`、`invalid_grant`、`host_reused_number` のいずれかです。コードとトークンの番号は、規則を呼び出すプログラムが選択します。以下では、このプログラムを「ホスト」と呼びます。`host_reused_number` は、ホストの選択した番号が既に使用されていることを示します。クライアントに対するエラーではありません。

交換のリクエストに対して、規則は判定関数 `decide` を呼び出します。`decide` は、それぞれ2つの値のいずれかを取る6つの引数を受け取り、`redeem`、`report_replay`、`reject_client`、`reject_grant` のいずれかを返します。

Lyren には、証明用の方言 `dependent` と実行用の方言 `full` があります。2つの方言はモジュールを共有できません。そのため、`runtime/redemption.lyr` には `decide` を実行用の方言で手書きしています。手書きの `decide` が `spec/` の `decide` と同じ結果を返すことは、全64通りの入力で検査します。この検査を「規則との照合」と呼びます。手順は次のとおりです。

1. `runtime/main.lyr` が、すべての入力について実行用の判定を評価します。
2. 同じプログラムが、結果を `dependent` 方言の表として出力します。
3. `dependent` の型検査器が、表と `spec/` の一致を示す `conformance/` の証明を検証します。

`scripts/check.sh` は、意図的に誤りを加えた規則が検査で不合格になることも確認します。

- `mutations/runtime/` の各パッチは、実行用の判定に誤りを加えます。変更後の判定が、規則との照合で不合格になることを確認します。
- `mutations/spec/` の各パッチは、正本の規則に誤りを加えます。パッチごとに定めた補題の証明が失敗し、誤りを示す反例が型検査に合格することを確認します。

### コード生成

Lyren の型検査器は `spec/redemption.lyr` を検査した後、検査済みの項を `lyr check --dependent --export` でエクスポートします。項は、規則の定義を構成する式です。生成器の `codegen/main.ts` は、この項を読み込んで TypeScript を出力します。Lyren のソースコードは解析しません。

現在の生成器は、次の要素に対応しています。

- コンストラクターの引数が0個または1個の型
- 関数と場合分け
- 定数

自然数、レコード、再帰型、`opaque` の定義には対応していません。対応していない項がある場合、生成器はエラーを報告して何も出力しません。

生成した TypeScript についても、`spec/` の規則との照合を別に行います。

1. `codegen/table.ts` が、生成した TypeScript をすべての入力で実行します。
2. 同じプログラムが、結果を `dependent` 方言の表として出力します。
3. `dependent` の型検査器が、表と `spec/` の一致を示す `conformance/` の証明を検証します。

生成した関数や定数のうち1つでも比較の対象に含まれていない場合、`codegen/table.ts` は失敗します。

この照合は `scripts/check-codegen.sh` で実行します。このスクリプトは、次の点も確認します。

- `generated/` にコミットされた TypeScript が、生成器の出力と完全に一致すること。
- `mutations/typescript/` の各パッチで誤りを加えた TypeScript が、規則との照合で不合格になること。
- `codegen/unsupported/` の各サンプルが Lyren の型検査に合格し、生成器がそのサンプルを拒否すること。

## 制限事項

- クライアント認証の結果、`redirect_uri` の比較結果、`code_verifier` の検証結果は、ホストが渡します。このプロジェクトは、ホストがこれらの結果を求める方法を検証しません。ホストによる文字列の比較も検証の対象外です。
- 手書きの実行用コードに含まれるのは判定だけです。生成した TypeScript も同様です。どちらも状態やイベントを扱いません。
- モデルは並行実行を対象としていません。
- モデルはパブリッククライアントと機密クライアントを区別しません。
- トークンの番号はホストが選択します。その番号が既に使用されている場合、規則は交換を行いません。
- 実行用コードと生成した TypeScript は、どちらも応答の規則を含みません。そのため、2つの照合はいずれも応答を対象にしていません。
- Lyren の型検査器の処理能力には限りがあります。規則の規模によっては、証明の構造を変更する必要があります。
- `scripts/check.sh` は、表を出力する `runtime/main.lyr` が正しいことを前提とします。このプログラムの入力値は、手作業で列挙しています。
- `scripts/check-codegen.sh` は、Node.js と次のファイルが正しいことを前提とします。
  - `codegen/table.ts`
  - `codegen/export.ts`
  - `codegen/lower.ts`
  - `codegen/typescript.ts`
- `scripts/check-codegen.sh` が検査するのは、宣言された型に合う入力だけです。生成した TypeScript がそれ以外の値をどう処理するかは、証明の対象外です。
- Lyren のエクスポートには、レコードのフィールド名、引数名、コメントが含まれません。そのため、生成器は型名から引数名を作成します。
- Lyren のエクスポートでは、関数呼び出しが展開されます。そのため、生成したコードには、呼び出される関数の場合分けが繰り返し現れます。

## ディレクトリ構成

- `spec/`: 正本の状態モデルと規則
- `proofs/`: 規則に関する定理と具体例
- `runtime/`: 手書きの判定と、その表を出力するプログラム
- `codegen/`: TypeScript の生成器、表を出力するプログラム、テスト、未対応のサンプル
- `generated/`: 生成した TypeScript
- `conformance/`: 表と `spec/` の一致を示す証明
- `mutations/`: 規則、実行用の判定、生成した TypeScript のいずれかに誤りを加えるパッチと、誤りを加えた規則に対する反例
- `scripts/`: 検査スクリプトと生成スクリプト
- `toolchain/`: 使用する Lyren のバージョンの指定と、インストール用および Docker 用のスクリプト

## 検証の実行

検証には Lyren の `nightly-2026-12-31.244` を使用します。このバージョンと、Linux x86_64 版アーカイブの SHA-256 ハッシュは、`toolchain/lyren.lock` で固定しています。`toolchain/install.sh` はアーカイブをダウンロードし、ハッシュを検証してから展開します。

GitHub Actions は、すべてのプルリクエストと `main` へのすべてのプッシュで `scripts/check.sh` を実行します。あわせて `scripts/check-codegen.sh`、型チェック、生成器のテストも実行します。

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

引数を指定しない場合、`toolchain/docker.sh` は `linux/amd64` のコンテナで `scripts/check.sh` を実行します。このコンテナはネットワークに接続できず、リポジトリを読み取り専用でマウントします。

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
```

macOS で Docker を使い、生成した TypeScript を検査します。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/check-codegen.sh
```

TypeScript を再生成する場合は、出力を一時ファイルに書き込んだ後、そのファイルを生成先に移動してください。出力先に直接リダイレクトすると、生成器が実行される前にファイルが空になります。

Linux x86_64 で再生成します。

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/generate.sh > generated/typescript/redemption.ts.tmp &&
  mv generated/typescript/redemption.ts.tmp generated/typescript/redemption.ts
```

macOS で Docker を使って再生成します。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/generate.sh > generated/typescript/redemption.ts.tmp &&
  mv generated/typescript/redemption.ts.tmp generated/typescript/redemption.ts
```

## ライセンス

saniwa-lyren は [MIT License](LICENSE) で公開しています。
