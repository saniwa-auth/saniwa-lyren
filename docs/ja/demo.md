# デモ

[English](../demo.md) | 日本語

## 概要

`demo/` のデモは、Cloudflare Workers で動く OpenID Provider とそれに接続するデモ用クライアントです。このデモは評価用です。本番の認証には使用できません。プロバイダの規則は `demo/lyren/` に手書きした Lyren です。ビルドはこれらのファイルを Wasm にコンパイルします。プロバイダは認可コードの発行と交換の判定と状態の更新に、`spec/` から生成した TypeScript を使います。使用済みのコードが再提示された場合のトークンの失効にも、プロバイダはこの TypeScript を使います。userinfo エンドポイントでアクセストークンを受理するかの判定にも、プロバイダはこの TypeScript を使います。認可リクエストの `client_id` と `redirect_uri` の確認にも、プロバイダはこの TypeScript を使います。

## 検証の範囲

認可コードの発行と交換では、デモは `generated/typescript/exchange.ts` の `rule` と `apply` でリクエストを判定して状態を更新します。使用済みのコードが再提示された場合のトークンの失効も、この2つの関数が判定します。Wasm モジュールは交換の規則を含みません。交換では、Wasm モジュールはトークンリクエストの形式の確認とクライアント認証の判定とセッションの確認を担当します。Wasm モジュールは `rule` の応答から HTTP の応答も組み立てます。デモは生成した Rust を使いません。

認可リクエストの場合、デモは `generated/typescript/exchange.ts` の `checkRequest` を使ってリクエストの `redirect_uri` へのリダイレクトの可否を判定します。Wasm モジュールがリクエストの `client_id` と `redirect_uri` を返し、手書きの TypeScript がこれらを登録値と文字列で比較します。Web アプリケーションには、規則がポート番号の違いを許可しません。そのためデモは `only_port_differs` を渡しません。デモは `judge_client` と `judge_uri` を使いません。そのためデモ用クライアントの登録は、規則で判定していません。理由は、規則が Web アプリケーションの `http` のリダイレクト URI を拒否することです。登録を規則で判定すると、`http://localhost` で動く開発環境が使えなくなります。

userinfo エンドポイントでは、デモは `generated/typescript/exchange.ts` の `judgeAccess` でアクセストークンを受理するかを判定します。`judgeAccess` がトークンを受理するのは、トークンが失効しておらず、現在時刻が有効期限より前で、トークンのセッションが継続中の場合だけです。`spec/` の規則は利用者を扱いません。そのため、トークンの利用者とセッションの利用者は、Wasm モジュールの手書きの Lyren が比較します。デモは `grantAccess` と `applyGrant` を使いません。トークンの有効期限の計算とトークンの行の書き込みは、引き続き手書きのコードが担当します。

生成した TypeScript と `spec/` の一致は、検査のスクリプトが確認します。この検査は [コード生成](code-generation.md) で説明します。検査が状態遷移の `rule` と `apply`、および関数 `judgeAccess` を `spec/` と比較する入力は、代表的な入力だけです。そのため検査は、すべての入力での一致を保証しません。`checkRequest` については、`codegen/cases.ts` が全入力を列挙しています。`scripts/check-codegen-rules.sh` はこの全入力で関数を `spec/` と比較します。詳しくは [制限](limitations.md) を参照してください。

`pnpm test` が実行する `codegen/exchange.test.ts` のテストは、交換に対する `rule` の結果を `checkClient`・`checkRedirect`・`checkVerifier`・`decide` の合成と比較します。テストが比較するのは、応答とイベントの種類です。テストは OAuth のバージョンやコードの使用の有無などの値の全1728通りを入力にします。`scripts/check-codegen.sh` はこの4つの関数を全入力で `spec/` と比較します。テストは `apply` が返す状態を比較せず、未発行のコードも扱いません。

Wasm に残る規則を `spec/` の証明と照合する検査はありません。この規則は認可リクエストの残りの検査・ログイン・同意・セッション・ID トークン・ログアウトなどを扱います。`app/` か `plugins/` で始まるパスは、`demo/worker/` からの相対パスです。生成した関数の前後で動く次の手書きのコードについても、`spec/` と照合する検査はありません。

