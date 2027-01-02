# デモ

[English](../demo.md) | 日本語

## 概要

`demo/` のデモは、Cloudflare Workers で動く OpenID Provider とそれに接続するデモ用クライアントです。このデモは評価用です。本番の認証には使用できません。

プロバイダは、`spec/` から生成した TypeScript を手書きの Lyren と手書きの TypeScript に組み合わせています。生成した TypeScript は、認可リクエスト・サインイン・同意・サインアウト・サインインの試行回数の制限・認可コードの発行と交換・アクセストークンの受理を判定します。生成した TypeScript は、Discovery のサーバーメタデータで公開する機能も決定します。手書きのコードは、リクエストの構文の検査・パスワードの照合・画面の組み立てを担当します。ビルドは `demo/lyren/` の手書きの Lyren を Wasm にコンパイルします。

## 検証の範囲

デモは `generated/typescript/exchange.ts` の次の関数を使います。

- `checkRequest`: 認可リクエストの `redirect_uri` へのリダイレクトの可否の判定
- `readPrompt`: `prompt` の値の解釈
- `loginRule` と `applyLogin`: コマンド `request_login`・`answer_consent`・`sign_in` による認可リクエスト・同意の回答・サインインの判定と状態の更新
- `standingOf`: サインインが開いたセッションが終了済みか存在しないかの判定。`Login.gate` はこの判定を使って、そのサインインを受け付けるかを決める
- `logoutRule`: コマンド `request_logout`・`answer_logout` によるサインアウトの要求と確認画面への回答の判定。終了するセッションと保存するサインアウトも決める
- `attemptRule` と `applyAttempt`: コマンド `reserve_attempt`・`clear_failures`・`return_attempt` によるサインインの試行の受付の判定と、回数の更新
- `issueNoted` と `applyNoted`: 認可コードの発行の判定と状態の更新。状態はコードの `nonce` を含む
- `respond` と `applyResponse`: コードの交換の判定、ID トークンのクレームの決定、状態の更新。使用済みのコードが再提示された場合のトークンの失効も判定する
- `presenceAt`: Cookie が継続中のセッションを証明するかの判定。確認画面への回答を拒否する画面に、`/logout` へのリンクを表示するかを決める
- `answerUserinfo`: UserInfo の応答の決定。アクセストークンの判定には `judgeBearer` の判定を使う
- `metadataOf`: Discovery のサーバーメタデータで公開する機能の決定

`loginRule` は、保存するセッション・終了するセッション・コードの対応も決めます。コードの対応は、コードのクライアント・利用者・セッション・サインインの時刻の記録です。

`respond` は `exchangeForUser` の判定を使います。`exchangeForUser` は `rule` と同じ判定を行います。そのうえで次の条件をすべて満たす交換だけを受け付けます。

- コードに対応があり、クライアントが対応と一致する。
- 対応のセッションが継続中で、対応の利用者のものである。

`respond` はクレーム `sub`・`aud`・`nonce`・`iat`・`exp`・`auth_time`・`sid` を決定します。デモは、アクセストークンの有効期限を ID トークンの有効期限として渡し、トークンの有効期間を最長の有効期間として渡します。`iss` の設定と ID トークンの署名は、手書きのコードが担当します。

`answerUserinfo` は、`judgeBearer` がアクセストークンを受理する場合だけ、トークンの利用者を返します。`judgeBearer` は、次の条件をすべて満たすアクセストークンだけを受理します。

- トークンが失効しておらず、現在時刻が有効期限より前である。
- トークンの行がコードとセッションを記録し、そのコードに対応がある。
- トークンのクライアントとセッションが対応と一致する。
- セッションが継続中で、対応の利用者のものである。

デモは `grantAccess` と `applyGrant` を使いません。トークンの有効期限の計算とトークンの行の書き込みは、手書きのコードが担当します。デモは `loginRule` のコマンド `sign_out` を使いません。デモは `applyLogout` も使いません。代わりに `demo/worker/app/provider/domain/logout.ts` が `logoutRule` の結果を行に変換します。デモは生成した Rust を使いません。

次の処理も手書きです。

- リクエストの構文の検査
- フォームと Cookie の解析
- `id_token_hint` の署名の検証、トークンの解析、発行者・鍵・アルゴリズムの比較。`/logout` では、トークンを信頼するかを `logoutRule` が判断する。認可リクエストの `id_token_hint` は、引き続き手書きの Lyren が `demo/lyren/hint.lyr` の `read` で判断する
- クライアント認証
- パスワードの照合
- 画面とヘッダーの組み立て
- ID トークンの `iss` の設定・JSON の作成・署名
- `metadataOf` の2つの入力の決定
- `metadataOf` の結果から JSON の値への変換と、Discovery の応答への `issuer`・各 URL・その他の値の追加

