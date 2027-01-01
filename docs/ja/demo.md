# デモ

[English](../demo.md) | 日本語

## 概要

`demo/` のデモは、Cloudflare Workers で動く OpenID Provider とそれに接続するデモ用クライアントです。プロバイダの規則は `demo/lyren/` に手書きした Lyren と `runtime/redemption.lyr` の判定です。ビルドはこれらのファイルを Wasm にコンパイルします。プロバイダは認可コードの発行の判定と状態の更新に、`spec/` から生成した TypeScript も使います。

## 検証の範囲

認可コードの交換は Wasm の `decide` が判定します。デモは認可コードの発行の判定と状態の更新に、`generated/typescript/exchange.ts` の `rule` と `apply` を使います。デモは生成した Rust を使いません。

`scripts/check.sh` が `spec/` の規則との一致を検査する対象は、認可コードの交換の判定だけです。この判定は `runtime/redemption.lyr` の `decide` です。`demo/lyren/grant.lyr` はこの `decide` を呼び出します。一致の検査は [検証](verification.md) で説明します。

生成した TypeScript と `spec/` の一致は、別のスクリプトが検査します。この検査は [コード生成](code-generation.md) で説明します。検査が状態遷移の `rule` と `apply` を比較する入力は、代表的な入力だけです。そのため検査は、すべての入力での一致を保証しません。詳しくは [制限](limitations.md) を参照してください。

`demo/lyren/` のほかの規則を `spec/` の証明と照合する検査はありません。`decide` の入力を作る `demo/lyren/grant.lyr` の関数も、照合の対象外です。発行の前後で動く次の手書きの TypeScript についても、`spec/` と照合する検査はありません。

- `rule` に渡す入力の組み立て: `app/provider/domain/issuance.ts` と `app/provider/domain/code.ts`
- コードの寿命などのデモ用クライアントの登録値: `app/provider/domain/registration.ts`
- 発行したコードの行への変換: `app/provider/domain/code.ts`

## `demo/worker/` の構成

デモの生成されたコードは、`demo/worker/generated/` とリポジトリのルートの `generated/typescript/` の2か所にあります。

```
demo/worker/
├── generated/                     ビルドの出力
├── plugins/                       保存と暗号を扱う手書きの TypeScript
├── app/                           それ以外の手書きの TypeScript
│   ├── index.ts                   入口
│   ├── provider/                  Wasm の呼び出しとコードの発行
│   │   ├── authorization-code.ts  コードの行の作成
│   │   └── domain/                発行の判定と状態の更新
│   └── client/                    デモ用クライアント
├── public/                        静的ファイル
├── cloudflare.d.ts                型宣言
└── wrangler.jsonc                 Cloudflare Workers の設定
```

### 生成されたコード

`demo/worker/generated/` にあるのはビルドの出力です。`demo/build.sh` は `demo/lyren/*.lyr` と `runtime/redemption.lyr` からこのディレクトリに `idp.wasm` と `idp.abi.json` を作ります。これらのファイルは Git で管理しません。手で編集しないでください。規則を変える場合は、`demo/lyren/` を編集して `demo/` で `pnpm build` を実行します。

リポジトリのルートの `generated/typescript/` には、`spec/` から生成した TypeScript の `exchange.ts` があります。このファイルは Git で管理します。手で編集しないでください。再生成の方法は [TypeScript のコード生成](code-generation-typescript.md) で説明します。

### `plugins/`

Wasm モジュールは import を持ちません。そのためモジュールは、保存・乱数の生成・暗号処理・現在時刻の取得を自分では実行できません。`plugins/` の手書きの TypeScript は、このうち保存と暗号に関わる処理を引き受けます。現在時刻は `app/` がモジュールに渡します。

- `store.ts`: 行の読み書き・行数の上限・古い行の削除
- `crypto.ts`: 乱数・ハッシュ・署名と検証
- `keys.ts`: 署名鍵と秘密の値の生成と保存
- `password.ts`: パスワードのハッシュ化
- `durable-object.ts`: Durable Object の SQLite を使う保存の実装と、パスワードのハッシュ化を担う Durable Object

`plugins/` のコードが [プラグインの検証](plugin-verification.md) の要件を満たすことを確認する検査はありません。この要件の対象は、認可コードの保存方式のモデルです。

### `app/`

