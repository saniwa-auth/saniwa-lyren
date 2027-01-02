# ライブラリ

[English](../libraries.md) | 日本語

## 概要

このライブラリを使うと、プログラムは生成した Rust・TypeScript・Blood を利用できます。このプロジェクトは、生成コードを `spec/` の規則から作ります。**ライブラリはまだ公開していません。** そのため、まだ導入できません。

パッケージは言語ごとに1つです。

- Rust: crates.io の `saniwa-oauth`
- TypeScript: npm の `@saniwa-auth/oauth`
- Blood: `generated/blood/` の `saniwa_oauth`。Blood には中央レジストリがないため、利用者はこの Git リポジトリのタグを参照する

公開する API は次のとおりです。

- 認可コードの `initial`・`rule`・`apply`
- アクセストークンの `initial_access`・`grant_access`・`apply_grant`・`judge_access`。TypeScript では `judgeAccess` のようなキャメルケースの名前を使う
- 識別子と時刻と期間の生成
- 状態のテーブルを読む関数
- 型
- `RULES_DIGEST`。Blood にはなく、Git のタグが規則を特定する

`check_redirect`・`decide`・`decide_access` などの個々の判定関数は、Rust と TypeScript のライブラリでは公開しません。判定関数を公開すると、公開後に互換性を保つ対象が増えるためです。Blood には、別のパッケージにある検査から使える状態を保ったまま、関数を利用者から隠す方法がありません。そのため、公開する API の関数は [Blood のライブラリの README](../../packages/blood/README.md#public-api) に記載します。

## ライブラリが保証しないこと

- 証明の対象は Lyren の規則であり、生成したコードではありません。検査は、生成した関数を代表的な入力だけで規則と比較します。
- ライブラリは HTTP を扱いません。認可リクエスト・ログイン・ID トークン・リフレッシュトークンも扱いません。セッションの開始と終了の方法も定めません。
- ライブラリは何も保存しません。状態はメモリー上にあります。ライブラリは、同時に届くリクエストを安全にする仕組みを持ちません。

ライブラリを呼び出すプログラムがホストです。ホストには次の責任があります。

- クライアントを認証する。`redirect_uri` と `code_verifier` を認可リクエストの値と比較する
- 攻撃者が推測できないコードとトークンを作成する。同じ値を2回使わない
- 各コードの有効期限を渡し、状態の時刻を最新に保つ
- コードを使用済みにするときは不可分な条件付き更新を使い、2つのリクエストが同じコードを交換できないようにする。詳しくは[プラグインの検証](plugin-verification.md)を参照
- 各アクセストークンのセッションと有効期限を `grant_access` と `apply_grant` で記録する。ホストが許可する最長の有効期間と、各セッションの状態を渡す。詳しくは[アクセストークン](rules.md#アクセストークン)を参照
- トークンが使われるたびに `judge_access` を呼び出す。結果が `access_accepted` でなければトークンを拒否する

制限の全項目は[制限事項](limitations.md)に記載しています。ホストの定義とホストが渡す値は[規則のホストの節](rules.md#ホスト)で説明しています。

## 版

すべての言語のライブラリは1つの版を共有します。同じ版は同じ規則を含みます。

`0.y.z` では、互換性のない変更で `y` を上げます。次の変更は互換性のない変更です。

- 同じ入力への判定結果が変わる変更。型が同じでも該当し、セキュリティの修正も含む
- enum や union への値の追加

この方針の代償として、利用者は `0.y` の範囲の自動更新ではセキュリティの修正を受け取れません。このためプロジェクトは、修正前の版を crates.io では yank します。npm では deprecate します。[Blood のパッケージの公式ガイド](https://github.com/anomalyco/blood/blob/v0.0.30/docs/guide/packages.md)には、Git のタグで公開した版を取り下げる方法の記載がありません。Blood の利用者への通知は変更履歴だけです。

[変更履歴](../../packages/CHANGELOG.md)には、判定結果が変わる入力と、根拠となる要求を記載します。

`RULES_DIGEST` は、`spec/` のファイルの SHA-256 から計算した値です。値が同じパッケージは、同じ規則のソースから生成されています。コメントだけの変更でも値は変わります。次のコマンドは `scripts/build-packages.sh` と同じ計算をします。

```sh
(cd spec && LC_ALL=C shasum -a 256 ./*.lyr | shasum -a 256)
```

`RULES_DIGEST` の値は、`sha256:` の後にこのコマンドが出力する16進数を続けたものです。

## パッケージの作り方と検査

### Rust と TypeScript

`packages/` にはパッケージの手書きの部分だけを置きます。生成コードの複製は置きません。`scripts/build-packages.sh` が生成コードを `generated/` からコピーして、パッケージを作ります。

CI の `packages` ジョブは、パッケージを作った後に `scripts/check-packages.sh` を実行します。このジョブは次のことを検査します。

- 各パッケージの中のファイルの一覧が想定どおりであること
- 各パッケージの生成コードが `generated/` とバイト単位で一致すること
- npm パッケージの JavaScript が、生成した TypeScript と同じ結果を代表的な入力で返すこと
- 利用例がパッケージした成果物に対して実行できること
- `cargo publish --dry-run` が成功すること

npm については `npm pack` までを実行します。JavaScript は固定した版の TypeScript コンパイラーの出力であり、生成器の出力そのものではありません。検査は、全入力で生成した TypeScript と一致することを保証しません。

ローカルでの作成と検査には、Node.js 24 以降と pnpm が必要です。

```sh
pnpm install --frozen-lockfile
sh scripts/build-packages.sh .work/packages
sh scripts/check-packages.sh .work/packages
```

`scripts/build-packages.sh` の出力先は、空のディレクトリか、まだ存在しないディレクトリにする必要があります。片方のパッケージだけを扱う場合は、2つのスクリプトのコマンドの末尾に `rust` か `typescript` を付けます。Rust のパッケージには、rustup と Cargo と crates.io への接続も必要です。

### Blood

利用者は `generated/blood/` のディレクトリをそのまま取得します。そのため、パッケージを作る手順はありません。`packages/blood/` には README と利用例を置きます。

`scripts/check-blood-package.sh` は `codegen-blood` ジョブで動きます。このスクリプトは、このリポジトリのファイルからローカルの Git リポジトリを作り、版のタグを付けます。その後、次のことを検査します。

- `blood pkg add` がタグからパッケージを取得できること
- 取得したパッケージの各ファイルが `generated/blood/` のファイルと一致すること
- 利用例が `blood check` と `blood lint` に合格し、実行できること

このスクリプトには Blood 0.0.30 が必要です。スクリプトは GitHub からは取得しません。そのため、README の `github:` を使うコマンドは最初の公開まで確認できません。

## 公開の流れ

**Blood のライブラリは、タグ `v<版>` が GitHub に入った時点で利用できるようになります。** その前に `publish.yml` の承認や検査はありません。そのため、[各 Release の手順](#各-release-の手順)ではタグを付ける前に CI の結果を確認します。付けたタグは移動しないでください。タグが移動すると、Blood は取得したパッケージを拒否します。

以降は crates.io と npm の説明です。人が GitHub で Release を公開すると、`.github/workflows/publish.yml` が動きます。処理の順序は次のとおりです。

1. `scripts/check-release.sh` が次の項目を検査する
   - 版とタグ
   - コミットが `main` に含まれること
   - 2つの environment の承認設定
   - crates.io と npm の最新版との比較。結果は後で説明する
2. `.github/workflows/ci.yml` の全ジョブを実行する
3. 人が environment `crates-io` と `npm` の実行を承認する
4. workflow がクレートを crates.io に公開し、npm のパッケージを staged publishing で送る
5. 人が npm で staged のパッケージを2要素認証で承認する。この承認までは npm で公開されない

公開済みの版との比較の結果に応じて、workflow は次のように動きます。

- 版が両方のレジストリの最新版より高い場合は、両方に公開する。まだ版がないレジストリにも公開する
- 片方のレジストリだけでこの版が最新版になっている場合は、そのレジストリを飛ばしてもう片方に公開する
- 版がどちらかのレジストリの最新版より低い場合は、公開の前に失敗する。両方のレジストリにこの版がある場合も失敗する
- レジストリが応答しない場合は、公開の前に失敗する。応答を読み取れない場合も失敗する

npm で stage しただけで承認していない版は、公開済みとして扱いません。

workflow は Release を1つずつ処理します。後続の Release は、待機を始めた順に100件まで待機します。この件数を超えた実行は GitHub が取り消し、取り消された実行として表示します。

workflow は、CI で検査済みのパッケージを公開します。crates.io では、Cargo がパッケージを作り直します。そのため workflow は、新しい `.crate` ファイルが検査済みのものと一致することを公開前に確認します。

`id-token: write` の権限を持つのは、公開する2つのジョブだけです。pre-release は公開しません。

## 最初の公開の前の準備

**次の準備はまだ行っていません。** 人が1回だけ行います。

1. npm で組織 `saniwa-auth` を作る。この名前を取得できるかは未確認。crates.io と npm のアカウントを用意し、npm では2要素認証を有効にする
2. GitHub に environment `crates-io` と `npm` を作る。両方に次の設定をする。最初の2つの設定がないと、`publish.yml` は公開の前に失敗する
   - Required reviewers を設定する
   - 管理者による保護の迂回を許可しない
   - 配備元をタグ `v*` に限定する
3. GitHub に、対象がタグ `v*` で適用状態が Active の tag ruleset を2つ作る。タグが Blood のライブラリの公開になるため。この ruleset を検査するスクリプトはない
   - 1つ目には「Restrict creations」を設定する。bypass list には、版を公開する人だけを入れる
   - 2つ目には「Restrict updates」と「Restrict deletions」を設定する。bypass list は空にする
4. crates.io で、新しいクレートを公開できる API トークンを作る。このトークンを environment `crates-io` の secret `CRATES_IO_TOKEN` に登録する。トークンが必要な理由は、crates.io の trusted publishing を公開済みのクレートにしか設定できないこと
5. npm で有効期限の短い granular access token を作り、environment `npm` の secret `NPM_TOKEN` に登録する。最初の公開でこのトークンに必要な権限は未確認
6. [各 Release の手順](#各-release-の手順)に従って最初の Release を公開し、承認する。新しいパッケージを stage すると、npm は仮の版 `0.0.0-stage` を承認前に公開する
7. 公開後に、両方のレジストリで trusted publishing を設定する
   - リポジトリは `saniwa-auth/saniwa-lyren`
   - workflow のファイル名は `publish.yml`
   - environment 名は `crates-io` か `npm`
   - npm では `npm stage publish` だけを許可する
   - npm の設定は、2日以内に最初の公開が成功しないと失効する。そのため次の Release の直前に設定する
8. 両方のトークンをレジストリで失効させ、2つの secret を削除する。`CRATES_IO_TOKEN` が残っていると、workflow は crates.io で trusted publishing を使わない

出典は次のとおりです。

- [GitHub の ruleset の規則](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets)
- [npm の staged publishing](https://docs.npmjs.com/staged-publishing)
- [npm の trusted publishers](https://docs.npmjs.com/trusted-publishers)
- [crates.io の trusted publishing](https://crates.io/docs/trusted-publishing)

## 各 Release の手順

1. `packages/rust/Cargo.toml`・`packages/typescript/package.json`・`generated/blood/package.blood` の版を同じ値にする。`packages/blood/README.md` の導入コマンドのタグも同じ版にする
2. `packages/CHANGELOG.md` に `## <版>` の節を書く。その節に「Not published yet.」の行があれば消す。最初の公開のプルリクエストでは、各 README と `docs/` の未公開の記述も更新する
3. プルリクエストをマージする
4. 版が公開済みのどの版よりも高いことを確認する。npm に承認待ちの staged の版がないことも確認する
5. タグを付ける `main` のコミットを検査する。どれかの検査に失敗した場合は、先に進まない
   - コミットをチェックアウトして `sh scripts/package-version.sh` を実行する。コマンドが Release の版を出力することを確認する
   - プルリクエストだけでなく、このコミットそのものの CI が成功したことを確認する。`.github/workflows/ci.yml` は `main` への push のたびに動く。次のコマンドが1行以上を出力し、すべての行が `completed success` であることを確認する

     ```sh
     gh run list --workflow ci.yml --branch main --event push --commit "$(git rev-parse HEAD)" --json status,conclusion --jq '.[] | "\(.status) \(.conclusion)"'
     ```

   - コマンドが何も出力しない場合、このコミットでは CI が動いていない。CI が成功した `main` のコミットを選ぶ
6. このコミットにタグ `v<版>` を付けて、GitHub の Release を公開する。Blood のライブラリは、この時点から利用できる
7. 2つの environment の実行を承認する
8. npm の画面で staged のパッケージを確認して承認する

片方の公開が失敗した場合は、GitHub Actions で「Re-run all jobs」を選択します。この版の npm のパッケージが既に staged になっている場合は、先に承認します。workflow は公開済みの版をもう一度確認し、この版があるレジストリを飛ばします。「Re-run failed jobs」ではこの確認が行われないため、公開のジョブは実行を拒否します。

失敗を直すために新しいコミットが必要な場合、この版の Blood のライブラリは既に利用できる状態です。crates.io か npm にもこの版がある可能性があります。次の手順で進めます。

1. タグを移動も削除もしない
2. 3つのパッケージすべてに、より高い新しい版を設定する。公開に成功したパッケージも含む
3. `packages/CHANGELOG.md` にある失敗した版の節を残し、この版があるライブラリを書く。Blood のライブラリだけにある場合は、そのことを書く
4. 新しい版を、この節の最初の手順から公開する