認可リクエストの場合、デモは `generated/typescript/exchange.ts` の `checkRequest` を使ってリクエストの `redirect_uri` へのリダイレクトの可否を判定します。Wasm モジュールがリクエストの `client_id` と `redirect_uri` を返し、手書きの TypeScript がこれらを登録値と文字列で比較します。Web アプリケーションには、規則がポート番号の違いを許可しません。そのためデモは `only_port_differs` を渡しません。デモは `judge_client` と `judge_uri` を使いません。そのためデモ用クライアントの登録は、規則で判定していません。理由は、規則が Web アプリケーションの `http` のリダイレクト URI を拒否することです。登録を規則で判定すると、`http://localhost` で動く開発環境が使えなくなります。

生成した TypeScript と `spec/` の一致は、検査のスクリプトが確認します。この検査は [コード生成](code-generation.md) で説明します。検査が `loginRule`・`applyLogin`・`standingOf`・`logoutRule`・`attemptRule`・`applyAttempt`・`presenceAt`・`issueNoted`・`applyNoted`・`respond`・`applyResponse`・`judgeBearer`・`answerUserinfo` を `spec/` と比較する入力は、代表的な入力だけです。そのため検査は、すべての入力での一致を保証しません。`checkRequest` については、`codegen/cases.ts` が全入力を列挙しています。`scripts/check-codegen-rules.sh` はこの全入力で関数を `spec/` と比較します。`readPrompt` の4つの引数はそれぞれ2値なので、このスクリプトは全16通りの入力で関数を比較します。`metadataOf` の2つの引数もそれぞれ2値なので、このスクリプトは全4通りの入力で関数を比較します。詳しくは [制限](limitations.md) を参照してください。

`pnpm test` が実行する `codegen/exchange.test.ts` のテストは、交換に対する `rule` の結果を `checkClient`・`checkRedirect`・`checkVerifier`・`decide` の合成と比較します。テストが比較するのは、応答とイベントの種類です。テストは OAuth のバージョンやコードの使用の有無などの値の全1728通りを入力にします。`scripts/check-codegen.sh` はこの4つの関数を全入力で `spec/` と比較します。テストは `apply` が返す状態を比較せず、未発行のコードも扱いません。

手書きの Lyren を `spec/` の証明と照合する検査はありません。`app/` か `plugins/` で始まるパスは、`demo/worker/` からの相対パスです。生成した関数の前後で動く次の手書きのコードについても、`spec/` と照合する検査はありません。

