# デモ

[English](../demo.md) | 日本語

## 概要

`demo/` のデモは、Cloudflare Workers で動く OpenID Provider とそれに接続するデモ用クライアントです。このデモは評価用です。本番の認証には使用できません。プロバイダの規則は `demo/lyren/` に手書きした Lyren です。ビルドはこれらのファイルを Wasm にコンパイルします。プロバイダは認可コードの発行と交換の判定と状態の更新に、`spec/` から生成した TypeScript を使います。使用済みのコードが再提示された場合のトークンの失効にも、プロバイダはこの TypeScript を使います。userinfo エンドポイントでアクセストークンを受理するかの判定にも、プロバイダはこの TypeScript を使います。

## 検証の範囲

認可コードの発行と交換では、デモは `generated/typescript/exchange.ts` の `rule` と `apply` でリクエストを判定して状態を更新します。使用済みのコードが再提示された場合のトークンの失効も、この2つの関数が判定します。Wasm モジュールは交換の規則を含みません。交換では、Wasm モジュールはトークンリクエストの形式の確認とクライアント認証の判定とセッションの確認を担当します。Wasm モジュールは `rule` の応答から HTTP の応答も組み立てます。デモは生成した Rust を使いません。

userinfo エンドポイントでは、デモは `generated/typescript/exchange.ts` の `judgeAccess` でアクセストークンを受理するかを判定します。`judgeAccess` がトークンを受理するのは、トークンが失効しておらず、現在時刻が有効期限より前で、トークンのセッションが継続中の場合だけです。`spec/` の規則は利用者を扱いません。そのため、トークンの利用者とセッションの利用者は、Wasm モジュールの手書きの Lyren が比較します。デモは `grantAccess` と `applyGrant` を使いません。トークンの有効期限の計算とトークンの行の書き込みは、引き続き手書きのコードが担当します。

生成した TypeScript と `spec/` の一致は、検査のスクリプトが確認します。この検査は [コード生成](code-generation.md) で説明します。検査が状態遷移の `rule` と `apply`、および関数 `judgeAccess` を `spec/` と比較する入力は、代表的な入力だけです。そのため検査は、すべての入力での一致を保証しません。詳しくは [制限](limitations.md) を参照してください。

`pnpm test` が実行する `codegen/exchange.test.ts` のテストは、交換に対する `rule` の結果を `checkClient`・`checkRedirect`・`checkVerifier`・`decide` の合成と比較します。テストが比較するのは、応答とイベントの種類です。テストは OAuth のバージョンやコードの使用の有無などの値の全1728通りを入力にします。`scripts/check-codegen.sh` はこの4つの関数を全入力で `spec/` と比較します。テストは `apply` が返す状態を比較せず、未発行のコードも扱いません。

Wasm に残る規則を `spec/` の証明と照合する検査はありません。この規則は認可リクエスト・ログイン・同意・セッション・ID トークン・ログアウトなどを扱います。`app/` で始まるパスは、`demo/worker/` からの相対パスです。生成した関数の前後で動く次の手書きのコードについても、`spec/` と照合する検査はありません。

- 生成した関数へのコード・時刻・新しいトークンの受け渡しと、書き込みの適用: `app/provider/provider.ts`
- `rule` に渡す入力の組み立て: `app/provider/domain/issuance.ts`・`app/provider/domain/redemption.ts`・`app/provider/domain/code.ts`・`app/provider/domain/token.ts`
- `redirect_uri` と `code_verifier` の比較: `app/provider/domain/redemption.ts`
- 行からのコードとトークンの復元と行への変換: `app/provider/domain/code.ts`・`app/provider/domain/token.ts`・`app/provider/authorization-code.ts`
- デモ用クライアントに登録した OAuth のバージョン・クライアントの種別・コードとトークンの寿命: `app/provider/domain/registration.ts`
- デモ用クライアントの識別子と `redirect_uri`: `demo/lyren/registry.lyr`
- クライアント認証の判定: `demo/lyren/main.lyr`
- セッションが終了したコードを拒否する条件: `demo/lyren/main.lyr` と `app/provider/domain/redemption.ts`
- `judgeAccess` を呼び出す関数への、userinfo のリクエストの行と時刻の受け渡し: `app/provider/provider.ts`・`app/provider/access-token.ts`
- アクセストークンの行とセッションの行から規則の状態への変換: `app/provider/domain/access.ts`・`app/provider/domain/token.ts`
- アクセストークンの利用者とセッションの利用者の比較: `demo/lyren/session.lyr`・`demo/lyren/grant.lyr`

## デモの実行