`app/` には、`plugins/` 以外の手書きの TypeScript があります。

- `index.ts`: `demo/worker/generated/` の Wasm とプラグインを接続する入口
- `provider/`: Wasm を呼び出し、プラグインに処理を渡す
- `provider/authorization-code.ts`: Wasm が返す `issue` の値からコードの行の書き込みを作る
- `provider/domain/`: コードの発行を判定し、状態を更新する
  - `rules.ts`: 生成した TypeScript を再 export する
  - `issuance.ts`: `issue` の値を検証し、`rule` と `apply` を呼び出す
  - `registration.ts`: デモ用クライアントの OAuth のバージョン・クライアントの種類・コードの寿命を定義する
  - `code.ts`: `rule` に渡す状態を組み立て、発行したコードを行に変換する
  - `brand.ts`: 値の型と値を検証する関数を定義する
- `client/`: ブラウザではなくサーバーで動くデモ用クライアント
- ほかのファイル: 画面・cookie・言語などの共通の処理

### `public/` とその他のファイル

`public/` には、CSS や画像などの静的ファイルがあります。`cloudflare.d.ts` は Cloudflare Workers の型と `demo/worker/generated/` のファイルの型を宣言します。`wrangler.jsonc` は Cloudflare Workers の設定です。

## プロバイダがリクエストを処理する流れ

1. `app/index.ts` がリクエストを受け取ります。`app/entry.ts` の `enter` はレート制限を適用し、パスに応じてクライアントかプロバイダを選びます。プロバイダの場合は、`app/index.ts` の Durable Object `Provider` が `app/provider/provider.ts` の `handle` を呼び出します。
2. `app/provider/provider.ts` は Wasm モジュールの `plan` を呼び出します。`plan` はハッシュを計算する文字列と読み取る行を返します。必要な場合の `plan` は、署名を検証するトークンとパスワードの照合に使うデータも返します。
3. `app/provider/provider.ts` は `plugins/crypto.ts` を使ってハッシュを計算し、乱数を生成して署名を検証します。
4. `app/provider/provider.ts` は1つのトランザクションの中で、`plugins/store.ts` を使って行を読み取り、Wasm モジュールの `decide` を呼び出します。`decide` は書き込みと結果を決めます。`app/provider/provider.ts` は同じトランザクションの中で、`plugins/store.ts` を使って書き込みを適用します。
5. 結果が署名を必要とする場合、`app/provider/provider.ts` は `plugins/crypto.ts` で署名を作って Wasm モジュールの `complete` に渡します。`complete` は応答を組み立てます。それ以外の場合は、`decide` の結果が応答です。

コードを発行する場合、Wasm の `decide` は発行に必要な値を `issue` として返します。`app/provider/provider.ts` は同じトランザクションの中で、`issue` を `app/provider/authorization-code.ts` に渡します。このファイルは `app/provider/domain/issuance.ts` を通じて生成コードの `rule` と `apply` を呼び出し、コードの行の書き込みを作ります。`app/provider/provider.ts` はコードの行を `decide` の書き込みより前に書きます。

`rule` が発行を拒否した場合と `issue` を読み取れない場合、`app/provider/provider.ts` はトランザクション全体を取り消してステータス 500 を返します。

パスワードによるサインインでは、`app/provider/provider.ts` が `decide` を2回呼び出すことがあります。1回目の呼び出しは試行を数え、パスワードのハッシュの計算を求めます。`app/provider/provider.ts` は `plugins/durable-object.ts` の Durable Object に計算を依頼します。この Durable Object は `plugins/password.ts` を使います。2回目の `decide` は、パスワードが一致したかどうかを受け取ります。ハッシュの計算が失敗した場合、`app/provider/provider.ts` は `decide` を呼び出します。この呼び出しは、ユーザー名と送信元の組について数えた試行を取り消します。

## 依存の向き

`demo/worker/` のコードの import は、次の3つの規則に従います。

- `demo/worker/generated/` を import するのは `app/index.ts` だけである。
- リポジトリのルートの `generated/typescript/` を import するのは `app/provider/domain/rules.ts` だけである。
- `plugins/` は `app/` も2つの生成コードのディレクトリも import しない。

`demo/check-layout.sh` は、ビルド時にこれらの規則を検査します。コードがいずれかの規則に違反すると、ビルドは失敗します。