- 生成した関数へのコード・時刻・新しいトークンの受け渡しと、書き込みの適用: `app/provider/provider.ts`・`app/provider/authorization-code.ts`・`plugins/authorization-code.ts`
- `issueNoted` と `respond` に渡す入力の組み立て: `app/provider/domain/issuance.ts`・`app/provider/domain/redemption.ts`・`app/provider/domain/code.ts`・`app/provider/domain/token.ts`・`app/provider/domain/session.ts`・`app/provider/domain/login-rule.ts`
- `redirect_uri` と `code_verifier` の比較: `app/provider/domain/redemption.ts`
- `respond` が返すクレームから ID トークンのクレームへの変換: `app/provider/domain/id-token.ts`・`app/provider/authorization-code.ts`・`demo/lyren/main.lyr`・`demo/lyren/rows.lyr`
- 行からのコードとトークンの復元と行への変換: `app/provider/domain/code.ts`・`app/provider/domain/token.ts`・`app/provider/code-storage.ts`・`plugins/authorization-code.ts`
- 認可リクエストの `client_id` と `redirect_uri` を事実として取り出す処理: `demo/lyren/main.lyr`
- この事実と登録値の比較と、`checkRequest` の入力への変換: `app/provider/authorization-request.ts`・`app/provider/domain/authorization-request.ts`
- `decide` への `checkRequest` の結果の受け渡しと、結果による分岐: `app/provider/provider.ts`・`demo/lyren/authorize.lyr`
- デモ用クライアントに登録したアプリケーションの種類・OAuth のバージョン・クライアントの種別・コードとトークンの寿命: `app/provider/domain/registration.ts`
- 2か所に記録しているデモ用クライアントの識別子と `redirect_uri`: `demo/lyren/registry.lyr`・`app/provider/domain/registration.ts`
- クライアント認証の判定: `demo/lyren/main.lyr`
- `readPrompt` と `loginRule` に渡す事実のリクエストからの取り出し: `demo/lyren/authorize.lyr`・`demo/lyren/signin.lyr`
- パスワードの照合と、サインインする利用者の決定: `demo/lyren/signin.lyr`
- パスワードのハッシュの計算前に行う、サインイン画面が有効かの確認: `app/provider/domain/login.ts`・`app/provider/domain/sign-in.ts`・`app/provider/domain/login-rule.ts`・`app/provider/login-flow.ts`
- 送信元と、送信元とユーザー名の組を識別する文字列の決定: `demo/lyren/signin.lyr`
- サインインの試行の上限と期間、行と `attemptRule` の入力と結果の変換: `app/provider/domain/attempts.ts`
- 回数の行の読み取りと、ステータス 429 の応答の組み立て: `app/provider/login-flow.ts`・`app/provider/provider.ts`・`demo/lyren/signin.lyr`
- セッションと進行中のサインインの有効期間: `app/provider/domain/session.ts`
- 行の読み取り・番号の選択・`loginRule` に渡す入力の組み立て: `app/provider/login-flow.ts`・`app/provider/domain/authorize.ts`・`app/provider/domain/consent.ts`・`app/provider/domain/sign-in.ts`・`app/provider/domain/login-rule.ts`
- 行からのセッションと進行中のサインインの復元と、Cookie の秘密の照合: `app/provider/domain/session.ts`・`app/provider/domain/login.ts`
- `loginRule` の結果から行と Cookie の値への変換: `app/provider/domain/login-rule.ts`・`app/provider/domain/authorize.ts`・`app/provider/domain/consent.ts`・`app/provider/domain/sign-in.ts`・`app/provider/domain/session.ts`・`app/provider/domain/session-cookie.ts`・`app/provider/domain/login.ts`
- `loginRule` の応答の種類からの HTTP の応答の組み立て: `demo/lyren/authorize.lyr`・`demo/lyren/signin.lyr`
- `answerUserinfo` を呼び出す関数への、userinfo のリクエストの行と時刻の受け渡し: `app/provider/provider.ts`・`app/provider/access-token.ts`
- アクセストークン・セッション・コードの行から規則の状態への変換: `app/provider/domain/access.ts`・`app/provider/domain/token.ts`・`app/provider/domain/session.ts`・`app/provider/domain/code.ts`・`app/provider/domain/login-rule.ts`
- サインアウトの要求と回答の事実のリクエストからの取り出し: `demo/lyren/logout.lyr`・`demo/lyren/hint.lyr`
- `id_token_hint` の値とサインアウト後の戻り先の URI の比較と、`logoutRule` に渡す入力の組み立て: `app/provider/domain/logout.ts`・`app/provider/domain/session.ts`・`app/provider/domain/login-rule.ts`
- サインアウトの行の変換と、`logoutRule` の結果から行への変換: `app/provider/domain/logout.ts`・`app/provider/domain/session.ts`
- サインアウトの行の読み取りと番号の選択: `app/provider/logout-flow.ts`
- サインアウトの確認の有効期間: `app/provider/domain/logout.ts`
- 確認画面にセッションの番号 `shown` を含め、回答でその番号を受け取る処理: `demo/lyren/page.lyr`・`demo/lyren/main.lyr`
- `logoutRule` の応答の種類からの HTTP の応答の組み立て: `demo/lyren/logout.lyr`
- `metadataOf` の2つの入力の決定: `app/provider/domain/metadata.ts`
- `metadataOf` の結果から JSON の値への変換と、Discovery の応答への `issuer`・各 URL・その他の値の追加: `app/provider/metadata.ts`・`demo/lyren/main.lyr`

