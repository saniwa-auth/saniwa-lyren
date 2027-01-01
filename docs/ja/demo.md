# デモ

[English](../demo.md) | 日本語

## 概要

`demo/` のデモは、Cloudflare Workers で動く OpenID Provider とそれに接続するデモ用クライアントです。プロバイダの規則は `demo/lyren/` に手書きした Lyren と `runtime/redemption.lyr` の判定です。ビルドはこれらのファイルを Wasm にコンパイルします。

## 検証の範囲

`scripts/check.sh` が `spec/` の規則との一致を検査する対象は、認可コードの交換の判定だけです。この判定は `runtime/redemption.lyr` の `decide` です。`demo/lyren/grant.lyr` はこの `decide` を呼び出します。`demo/lyren/` のほかの規則を `spec/` の証明と照合する検査はありません。`decide` の入力を作る `demo/lyren/grant.lyr` の関数も、照合の対象外です。一致の検査は [検証](verification.md) で説明します。

リポジトリのルートの `generated/` には、`spec/` から生成した TypeScript と Rust があります。デモはこれらのファイルを使いません。`demo/worker/generated/` は同じ `generated` という名前ですが、別のディレクトリです。

## `demo/worker/` の構成

```
demo/worker/
├── generated/       ビルドの出力
├── plugins/         保存と暗号を扱う手書きの TypeScript
├── app/             それ以外の手書きの TypeScript
│   ├── index.ts     入口
│   ├── provider/    Wasm の呼び出し
│   └── client/      デモ用クライアント
├── public/          静的ファイル
├── cloudflare.d.ts  型宣言
└── wrangler.jsonc   Cloudflare Workers の設定
```

### `generated/`

`demo/build.sh` は `demo/lyren/*.lyr` と `runtime/redemption.lyr` からこのディレクトリに `idp.wasm` と `idp.abi.json` を作ります。これらのファイルは Git で管理しません。手で編集しないでください。規則を変える場合は、`demo/lyren/` を編集して `demo/` で `pnpm build` を実行します。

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

- `index.ts`: 生成物とプラグインを接続する入口
- `provider/`: Wasm を呼び出し、プラグインに処理を渡す
- `client/`: ブラウザではなくサーバーで動くデモ用クライアント
- ほかのファイル: 画面・cookie・言語などの共通の処理

### `public/` とその他のファイル

`public/` には、CSS や画像などの静的ファイルがあります。`cloudflare.d.ts` は Cloudflare Workers と生成物の型を宣言します。`wrangler.jsonc` は Cloudflare Workers の設定です。

## プロバイダがリクエストを処理する流れ

1. `app/index.ts` がリクエストを受け取ります。`app/entry.ts` の `enter` はレート制限を適用し、パスに応じてクライアントかプロバイダを選びます。プロバイダの場合は、`app/index.ts` の Durable Object `Provider` が `app/provider/provider.ts` の `handle` を呼び出します。
2. `app/provider/provider.ts` は Wasm モジュールの `plan` を呼び出します。`plan` はハッシュを計算する文字列と読み取る行を返します。必要な場合の `plan` は、署名を検証するトークンとパスワードの照合に使うデータも返します。
3. `app/provider/provider.ts` は `plugins/crypto.ts` を使ってハッシュを計算し、乱数を生成して署名を検証します。
4. `app/provider/provider.ts` は1つのトランザクションの中で、`plugins/store.ts` を使って行を読み取り、Wasm モジュールの `decide` を呼び出します。`decide` は書き込みと結果を決めます。`app/provider/provider.ts` は同じトランザクションの中で、`plugins/store.ts` を使って書き込みを適用します。
5. 結果が署名を必要とする場合、`app/provider/provider.ts` は `plugins/crypto.ts` で署名を作って Wasm モジュールの `complete` に渡します。`complete` は応答を組み立てます。それ以外の場合は、`decide` の結果が応答です。

パスワードによるサインインでは、`app/provider/provider.ts` が `decide` を2回呼び出すことがあります。1回目の呼び出しは試行を数え、パスワードのハッシュの計算を求めます。`app/provider/provider.ts` は `plugins/durable-object.ts` の Durable Object に計算を依頼します。この Durable Object は `plugins/password.ts` を使います。2回目の `decide` は、パスワードが一致したかどうかを受け取ります。ハッシュの計算が失敗した場合、`app/provider/provider.ts` は `decide` を呼び出します。この呼び出しは、ユーザー名と送信元の組について数えた試行を取り消します。

## 依存の向き

`demo/worker/` の中の import は、次の2つの規則に従います。

- `plugins/` は `app/` と `generated/` を import しない。
- `generated/` を import するのは `app/index.ts` だけである。

`demo/check-layout.sh` は、ビルド時にこれらの規則を検査します。コードがどちらかの規則に違反すると、ビルドは失敗します。