- 生成した関数へのコード・時刻・新しいトークンの受け渡しと、書き込みの適用: `app/provider/provider.ts`・`app/provider/authorization-code.ts`・`plugins/authorization-code.ts`
- `rule` に渡す入力の組み立て: `app/provider/domain/issuance.ts`・`app/provider/domain/redemption.ts`・`app/provider/domain/code.ts`・`app/provider/domain/token.ts`
- `redirect_uri` と `code_verifier` の比較: `app/provider/domain/redemption.ts`
- 行からのコードとトークンの復元と行への変換: `app/provider/domain/code.ts`・`app/provider/domain/token.ts`・`app/provider/code-storage.ts`・`plugins/authorization-code.ts`
- 認可リクエストの `client_id` と `redirect_uri` を事実として取り出す処理: `demo/lyren/main.lyr`
- この事実と登録値の比較と、`checkRequest` の入力への変換: `app/provider/authorization-request.ts`・`app/provider/domain/authorization-request.ts`
- `decide` への `checkRequest` の結果の受け渡しと、結果による分岐: `app/provider/provider.ts`・`demo/lyren/authorize.lyr`
- デモ用クライアントに登録したアプリケーションの種類・OAuth のバージョン・クライアントの種別・コードとトークンの寿命: `app/provider/domain/registration.ts`
- 2か所に記録しているデモ用クライアントの識別子と `redirect_uri`: `demo/lyren/registry.lyr`・`app/provider/domain/registration.ts`
- クライアント認証の判定: `demo/lyren/main.lyr`
- セッションが終了したコードを拒否する条件: `demo/lyren/main.lyr` と `app/provider/domain/redemption.ts`
- `judgeAccess` を呼び出す関数への、userinfo のリクエストの行と時刻の受け渡し: `app/provider/provider.ts`・`app/provider/access-token.ts`
- アクセストークンの行とセッションの行から規則の状態への変換: `app/provider/domain/access.ts`・`app/provider/domain/token.ts`
- アクセストークンの利用者とセッションの利用者の比較: `demo/lyren/session.lyr`・`demo/lyren/grant.lyr`