TypeScript の契約の[適合テスト](plugin-verification.md#適合テスト)は、認可コードの保存を、選んだ入力について生成した規則と比較してテストします。このテストは、認可コードの保存を `spec/` と比較しません。

## セッション・コード・トークンの扱い

プロバイダは次のように動作します。

- サインインは、置き換えたセッションを終了します。新しいセッションの番号が異なり Cookie の秘密が一致する場合、プロバイダは Cookie の継続中のセッションを終了します。同じサインインが先に開いた番号の異なるセッションも、プロバイダは終了します。
- サインインは、期限を過ぎたセッションの番号を引き継ぎません。
- Cookie のセッションの期限内に同じ利用者が再びサインインした場合、新しいセッションは同じ番号を使います。新しいセッションは同意を持ちません。このサインインを理由に、プロバイダが以前のコードとトークンを拒否することはありません。
- プロバイダが同意の回答にコードか `access_denied` で応答する場合、同じサインインが先に開いた番号の異なるセッションを終了します。この終了の条件は、Cookie の秘密が一致して Cookie のセッションが継続中であることです。
- プロバイダは、セッションを記録していないコードの交換を `invalid_grant` で拒否します。
- プロバイダは、行がコードを記録していないアクセストークンをステータス 401 で拒否します。
- プロバイダは、使用中の番号の行を上書きしません。規則が空いている番号を見つけられない場合、プロバイダはステータス 500 を返します。
- Cookie のセッションが継続中かつ期限内で、Cookie の秘密が一致する場合、プロバイダは拒否しないすべてのサインアウトの要求に確認画面を返します。
- Cookie のセッションが期限を過ぎている場合、プロバイダは確認画面を返しません。プロバイダは、拒否しないすべてのサインアウトの要求を完了し、セッションを終了しません。
- 確認画面は、示したセッションの番号を隠しフィールド `shown` に持ちます。
- サインアウトを確認する回答で、確認画面が示したセッションと記録したセッションが異なる場合、プロバイダはセッションを終了せず、もう一度確認します。Cookie が、記録したセッションとは別の継続中のセッションを証明する場合も、プロバイダは同じ動作をします。
- 利用者がサインアウトを取り消した場合、プロバイダは利用者をクライアントに戻しません。
- 期限切れの回答など、確認画面への回答を拒否する場合、プロバイダはステータス 400 を返します。Cookie が継続中のセッションを証明する場合だけ、画面に `/logout` へのリンクを表示します。プロバイダはもう一度確認するので、リンクを開くだけではセッションは終了しません。証明するセッションがない場合は、`/logout` で確認する対象のセッションがないため、リンクを表示しません。
- サインアウトが完了して利用者をクライアントに戻さない場合、画面は `logoutRule` の結果で決まります。サインアウトがセッションを終了した場合、画面はログアウトの完了を表示します。終了したセッションがない場合、画面はこのブラウザにログイン中のセッションがないことを表示します。
- プロバイダは、次の2つの場合にも、ログイン中のセッションがないことを示す画面を表示します。1つ目は、確認画面を開いている間にセッションが終了した場合です。2つ目は、サインアウトの後に利用者が同じ確認をもう一度送信した場合です。
- ログイン中のセッションがないことを示す画面は、ほかの場所にセッションが残っているかどうかを表示しません。
- サインアウトの番号が使用中の場合、プロバイダはステータス 500 を返します。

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
│   ├── provider/                     Wasm の呼び出し・認可リクエスト・同意・サインイン・サインアウト・コード・userinfo・Discovery
│   │   ├── access-token.ts           アクセストークンの判定
│   │   ├── authorization-code.ts     保存の契約への判定の受け渡し
│   │   ├── authorization-request.ts  client_id と redirect_uri の確認
│   │   ├── code-storage.ts           コードと行の変換
│   │   ├── login-flow.ts             認可リクエスト・同意・サインインの行の読み取り
│   │   ├── logout-flow.ts            サインアウトの行の読み取り
│   │   ├── metadata.ts               サーバーメタデータから JSON の値への変換
│   │   └── domain/                   生成した規則による判定と状態の更新
│   └── client/                       デモ用クライアント
├── public/                           静的ファイル
├── cloudflare.d.ts                   型宣言
└── wrangler.jsonc                    Cloudflare Workers の設定
```

### 生成されたコード

`demo/worker/generated/` にあるのはビルドの出力です。`demo/build.sh` は `demo/lyren/*.lyr` からこのディレクトリに `idp.wasm` と `idp.abi.json` を作ります。`demo/scripts/verify-plugin.ts` は、同じディレクトリに実行記録 `code-storage.verification.json` を書きます。これらのファイルは Git で管理しません。手で編集しないでください。手書きの Lyren を変える場合は、`demo/lyren/` を編集して `demo/` で `pnpm build` を実行します。

リポジトリのルートの `generated/typescript/` には、`spec/` から生成した TypeScript の `exchange.ts` があります。このファイルは Git で管理します。手で編集しないでください。再生成の方法は [TypeScript のコード生成](code-generation-typescript.md) で説明します。

### `plugins/`

Wasm モジュールは import を持ちません。そのためモジュールは、保存・乱数の生成・暗号処理・現在時刻の取得を自分では実行できません。`plugins/` の手書きの TypeScript は、このうち保存と暗号に関わる処理を引き受けます。現在時刻は `app/` がモジュールに渡します。

- `store.ts`: 行の読み書き・行数の上限・期限切れの行の削除・上限に達したテーブルの行の削除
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
- `provider/access-token.ts`: アクセストークン・セッション・コードの行を `domain/access.ts` に渡してトークンの利用者を返す。規則が拒否するトークンには利用者を返さない
- `provider/authorization-code.ts`: 発行と交換の判定を保存の契約に渡す。発行の判定は、`domain/login-rule.ts` が組み立てた発行の要求を使う。交換の判定は、トークンの行とセッションの行を読み取る
- `provider/authorization-request.ts`: `plan` が `authorization` として返す事実と issuer を `domain/authorization-request.ts` に渡し、`checkRequest` の結果を返す。読み取れない事実にはエラーを投げる
- `provider/code-storage.ts`: コードやトークンと行を変換し、`plugins/authorization-code.ts` から保存のプラグインを作る
- `provider/login-flow.ts`: 行を読み取り、事実と一緒に `domain/authorize.ts`・`domain/consent.ts`・`domain/sign-in.ts` のいずれかに渡す。パスワードのハッシュの計算前の確認では、サインインが開いたセッションの行も読み取り、その行を `domain/sign-in.ts` の `gateSignIn` に渡す。試行の予約と返却では、回数の行を `domain/attempts.ts` に渡す
- `provider/logout-flow.ts`: 行を読み取り、事実と一緒に `domain/logout.ts` に渡す
- `provider/metadata.ts`: `metadataOf` の結果を標準の名前の JSON の値に変換する。どちらの認証方式も受け付けない設定には例外を投げる
- `provider/domain/`: 生成した規則でリクエストを判定して状態を更新する
  - `rules.ts`: 生成した TypeScript を再 export する
  - `authorization-request.ts`: 認可リクエストの事実を読み取る。`client_id` と `redirect_uri` を登録値と比較して `checkRequest` を呼び出す
  - `session.ts`: セッションとその有効期間を定義する。行からのセッションの復元・Cookie の秘密の照合・行への変換を行う
  - `session-cookie.ts`: セッションの Cookie の事実を読み取り、Cookie の値と有効期間を決める
  - `login.ts`: 行から進行中のサインインを復元して行に変換する。`Login.gate` とログインの Cookie を定義する
  - `login-rule.ts`: サインインの状態を組み立てて `loginRule`・`applyLogin`・`standingOf` を呼び出す。結果を行・コードの発行の要求・Cookie の値に変換する
  - `authorize.ts`: `readPrompt` を呼び出し、`request_login` で認可リクエストを判定する
  - `consent.ts`: `answer_consent` で同意の回答を判定する
  - `sign-in.ts`: `sign_in` でサインインを判定する。このファイルの `gateSignIn` は、`standingOf` の結果を `Login.gate` に渡す
  - `attempts.ts`: サインインの試行の上限と期間を定義する。`attemptRule` と `applyAttempt` を呼び出し、結果を行に変換する
  - `logout.ts`: `logoutRule` でサインアウトの要求と回答を判定し、結果を行に変換する
  - `issuance.ts`: コードの対応から発行の要求を組み立て、`issueNoted` と `applyNoted` を呼び出す
  - `redemption.ts`: 交換の事実を検証して `redirect_uri` と `code_verifier` を比較する。`respond` と `applyResponse` を呼び出す
  - `id-token.ts`: `nonce` と規則の形式を相互に変換する。`respond` が返すクレームを ID トークンのクレームに変換する
  - `access.ts`: アクセストークン・セッション・コードの行を規則の状態に変換して `answerUserinfo` を呼び出す
  - `metadata.ts`: `metadataOf` の2つの入力を決めて呼び出す
  - `registration.ts`: デモ用クライアントの識別子・アプリケーションの種類・リダイレクト URI・OAuth のバージョン・クライアントの種類と、コードとトークンの寿命を定義する。プロバイダが登録するサインアウト後の戻り先の URI は、このファイルだけで定義する
  - `code.ts`: 行からコードを復元する。`issueNoted` と `respond` に渡す状態とコードの対応を組み立てる。コードを行に変換する
  - `token.ts`: 行からトークンを復元して `respond` と `answerUserinfo` に渡す状態に加える。トークンを行に変換する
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
4. `app/provider/provider.ts` は1つのトランザクションを開始し、`plugins/store.ts` を使って行を読み取ります。続いて Wasm モジュールの `decide` を呼び出します。この1回目の `decide` は、リクエストの構文を検査します。戻り値は書き込みを持つ結果か、判定に必要な事実のどちらかです。事実が返った場合は、TypeScript が生成した規則で判定します。続いて2回目の `decide` が判定を `ruled` として受け取り、応答を組み立てます。事実が返らない場合、`app/provider/provider.ts` は1回目の書き込みを適用します。認可リクエストの場合、`decide` は `checkRequest` の結果を `request_check` として受け取ります。`demo/lyren/authorize.lyr` は、`client_refused` と `redirect_refused` には拒否の画面を返します。`may_redirect` の場合は、続きの処理に進みます。`request_check` がない場合と未知の値の場合は、ステータス 500 を返します。`decide` はすべての呼び出しで `metadata` も受け取ります。`metadata` は、[Discovery](#discovery) の値のうち規則から得た値の JSON 文字列です。
5. 結果が署名を必要とする場合、`app/provider/provider.ts` は `plugins/crypto.ts` で署名を作って Wasm モジュールの `complete` に渡します。`complete` は応答を組み立てます。それ以外の場合は、`decide` の結果が応答です。

### 認可リクエスト・同意・サインイン

認可リクエスト・同意の回答・サインインでは、1回目の `decide` が事実を `authorize`・`consent`・`sign_in` のいずれかとして返します。続いて同じトランザクションの中で次の手順を実行します。

1. `app/provider/provider.ts` は事実を `app/provider/login-flow.ts` に渡します。このファイルは判定に必要な行を読み取り、`app/provider/domain/authorize.ts`・`consent.ts`・`sign-in.ts` のいずれかを呼び出します。
2. ドメインは `loginRule` と `applyLogin` を呼び出します。認可リクエストの場合は、先に `readPrompt` を呼び出します。戻り値は判定と書き込む行です。規則がコードを許可した場合は、コードの発行の要求も返します。
3. 2回目の `decide` は判定を `ruled` として受け取り、応答を組み立てます。
4. 規則がコードを許可した場合、`app/provider/provider.ts` は発行の要求を `app/provider/authorization-code.ts` に渡します。このファイルは保存の契約の `issue` を呼び出します。契約はプラグインでコードを読み取り、結果を判定に渡します。判定は `app/provider/domain/issuance.ts` を通じて `issueNoted` と `applyNoted` を呼び出します。その後、契約はプラグインでコードの行を保存します。この行は `nonce` を含みます。
5. `app/provider/provider.ts` は、ドメインが返した行と2回目の `decide` の書き込みを適用します。

`prompt` の値が矛盾する場合、プロバイダは行を書かずにクライアントへ `invalid_request` を返します。応答を組み立てられない場合、`app/provider/provider.ts` はトランザクション全体を取り消してステータス 500 を返します。規則が空いている番号を見つけられない場合と、`issueNoted` が発行を拒否した場合も同様です。このとき、トランザクションは行を書きません。テーブルに行の空きがない場合のステータスは 503 です。

### パスワードの照合

パスワードによるサインインでは、`app/provider/provider.ts` は2つのトランザクションを使います。パスワードのハッシュは、この2つの間にトランザクションの外で計算します。

1. 1つ目のトランザクションで `app/provider/provider.ts` は `app/provider/login-flow.ts` を通じて `Login.gate` を呼び出します。その結果は `login_gate` として `decide` に渡します。`app/provider/login-flow.ts` は、サインインが開いたセッションの行を読み取り、その行を `app/provider/domain/sign-in.ts` の `gateSignIn` に渡します。`gateSignIn` は `standingOf` でセッションを判定し、その判定を `Login.gate` に渡します。`Login.gate` が受け付けるサインインは、未完了で期限内のそのブラウザのサインインだけです。さらに `Login.gate` は、サインインが開いたセッションが存在し、終了していないことを要求します。まだセッションを開いていないサインインは、この条件を満たします。`Login.gate` は、そのセッションが期限を過ぎたことだけを理由にサインインを拒否することはありません。
2. `Login.gate` がサインインを受け付けない場合、`decide` は古い画面を知らせるページを返します。この場合、プロバイダは試行を数えず、パスワードのハッシュも計算しません。受け付ける場合、`decide` は `attempt` を返し、`app/provider/domain/attempts.ts` が `reserve_attempt` で試行を判定します。規則が試行を受け付けると、`app/provider/provider.ts` は送信元の回数と、送信元とユーザー名の組の回数を保存します。規則が試行を拒否した場合は、2回目の `decide` が待ち時間を `ruled` として受け取り、ステータス 429 を返します。このとき回数は変わりません。
3. `app/provider/provider.ts` は `plugins/durable-object.ts` の Durable Object に計算を依頼します。この Durable Object は `plugins/password.ts` を使います。
4. 2つ目のトランザクションでは、1回目の `decide` がパスワードの一致の有無を受け取って事実を `sign_in` として返します。続きの処理は [認可リクエスト・同意・サインイン](#認可リクエスト同意サインイン) の手順です。パスワードが正しい場合は、同じトランザクションで `clear_failures` が組の回数を0にします。送信元の回数は変わりません。

ハッシュの計算が失敗した場合、`app/provider/provider.ts` は別のトランザクションで `return_attempt` を使い、試行を返却します。返却は組の回数だけを減らします。期間が終わった後と、組の正しいパスワードの後の返却は、回数を変えません。

回数を保存する `throttle` テーブルの上限は10,000行です。テーブルが上限に達した状態でプロバイダが新しい行を書く場合、`plugins/store.ts` は、行が最も多いサイトの行の半分を、期限の早いものから削除します。サイトは IPv4 のアドレス1つか IPv6 の /48 です。この削除は期間が終わっていない行も対象にするため、プロバイダが拒否している組の回数が0に戻ることがあります。デモは、この削除の代わりに新しい行を拒否する方式を採りません。その方式では、1つのサイトがテーブルを埋めて、ほかの利用者のサインインを止めることができるためです。[制限事項](limitations.md#検査が保証しないこと)は、この削除の影響を説明しています。

### サインアウト

手書きの Lyren は、`/logout` へのサインアウトの要求と `/logout/confirm` への回答を、判定の前に確認します。

- Lyren は、同じパラメーターが重複する要求と回答を拒否します。
- `/logout` への POST にセッションの Cookie がない場合、Lyren は同じパラメーターを持つ `/logout` への GET にブラウザをリダイレクトします。
- 回答の場合、Lyren は `request`・`binding`・`shown`・`decision` と、`binding` が指す Cookie を要求します。Lyren は `binding` が `request` に対応することも確認します。

この確認を通らない回答では、1回目の `decide` がセッションの Cookie を `logout_refusal` として返します。`app/provider/logout-flow.ts` がセッションを読み取り、`app/provider/domain/logout.ts` が `presenceAt` を呼び出し、2回目の `decide` がエラー画面を組み立てます。

この確認を通った要求と回答では、1回目の `decide` が事実を `logout` か `logout_answer` として返します。続いて同じトランザクションの中で次の手順を実行します。

1. `app/provider/provider.ts` は事実を `app/provider/logout-flow.ts` に渡します。このファイルは判定に必要な行を読み取り、`app/provider/domain/logout.ts` を呼び出します。
2. ドメインは `logoutRule` を呼び出します。戻り値は判定と書き込む行です。
3. 2回目の `decide` は判定を `ruled` として受け取り、応答を組み立てます。
4. `app/provider/provider.ts` は、ドメインが返した行と2回目の `decide` の書き込みを適用します。

### 認可コードの交換

認可コードを交換する場合、`app/provider/provider.ts` は Wasm の `decide` を2回呼び出します。トークンリクエストの形式の誤りかクライアントの認証情報の欠落があると、1回目の呼び出しがエラーの応答を返して処理は終わります。それ以外の場合は、次の手順を1つのトランザクションの中で実行します。

1. 1回目の `decide` は、判定に必要な事実を `exchange` として返します。事実はクライアント ID・クライアント認証の結果・`redirect_uri`・`code_verifier` のハッシュです。
2. `app/provider/provider.ts` は事実を `app/provider/authorization-code.ts` に渡します。このファイルは保存の契約の `exchange` を呼び出します。契約はプラグインでコードを読み取り、結果を判定に渡します。判定はトークンの行とセッションの行を読み取り、`app/provider/domain/redemption.ts` を通じて `respond` と `applyResponse` を呼び出します。
3. 契約は、判定の結果をプラグインで書き込みます。交換を受け付けた場合、プラグインはコードとトークンの行を書きます。トークンを失効させる拒否の場合、プラグインは失効を書きます。Lyren のモジュールが応答を作れない場合も、デモはこの失効を commit してからステータス 500 を返します。
4. `app/provider/authorization-code.ts` は、応答の種類とトークンの有効期限を `ruled` として返します。交換を受け付けた場合、`ruled` は ID トークンのクレームも含みます。2回目の `decide` は `ruled` を受け取り、クレームに `iss` を加えて応答を組み立てます。

このトランザクションの中でほかのエラーが発生した場合、`app/provider/provider.ts` はトランザクション全体を取り消します。そのため、未使用だったコードは未使用のまま残ります。成功の応答には署名が必要です。`app/provider/provider.ts` はトランザクションの確定後に署名を作ります。そのため署名が失敗した場合、コードは使用済みのままです。

### userinfo エンドポイント

userinfo エンドポイントへのリクエストに Bearer トークンがない場合、1回目の `decide` がステータス 401 の応答を返して処理は終わります。それ以外の場合、`app/provider/provider.ts` は Wasm の `decide` を2回呼び出し、次の手順を1つのトランザクションの中で実行します。

1. 1回目の `decide` は、結果として `access` を返します。この結果はホストに判定を求めます。
2. `app/provider/provider.ts` は、トークン・セッション・コードの行とトークンのハッシュと現在時刻を `app/provider/access-token.ts` の `accessTokenReply` に渡します。`accessTokenReply` はこれらを `app/provider/domain/access.ts` の `bearerOf` に渡します。`bearerOf` は行を規則の状態に変換して `answerUserinfo` を呼び出します。
3. 2回目の `decide` は判定を `ruled` として受け取り、応答を組み立てます。

`answerUserinfo` が利用者を返す場合だけ、ステータス 200 の応答が利用者の識別子を `sub` に含みます。`answerUserinfo` は、`judgeBearer` がトークンを受理する場合だけ利用者を返します。それ以外の場合の応答はステータス 401 です。

### Discovery

`app/provider/provider.ts` は、サーバーメタデータのうち規則から得る値を、モジュールの読み込み時に1回だけ組み立てます。`app/provider/domain/metadata.ts` の `publishedMetadata` は、`metadataOf` の2つの入力を決めて `metadataOf` を呼び出します。プロバイダが Basic 認証を受け付けることは、手書きの定数が示します。公開クライアントを受け付けるかどうかは、登録したクライアントの種類で決まります。`app/provider/metadata.ts` の `metadataDocument` は、結果を標準の名前の JSON の値に変換します。`metadataDocument` は、どちらの認証方式も受け付けない設定には例外を投げます。

`app/provider/provider.ts` は、この値を `metadata` として `decide` に渡します。`/.well-known/openid-configuration` へのリクエストの場合、`demo/lyren/main.lyr` はこの値に次の値を加えて応答を返します。

- `issuer` と各エンドポイントの URL
- `end_session_endpoint`
- `authorization_response_iss_parameter_supported`
- `ui_locales_supported`
- `prompt_values_supported`

`metadataOf` の入力と、トークンエンドポイントが実際に受け付ける方式の一致は、規則では確認しません。`demo/test/flow.test.ts` は、公開した値を使うリクエストが成功することと、公開していない代表的な値が拒否されることを確認します。同じファイルは、1つのフローで次のことも確認します。

- `claims_supported` と ID トークンのクレームが一致する。
- Discovery の `issuer` と ID トークンの `iss` が一致する。
- UserInfo の `sub` と ID トークンの `sub` が一致する。

## 依存の向き

`demo/worker/` のコードの import は、次の4つの規則に従います。

- `demo/worker/generated/` を import するのは `app/index.ts` だけである。
- リポジトリのルートの `generated/typescript/` を import するのは `app/provider/domain/rules.ts` だけである。
- `plugins/` は `app/` も2つの生成コードのディレクトリも import しない。
- どのファイルも、リポジトリのルートの `plugins/typescript/contract/development.ts` を import しない。

`demo/check-layout.sh` は、ビルド時にこれらの規則を検査します。コードがいずれかの規則に違反すると、ビルドは失敗します。

`plugins/authorization-code.ts` と `app/` のファイルは、リポジトリのルートの `plugins/typescript/contract/` から保存の契約を import します。