デモには Node.js 24 以降と pnpm が必要です。ビルドには Lyren も必要です。Lyren は [証明の検査](../../README.ja.md#証明の検査) の手順でインストールします。`PATH` に `lyr` がある場合、ビルドはその `lyr` を使います。ない場合、ビルドは Docker で Lyren を実行し、Lyren のディレクトリを `LYREN_DIST` から読みます。

次のコマンドを `demo/` で実行します。

```sh
pnpm install --frozen-lockfile
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" pnpm build
pnpm dev
```

`pnpm dev` は、プロバイダとデモ用クライアントを `http://localhost:8787` で起動します。

ビルドの後、次のコマンドでデモを検査できます。

- `pnpm typecheck`: 型チェック
- `pnpm test`: Node.js 上のテスト
- `pnpm test:workerd`: workerd 上のテスト
- `pnpm check:deploy`: デプロイ設定の検査。デプロイは実行しない

## `demo/worker/` の構成

デモの生成されたコードは、`demo/worker/generated/` とリポジトリのルートの `generated/typescript/` の2か所にあります。

```
demo/worker/
├── generated/                     ビルドの出力
├── plugins/                       保存と暗号を扱う手書きの TypeScript
├── app/                           それ以外の手書きの TypeScript
│   ├── index.ts                   入口
│   ├── provider/                  Wasm の呼び出し、コードの発行と交換、userinfo
│   │   ├── access-token.ts        アクセストークンの判定
│   │   ├── authorization-code.ts  コードとトークンの書き込みの作成
│   │   └── domain/                発行・交換・アクセスの判定と状態の更新
│   └── client/                    デモ用クライアント
├── public/                        静的ファイル
├── cloudflare.d.ts                型宣言
└── wrangler.jsonc                 Cloudflare Workers の設定
```

### 生成されたコード

`demo/worker/generated/` にあるのはビルドの出力です。`demo/build.sh` は `demo/lyren/*.lyr` からこのディレクトリに `idp.wasm` と `idp.abi.json` を作ります。これらのファイルは Git で管理しません。手で編集しないでください。規則を変える場合は、`demo/lyren/` を編集して `demo/` で `pnpm build` を実行します。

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
- `provider/access-token.ts`: アクセストークンの行とセッションの行を `domain/access.ts` に渡して応答の種類を返す。読み取れないトークンの行には `invalid_token` を返す
- `provider/authorization-code.ts`: Wasm が返す `issue` の値からコードの行の書き込みを作る。交換ではコードとトークンの行を読み取り、その行の書き込みを作る
- `provider/domain/`: コードの発行と交換を判定して状態を更新し、アクセストークンを受理するかを判定する
  - `rules.ts`: 生成した TypeScript を再 export する
  - `access.ts`: アクセストークンの行とセッションの行を規則の状態に変換して `judgeAccess` を呼び出す
  - `issuance.ts`: `issue` の値を検証し、`rule` と `apply` を呼び出す
  - `redemption.ts`: 交換の事実を検証して `redirect_uri` と `code_verifier` を比較する。`rule` と `apply` を呼び出し、セッションが終了したコードを拒否する
  - `registration.ts`: デモ用クライアントの OAuth のバージョン・クライアントの種類・コードとトークンの寿命を定義する
  - `code.ts`: 行からコードを復元して `rule` に渡す状態を組み立てる。コードを行に変換する
  - `token.ts`: 行からトークンを復元して `rule` と `judgeAccess` に渡す状態に加える。トークンを行に変換する
  - `brand.ts`: 値の型と値を検証する関数を定義する
- `client/`: ブラウザではなくサーバーで動くデモ用クライアント
- ほかのファイル: 画面・cookie・言語などの共通の処理

### `public/` とその他のファイル

`public/` には、CSS や画像などの静的ファイルがあります。`cloudflare.d.ts` は Cloudflare Workers の型と `demo/worker/generated/` のファイルの型を宣言します。`wrangler.jsonc` は Cloudflare Workers の設定です。

## プロバイダがリクエストを処理する流れ

1. `app/index.ts` がリクエストを受け取ります。`app/entry.ts` の `enter` はレート制限を適用し、パスに応じてクライアントかプロバイダを選びます。プロバイダの場合は、`app/index.ts` の Durable Object `Provider` が `app/provider/provider.ts` の `handle` を呼び出します。
2. `app/provider/provider.ts` は Wasm モジュールの `plan` を呼び出します。`plan` はハッシュを計算する文字列と読み取る行を返します。必要な場合の `plan` は、署名を検証するトークンとパスワードの照合に使うデータも返します。
3. `app/provider/provider.ts` は `plugins/crypto.ts` を使ってハッシュを計算し、乱数を生成して署名を検証します。
4. `app/provider/provider.ts` は1つのトランザクションの中で、`plugins/store.ts` を使って行を読み取り、Wasm モジュールの `decide` を呼び出します。`decide` は書き込みと結果を決めます。`app/provider/provider.ts` は同じトランザクションの中で、`plugins/store.ts` を使って書き込みを適用します。認可コードの交換では、後で説明するとおり TypeScript が書き込みを決めます。userinfo エンドポイントでは、後で説明するとおり TypeScript がアクセストークンを受理するかを判定します。
5. 結果が署名を必要とする場合、`app/provider/provider.ts` は `plugins/crypto.ts` で署名を作って Wasm モジュールの `complete` に渡します。`complete` は応答を組み立てます。それ以外の場合は、`decide` の結果が応答です。

コードを発行する場合、Wasm の `decide` は発行に必要な値を `issue` として返します。`app/provider/provider.ts` は同じトランザクションの中で、`issue` を `app/provider/authorization-code.ts` に渡します。このファイルは `app/provider/domain/issuance.ts` を通じて生成コードの `rule` と `apply` を呼び出し、コードの行の書き込みを作ります。`app/provider/provider.ts` はコードの行を `decide` の書き込みより前に書きます。

`rule` が発行を拒否した場合と `issue` を読み取れない場合、`app/provider/provider.ts` はトランザクション全体を取り消してステータス 500 を返します。

認可コードを交換する場合、`app/provider/provider.ts` は Wasm の `decide` を2回呼び出します。トークンリクエストの形式の誤りかクライアントの認証情報の欠落があると、1回目の呼び出しがエラーの応答を返して処理は終わります。それ以外の場合は、次の手順を1つのトランザクションの中で実行します。

1. 1回目の `decide` は、判定に必要な事実を `exchange` として返します。事実はクライアント ID・クライアント認証の結果・`redirect_uri`・`code_verifier` のハッシュ・コードのサインインのセッションが有効かどうかです。
2. `app/provider/provider.ts` は事実を `app/provider/authorization-code.ts` に渡します。このファイルはコードとトークンの行を読み取り、`app/provider/domain/redemption.ts` を通じて `rule` と `apply` を呼び出します。このファイルは応答の種類とトークンの有効期限を `ruled` として返し、行の書き込みも返します。
3. 2回目の `decide` は `ruled` を受け取って応答を組み立てます。
4. `app/provider/provider.ts` は TypeScript が作った書き込みを適用します。拒否の場合も、トークンの失効のような書き込みがあります。

このトランザクションの中でエラーが発生した場合、`app/provider/provider.ts` はトランザクション全体を取り消します。そのため、未使用だったコードは未使用のまま残ります。成功の応答には署名が必要です。`app/provider/provider.ts` はトランザクションの確定後に署名を作ります。そのため署名が失敗した場合、コードは使用済みのままです。

userinfo エンドポイントへのリクエストに Bearer トークンがない場合、1回目の `decide` がステータス 401 の応答を返して処理は終わります。それ以外の場合、`app/provider/provider.ts` は Wasm の `decide` を2回呼び出し、次の手順を1つのトランザクションの中で実行します。

1. 1回目の `decide` は、結果として `access` を返します。この結果はホストに判定を求めます。
2. `app/provider/provider.ts` はトークンの行とセッションの行と現在時刻を `app/provider/access-token.ts` の `accessTokenReply` に渡します。`accessTokenReply` はこれらを `app/provider/domain/access.ts` の `acceptToken` に渡します。`acceptToken` は行を規則の状態に変換して `judgeAccess` を呼び出します。
3. 2回目の `decide` は判定を `ruled` として受け取ります。Wasm はトークンの利用者とセッションの利用者を比較して応答を組み立てます。

`judgeAccess` がトークンを受理し、2つの利用者が一致する場合だけ、応答はステータス 200 になり、利用者の識別子を `sub` に含みます。それ以外の場合の応答はステータス 401 です。規則はセッションを必須とするため、プロバイダはセッションを記録していないトークンの行にもステータス 401 を返します。セッションがない行は2種類だけです。1つはセッションを記録しなかった版のデモが保存した行です。もう1つは、その版が保存した認可コードを交換して作った行です。

パスワードによるサインインでは、`app/provider/provider.ts` が `decide` を2回呼び出すことがあります。1回目の呼び出しは試行を数え、パスワードのハッシュの計算を求めます。`app/provider/provider.ts` は `plugins/durable-object.ts` の Durable Object に計算を依頼します。この Durable Object は `plugins/password.ts` を使います。2回目の `decide` は、パスワードが一致したかどうかを受け取ります。ハッシュの計算が失敗した場合、`app/provider/provider.ts` は `decide` を呼び出します。この呼び出しは、ユーザー名と送信元の組について数えた試行を取り消します。

## 依存の向き

`demo/worker/` のコードの import は、次の3つの規則に従います。

- `demo/worker/generated/` を import するのは `app/index.ts` だけである。
- リポジトリのルートの `generated/typescript/` を import するのは `app/provider/domain/rules.ts` だけである。
- `plugins/` は `app/` も2つの生成コードのディレクトリも import しない。

`demo/check-layout.sh` は、ビルド時にこれらの規則を検査します。コードがいずれかの規則に違反すると、ビルドは失敗します。