TypeScript の契約の[適合テスト](plugin-verification.md#適合テスト)は、認可コードの保存を、選んだ入力について生成した規則と比較してテストします。このテストは、認可コードの保存を `spec/` と比較しません。

## デモの実行

デモには Node.js 24 以降と pnpm が必要です。ビルドには Lyren も必要です。Lyren は [証明の検査](../../README.ja.md#証明の検査) の手順でインストールします。`PATH` に `lyr` がある場合、ビルドはその `lyr` を使います。ない場合、ビルドは Docker で Lyren を実行し、Lyren のディレクトリを `LYREN_DIST` から読みます。

次のコマンドを `demo/` で実行します。

```sh
pnpm install --frozen-lockfile
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" pnpm build
pnpm dev
```

`pnpm dev` は、プロバイダとデモ用クライアントを `http://localhost:8787` で起動します。

`pnpm build` は、最後の手順で[保存のプラグインの検証](plugin-verification.md#実行記録)を実行します。検証は、現在のソースに対する実行記録を書きます。プラグイン、契約、認可コードのドメインのファイルを変更した場合は、`pnpm verify:plugin` を再実行してください。実行記録の対象の全ファイルは、`node scripts/verify-plugin.ts inputs` で確認できます。実行記録が古い間、`pnpm dev` はリクエストに応答せず、デプロイは失敗します。`pnpm verify:plugin` が新しい実行記録を書くと、実行中の `pnpm dev` は応答を再開します。wrangler は `demo/` で実行してください。`worker/wrangler.jsonc` の `build.command` のパスが、現在のディレクトリからの相対パスだからです。

ビルドの後、次のコマンドでデモを検査できます。

- `pnpm typecheck`: 型チェック
- `pnpm test`: Node.js 上のテスト
- `pnpm test:workerd`: workerd 上のテスト
- `pnpm check:deploy`: デプロイ設定の検査。デプロイは実行しない

## `demo/worker/` の構成

デモの生成されたコードは、`demo/worker/generated/` とリポジトリのルートの `generated/typescript/` の2か所にあります。

```
demo/worker/
├── generated/                        ビルドの出力
├── plugins/                          保存と暗号を扱う手書きの TypeScript
├── app/                              それ以外の手書きの TypeScript
│   ├── index.ts                      入口
│   ├── provider/                     Wasm の呼び出し、認可リクエスト、コードの発行と交換、userinfo
│   │   ├── access-token.ts           アクセストークンの判定
│   │   ├── authorization-code.ts     保存の契約への判定の受け渡し
│   │   ├── authorization-request.ts  client_id と redirect_uri の確認
│   │   ├── code-storage.ts           コードと行の変換
│   │   └── domain/                   認可リクエスト・発行・交換・アクセスの判定と状態の更新
│   └── client/                       デモ用クライアント
├── public/                           静的ファイル
├── cloudflare.d.ts                   型宣言
└── wrangler.jsonc                    Cloudflare Workers の設定
```

### 生成されたコード

`demo/worker/generated/` にあるのはビルドの出力です。`demo/build.sh` は `demo/lyren/*.lyr` からこのディレクトリに `idp.wasm` と `idp.abi.json` を作ります。`demo/scripts/verify-plugin.ts` は、同じディレクトリに実行記録 `code-storage.verification.json` を書きます。これらのファイルは Git で管理しません。手で編集しないでください。規則を変える場合は、`demo/lyren/` を編集して `demo/` で `pnpm build` を実行します。

リポジトリのルートの `generated/typescript/` には、`spec/` から生成した TypeScript の `exchange.ts` があります。このファイルは Git で管理します。手で編集しないでください。再生成の方法は [TypeScript のコード生成](code-generation-typescript.md) で説明します。

### `plugins/`

Wasm モジュールは import を持ちません。そのためモジュールは、保存・乱数の生成・暗号処理・現在時刻の取得を自分では実行できません。`plugins/` の手書きの TypeScript は、このうち保存と暗号に関わる処理を引き受けます。現在時刻は `app/` がモジュールに渡します。

- `store.ts`: 行の読み書き・行数の上限・古い行の削除
- `crypto.ts`: 乱数・ハッシュ・署名と検証
- `keys.ts`: 署名鍵と秘密の値の生成と保存
- `password.ts`: パスワードのハッシュ化
- `durable-object.ts`: Durable Object の SQLite を使う保存の実装と、パスワードのハッシュ化を担う Durable Object
- `authorization-code.ts`: 認可コードとトークンを保存するプラグイン

[TypeScript の契約](plugin-verification.md#typescript-の契約)の適合テストは、`authorization-code.ts` による認可コードの保存をテストします。このテストは、ログインやセッションなどのほかの保存と、暗号の処理を対象にしません。`plugins/` のコードと [プラグインの検証](plugin-verification.md) の Lyren のモデルとの対応を確認する検査はありません。

### `app/`

`app/` には、`plugins/` 以外の手書きの TypeScript があります。

- `index.ts`: `demo/worker/generated/` の Wasm とプラグインを接続する入口。認可コードの保存のプラグインは、実行記録と合わせて接続する
- `provider/`: Wasm を呼び出し、プラグインに処理を渡す
- `provider/access-token.ts`: アクセストークンの行とセッションの行を `domain/access.ts` に渡して応答の種類を返す。読み取れないトークンの行には `invalid_token` を返す
- `provider/authorization-code.ts`: 発行と交換の判定を保存の契約に渡す。発行の判定は、Wasm が返す `issue` の値を使う。交換の判定は、トークンの行を読み取る
- `provider/authorization-request.ts`: `plan` が `authorization` として返す事実と issuer を `domain/authorization-request.ts` に渡し、`checkRequest` の結果を返す。読み取れない事実にはエラーを投げる
- `provider/code-storage.ts`: コードやトークンと行を変換し、`plugins/authorization-code.ts` から保存のプラグインを作る
- `provider/domain/`: 認可リクエストの確認・コードの発行と交換の判定・状態の更新・アクセストークンを受理するかの判定を担当する
  - `rules.ts`: 生成した TypeScript を再 export する
  - `authorization-request.ts`: 認可リクエストの事実を読み取って登録値と比較し、`checkRequest` を呼び出す
  - `access.ts`: アクセストークンの行とセッションの行を規則の状態に変換して `judgeAccess` を呼び出す
  - `issuance.ts`: `issue` の値を検証し、`rule` と `apply` を呼び出す
  - `redemption.ts`: 交換の事実を検証して `redirect_uri` と `code_verifier` を比較する。`rule` と `apply` を呼び出し、セッションが終了したコードを拒否する
  - `registration.ts`: デモ用クライアントの識別子・アプリケーションの種類・リダイレクト URI・OAuth のバージョン・クライアントの種類と、コードとトークンの寿命を定義する
  - `code.ts`: 行からコードを復元して `rule` に渡す状態を組み立てる。コードを行に変換する
  - `token.ts`: 行からトークンを復元して `rule` と `judgeAccess` に渡す状態に加える。トークンを行に変換する
  - `brand.ts`: 値の型と値を検証する関数を定義する
- `client/`: ブラウザではなくサーバーで動くデモ用クライアント
- ほかのファイル: 画面・cookie・言語などの共通の処理

### `public/` とその他のファイル

`public/` には、CSS や画像などの静的ファイルがあります。`cloudflare.d.ts` は Cloudflare Workers の型と `demo/worker/generated/` のファイルの型を宣言します。`wrangler.jsonc` は Cloudflare Workers の設定です。

### `demo/verification/` と `demo/scripts/`

この2つのディレクトリは `demo/worker/` の外にあり、保存のプラグインを検証するコードを含みます。

- `verification/worker.ts`: Durable Object の中で適合テストを実行する Worker
- `verification/subject.ts`: 適合テストとプラグインの接続
- `verification/wrangler.jsonc`: この Worker の設定
- `scripts/verify-plugin.ts`: 実行記録の書き込みと、実行記録とソースの照合
- `scripts/check-plugin-mutations.sh`: パッチで加えた誤りを適合テストが検出することの確認
- `scripts/conform-on-node.ts`: `node:sqlite` での適合テストの実行

## プロバイダがリクエストを処理する流れ

1. `app/index.ts` がリクエストを受け取ります。`app/entry.ts` の `enter` はレート制限を適用し、パスに応じてクライアントかプロバイダを選びます。プロバイダの場合は、`app/index.ts` の Durable Object `Provider` が `app/provider/provider.ts` の `handle` を呼び出します。
2. `app/provider/provider.ts` は Wasm モジュールの `plan` を呼び出します。`plan` はハッシュを計算する文字列と読み取る行を返します。必要な場合の `plan` は、署名を検証するトークンとパスワードの照合に使うデータも返します。認可リクエストの場合の `plan` は、`client_id` と `redirect_uri` の事実も `authorization` として返します。各事実は、欠落・重複・送信された値のどれかです。値が空のパラメーターが1回だけ送られた場合は、欠落として扱います。`app/provider/provider.ts` は `authorization` を `app/provider/authorization-request.ts` に渡して `checkRequest` の結果を受け取ります。
3. `app/provider/provider.ts` は `plugins/crypto.ts` を使ってハッシュを計算し、乱数を生成して署名を検証します。
4. `app/provider/provider.ts` は1つのトランザクションの中で、`plugins/store.ts` を使って行を読み取り、Wasm モジュールの `decide` を呼び出します。`decide` は書き込みと結果を決めます。`app/provider/provider.ts` は同じトランザクションの中で、`plugins/store.ts` を使って書き込みを適用します。認可コードの交換では、後で説明するとおり TypeScript が書き込みを決めます。userinfo エンドポイントでは、後で説明するとおり TypeScript がアクセストークンを受理するかを判定します。認可リクエストの場合、`decide` は `checkRequest` の結果を `request_check` として受け取ります。`demo/lyren/authorize.lyr` は、`client_refused` と `redirect_refused` には拒否の画面を返します。`may_redirect` の場合は、続きの処理に進みます。`request_check` がない場合と未知の値の場合は、ステータス 500 を返します。
5. 結果が署名を必要とする場合、`app/provider/provider.ts` は `plugins/crypto.ts` で署名を作って Wasm モジュールの `complete` に渡します。`complete` は応答を組み立てます。それ以外の場合は、`decide` の結果が応答です。

コードを発行する場合、Wasm の `decide` は発行に必要な値を `issue` として返します。`app/provider/provider.ts` は同じトランザクションの中で、`issue` を `app/provider/authorization-code.ts` に渡します。このファイルは保存の契約の `issue` を呼び出します。契約はプラグインでコードを読み取り、結果を判定に渡します。判定は `app/provider/domain/issuance.ts` を通じて生成コードの `rule` と `apply` を呼び出します。その後、契約はプラグインでコードの行を保存します。プラグインは、`app/provider/provider.ts` が `decide` の書き込みを適用する前にコードの行を書きます。

`rule` が発行を拒否した場合と `issue` を読み取れない場合、`app/provider/provider.ts` はトランザクション全体を取り消してステータス 500 を返します。

認可コードを交換する場合、`app/provider/provider.ts` は Wasm の `decide` を2回呼び出します。トークンリクエストの形式の誤りかクライアントの認証情報の欠落があると、1回目の呼び出しがエラーの応答を返して処理は終わります。それ以外の場合は、次の手順を1つのトランザクションの中で実行します。

1. 1回目の `decide` は、判定に必要な事実を `exchange` として返します。事実はクライアント ID・クライアント認証の結果・`redirect_uri`・`code_verifier` のハッシュ・コードのサインインのセッションが有効かどうかです。
2. `app/provider/provider.ts` は事実を `app/provider/authorization-code.ts` に渡します。このファイルは保存の契約の `exchange` を呼び出します。契約はプラグインでコードを読み取り、結果を判定に渡します。判定はトークンの行を読み取り、`app/provider/domain/redemption.ts` を通じて `rule` と `apply` を呼び出します。
3. 契約は、判定の結果をプラグインで書き込みます。交換を受け付けた場合、プラグインはコードとトークンの行を書きます。トークンを失効させる拒否の場合、プラグインは失効を書きます。Lyren のモジュールが応答を作れない場合も、デモはこの失効を commit してからステータス 500 を返します。
4. `app/provider/authorization-code.ts` は、応答の種類とトークンの有効期限を `ruled` として返します。2回目の `decide` は `ruled` を受け取って応答を組み立てます。

このトランザクションの中でほかのエラーが発生した場合、`app/provider/provider.ts` はトランザクション全体を取り消します。そのため、未使用だったコードは未使用のまま残ります。成功の応答には署名が必要です。`app/provider/provider.ts` はトランザクションの確定後に署名を作ります。そのため署名が失敗した場合、コードは使用済みのままです。

userinfo エンドポイントへのリクエストに Bearer トークンがない場合、1回目の `decide` がステータス 401 の応答を返して処理は終わります。それ以外の場合、`app/provider/provider.ts` は Wasm の `decide` を2回呼び出し、次の手順を1つのトランザクションの中で実行します。

1. 1回目の `decide` は、結果として `access` を返します。この結果はホストに判定を求めます。
2. `app/provider/provider.ts` はトークンの行とセッションの行と現在時刻を `app/provider/access-token.ts` の `accessTokenReply` に渡します。`accessTokenReply` はこれらを `app/provider/domain/access.ts` の `acceptToken` に渡します。`acceptToken` は行を規則の状態に変換して `judgeAccess` を呼び出します。
3. 2回目の `decide` は判定を `ruled` として受け取ります。Wasm はトークンの利用者とセッションの利用者を比較して応答を組み立てます。

`judgeAccess` がトークンを受理し、2つの利用者が一致する場合だけ、応答はステータス 200 になり、利用者の識別子を `sub` に含みます。それ以外の場合の応答はステータス 401 です。規則はセッションを必須とするため、プロバイダはセッションを記録していないトークンの行にもステータス 401 を返します。セッションがない行は2種類だけです。1つはセッションを記録しなかった版のデモが保存した行です。もう1つは、その版が保存した認可コードを交換して作った行です。

パスワードによるサインインでは、`app/provider/provider.ts` が `decide` を2回呼び出すことがあります。1回目の呼び出しは試行を数え、パスワードのハッシュの計算を求めます。`app/provider/provider.ts` は `plugins/durable-object.ts` の Durable Object に計算を依頼します。この Durable Object は `plugins/password.ts` を使います。2回目の `decide` は、パスワードが一致したかどうかを受け取ります。ハッシュの計算が失敗した場合、`app/provider/provider.ts` は `decide` を呼び出します。この呼び出しは、ユーザー名と送信元の組について数えた試行を取り消します。

## 依存の向き

`demo/worker/` のコードの import は、次の4つの規則に従います。

- `demo/worker/generated/` を import するのは `app/index.ts` だけである。
- リポジトリのルートの `generated/typescript/` を import するのは `app/provider/domain/rules.ts` だけである。
- `plugins/` は `app/` も2つの生成コードのディレクトリも import しない。
- どのファイルも、リポジトリのルートの `plugins/typescript/contract/development.ts` を import しない。

`demo/check-layout.sh` は、ビルド時にこれらの規則を検査します。コードがいずれかの規則に違反すると、ビルドは失敗します。

`plugins/authorization-code.ts` と `app/` のファイルは、リポジトリのルートの `plugins/typescript/contract/` から保存の契約を import します。
