# Blood のコード生成

[English](../code-generation-blood.md) | 日本語

## 概要

`generated/blood/` には、Lyren の規則から生成した Blood のコードがあります。`codegen/lyren/` の生成器が `generated/blood/exchange.blood` を出力します。Blood の出力の入口は `codegen/lyren/main_blood.lyr` です。Blood の出力処理は `codegen/lyren/blood.lyr` と `codegen/lyren/blood_body.lyr` にあります。生成器と、生成したコードの検査は[コード生成](code-generation.md)で説明しています。

`generated/blood/` のパッケージの名前は `saniwa_oauth` です。このパッケージは依存するパッケージを持たず、`package.blood` の `caps` の一覧は空です。このパッケージは、規則の型と `check_redirect`・`check_client`・`check_verifier`・`check_issue`・`decide`・`rule`・`apply`・`initial`・`judge_access`・`grant_access`・`apply_grant`・`initial_access`・`judge_client`・`judge_uri`・`check_request` の各関数を提供します。

生成されたファイルは `exchange.blood` だけです。`package.blood` と `exchange_tests.blood` は開発者が手書きします。`LICENSE` はリポジトリのルートにあるファイルの複製です。Blood には中央レジストリがないため、利用者は Git のタグからパッケージを取得します。詳しくは [ライブラリ](libraries.md) で説明します。

## API

### 型

- `AuthorizationCode`・`ClientId`・`TokenId`・`NonceValue`・`SessionId`・`UserId`・`LoginId`・`LogoutId`・`BrowserId`・`AttemptSource`・`AttemptPair` は識別子を表すそれぞれ別の構造体で、フィールドは private です。各型の `new` 関数は、空文字列に対して `EmptyIdentifier` で失敗します。
- 識別子の `Show` の出力は値を含みません。`as_str` メソッドは値を返します。値の出力先は呼び出し側で管理してください。
- `Time` と `Duration` は別の型で、それぞれ `u64` を保持します。
- `Count` と `Round` は別の型で、それぞれ `u64` を保持します。各型は `new` 関数と `get` 関数を持ちます。`Round` はトレイト `Identifier` を実装します。
- `TimeOverflow` は、計算結果が `u64` の範囲を超えたことを表すエラー型です。時刻と期間の和がこの範囲を超える場合に、関数は `TimeOverflow` で失敗します。時刻・`Count`・`Round` に1を足した結果がこの範囲を超える場合にも、関数は `TimeOverflow` で失敗します。`TimeOverflow` という型の名前は回数と世代を含みません。
- `AttemptState` は、送信元の記録と組の記録を2つの `Map` テーブルで保持します。存在しないキーは `TallySlot.NoTally` を意味します。`attempt_state_sources_at` 関数と `attempt_state_pairs_at` 関数は、この既定値を適用してテーブルを読み取ります。
- `State` は時刻と2つの `Map` テーブルを保持します。`codes` に存在しないキーは `CodeState.Absent` を意味します。`tokens` に存在しないキーは `TokenSlot.NoToken` を意味します。`state_codes_at` 関数と `state_tokens_at` 関数は、この既定値を適用してテーブルを読み取ります。
- `AccessState` は、アクセストークンの有効条件とセッションの状態を2つの `Map` テーブルで保持します。`terms` に存在しないキーは `TermsSlot.NoTerms` を意味します。`sessions` に存在しないキーは `SessionStatus.UnknownSession` を意味します。
- 規則の直和型は列挙型です。生成した `match` 式には `_` の分岐がありません。規則に値が増えた場合、`_` の分岐を持たない呼び出し側の `match` 式は、新しい値を処理するまでコンパイルできません。

### 関数

規則から生成した関数は新しい値を返します。これらの関数は引数を変更しません。

- `check_redirect` は OAuth の区分と `redirect_uri` の比較結果を受け取り、`RedirectCheck` を返します。
- `check_client` はクライアントの比較結果・クライアントの種類・クライアント認証の結果を受け取り、`ClientCheck` を返します。
- `check_verifier` は OAuth の区分・クライアントの種類・`code_challenge` の有無・`code_verifier` の比較結果を受け取り、`VerifierCheck` を返します。
- `check_issue` は OAuth の区分・クライアントの種類・`code_challenge` の有無・`nonce` の有無を受け取り、`IssueCheck` を返します。
- `decide` は `ClientCheck`・`RedirectCheck`・`VerifierCheck` を含むリクエストの事実を受け取り、`Redemption` を返します。
- `rule` は状態とコマンドを受け取ります。戻り値の `Verdict` は、応答と最大1つのイベントを保持します。
- `apply` は状態とイベントを受け取り、新しい状態を返します。時刻が `u64` の上限を超える場合に、`apply` は `TimeOverflow` で失敗します。
- `initial` は、時刻が0でテーブルが空の状態を返します。
- `judge_access` は状態・アクセスの状態・トークンを受け取り、`AccessReply` を返します。
- `grant_access` は状態・アクセスの状態・`AccessGrant` を受け取り、`GrantOutcome` を返します。
- `apply_grant` はアクセスの状態と `GrantOutcome` を受け取り、新しいアクセスの状態を返します。
- `initial_access` は、テーブルが空のアクセスの状態を返します。
- `match_number` は、トレイト `Identifier` を実装する同じ型の2つの識別子を受け取り、`NumberMatch` を返します。
- `login_rule` は状態、ログインの状態、セッションの制限、ログインのコマンドを受け取り、`LoginVerdict` を返します。時刻が `u64` の上限を超える場合に、`login_rule` は `TimeOverflow` で失敗します。
- `apply_login` はログインの状態と `LoginEffect` を受け取り、新しいログインの状態を返します。`initial_login` は、テーブルが空のログインの状態を返します。
- `logout_rule` は状態、ログアウトの状態、ログアウトの確認の有効期間、ログアウトのコマンドを受け取り、`LogoutVerdict` を返します。時刻が `u64` の上限を超える場合に、`logout_rule` は `TimeOverflow` で失敗します。
- `apply_logout` はログアウトの状態と `LogoutVerdict` を受け取り、新しいログアウトの状態を返します。
- `exchange_for_user` と `judge_bearer` は、利用者がセッションと一致しないコードとトークンを拒否します。
- `answer_userinfo` は `judge_bearer` と同じ引数を受け取り、`UserinfoReply` を返します。`UserinfoReply` は、受理したトークンの利用者を保持します。
- `metadata_of` は `BasicSupport` と `PublicClientSupport` を受け取り、`MetadataReply` を返します。サーバーがどちらの認証方式も受け付けない場合に、`metadata_of` は `MetadataRejected` を返します。
- `issue_noted` は状態と `NotedIssuance` を受け取り、判定と nonce を持つ `NotedVerdict` を返します。`apply_noted` は ID トークンの状態と `NotedVerdict` を受け取り、新しい ID トークンの状態を返します。
- `respond` は ID トークンの状態、ログインの状態、`IdentityRequest` を受け取り、`TokenResponse` を返します。`respond` は、時刻が `u64` の最大値を超える場合に `TimeOverflow` で失敗します。`apply_response` は ID トークンの状態と `TokenResponse` を受け取り、新しい ID トークンの状態を返します。
- `initial_identity` は、初期状態の `State` と、nonce の空の `Map` を持つ ID トークンの状態を返します。存在しないキーは `NonceSlot.NoNonce` を意味します。
- `attempt_rule` は状態・試行の状態・`AttemptLimits`・`AttemptCommand` を受け取り、`AttemptVerdict` を返します。期間の終わり・回数・世代が `u64` の上限を超える場合に、`attempt_rule` は `TimeOverflow` で失敗します。
- `apply_attempt` は試行の状態と `AttemptVerdict` を受け取り、新しい試行の状態を返します。`initial_attempts` は、テーブルが空の試行の状態を返します。

識別子の `new` 関数は失敗する可能性があります。`apply`・`check_lifetime`・`grant_access`・`login_rule`・`logout_rule`・`respond`・`apply_noted`・`apply_response`・`attempt_rule` も失敗する可能性があります。時刻を加算するログインとログアウトの規則の関数も同じです。時刻・回数・世代に加算するサインインの試行の規則の関数も同じです。時刻と期間の和が `u64` の上限を超える場合に、`check_lifetime` と `grant_access` は `TimeOverflow` で失敗します。

### 使用例

次のプログラムは、認可コードを発行した後にそのコードを交換します。プログラムは3つのファイルで構成します。`workspace.blood` と `app/` ディレクトリは、リポジトリのルートディレクトリに配置してください。ワークスペースは `generated/blood` をメンバーに指定します。

`workspace.blood`:

```blood
Workspace {
    members: ["generated/blood", "app"]
}
```

`app/package.blood`:

```blood
Package {
    name: "app"
    entry: "app.main"
    deps: [Dep { name: "saniwa_oauth" }]
}
```

`app/main.blood`:

```blood
namespace app

fn step(
    state: saniwa_oauth.State,
    command: saniwa_oauth.Command,
) -> (saniwa_oauth.State, saniwa_oauth.Reply) fails { saniwa_oauth.TimeOverflow } {
    let verdict = saniwa_oauth.rule(state, command)
    let next = match verdict.outcome {
        .NoEvent => state.clone(),
        .Happened(event) => saniwa_oauth.apply(state, event)?,
    }
    (next, verdict.reply)
}

pub fn main() fails { saniwa_oauth.EmptyIdentifier, saniwa_oauth.TimeOverflow } {
    let code = saniwa_oauth.AuthorizationCode.new("code-1")?
    let client = saniwa_oauth.ClientId.new("client-1")?
    let token = saniwa_oauth.TokenId.new("token-1")?

    let issue = saniwa_oauth.Command.IssueCode(saniwa_oauth.Issuance {
        code: code.clone(),
        client: client.clone(),
        expires_at: saniwa_oauth.Time.new(1),
        version: .Oauth20,
        challenge: .WithChallenge,
        kind: .Confidential,
        nonce: .WithNonce,
    })
    let (issued, first) = step(saniwa_oauth.initial(), issue)?
    assert first == saniwa_oauth.Reply.Accepted

    let exchange = saniwa_oauth.Command.ExchangeCode(saniwa_oauth.Presentation {
        code,
        client,
        token,
        authentication: .Authenticated,
        redirect: .SameRedirectUri,
        verifier: .VerifierMatches,
    })
    let (_, second) = step(issued, exchange)?
    assert second == saniwa_oauth.Reply.Accepted
}
```

[手順](#手順)に従って Blood をインストールした後、リポジトリのルートディレクトリでプログラムをビルドして実行します。

```sh
blood build app.main --dev -o app-dev
./app-dev
```

## 規則との照合

照合のスクリプトは生成した Blood を実行し、Lyren の型検査器が各結果を `spec/` と比較します。比較に使う入力と失敗する条件は、コード生成の[出力の検査](code-generation.md#出力の検査)で説明しています。

照合は2段階で実行します。

1. 観測: `scripts/observe-blood.sh` は Node.js と Blood を使用し、Lyren を使用しません。このスクリプトは生成した Blood を実行し、結果を Lyren の証明モジュールに書き出します。このスクリプトは、1ファイルが 8 MiB を超えないように観測用のプログラムを同じ namespace の複数のファイルに自動で分けます。Blood が 16 MiB を超えるソースファイルのビルドを拒否するためです。このスクリプトは観測用のプログラムを dev と release の両方のプロファイルでビルドし、2つの出力が同じことを確認します。
2. 検査: `scripts/check-blood.sh` は Lyren だけを使用します。証明モジュールは Lyren の型検査器で検査します。

この2つのスクリプトは、次の点も確認します。

- `mutations/blood/` の各パッチで誤りを加えた Blood を、Lyren の型検査器が拒否すること。
- パッケージを正しく使用する `codegen/misuse/accepted.blood` がコンパイルできること。
- `codegen/misuse/` のほかの各 `.blood` ファイルを、`blood check` が想定どおりのエラーで拒否すること。各ファイルは、`ClientId` を `AuthorizationCode` として渡すといった誤用を含みます。

`scripts/observe-blood.sh` はコミットした `generated/blood/exchange.blood` を実行し、生成器を実行しません。このファイルと `generated/program/exchange.json` が生成器の出力と完全に一致することは、`scripts/check-codegen.sh` が確認します。

`scripts/observe-blood.sh` は、観測用のプログラムと証明モジュールを `generated/program/exchange.json` から作ります。その前にこのスクリプトは、このファイルが生成した Blood の[すべての公開関数を宣言している](code-generation.md#宣言の-json)ことを確認します。生成器の検査は、[開発](development.md#生成器の検査)で説明しています。

## 手順

次のツールが必要です。

- Node.js 24 以降
- `toolchain/install-blood.sh` でインストールする Blood 0.0.30。このスクリプトは、アーカイブの SHA-256 ハッシュを検証してから展開します。対応する環境は Linux x86_64 と macOS arm64 です
- `git`
- `toolchain/install.sh` でインストールする Lyren
- macOS の場合は Docker

以下のコマンドは、リポジトリのルートディレクトリで実行してください。最初に Lyren と Blood をインストールし、Blood のディレクトリを `PATH` に追加します。

```sh
sh toolchain/install.sh "$HOME/lyren"
sh toolchain/install-blood.sh "$HOME/blood"
export PATH="$HOME/blood:$PATH"
```

### 再生成

このコマンドは、`exchange.blood` と生成した TypeScript と生成した Rust と[宣言の JSON](code-generation.md#宣言の-json) を含むすべての生成ファイルを再生成します。リポジトリのファイルが変わるのは、すべての手順が成功した場合だけです。再生成には Node.js が不要です。詳しくは [コードの生成と検査](development.md#コードの生成と検査) で説明します。

Linux x86_64 で再生成します。

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/codegen.sh generate
```

macOS で Docker を使って再生成します。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh scripts/codegen.sh generate
```

### パッケージの検査

パッケージの型検査・lint・テストを実行します。

```sh
(cd generated/blood && blood check)
(cd generated/blood && blood lint)
(cd generated/blood && blood test --dev)
(cd generated/blood && blood test --release)
```

### 照合の実行

`scripts/observe-blood.sh` は、指定したディレクトリに出力します。このディレクトリは、空であるかこのスクリプトの以前の出力を含む必要があります。以下のコマンドは、Git の管理対象外である `.work/blood` を使用します。

Linux x86_64 では、2つの段階を続けて実行します。

```sh
sh scripts/observe-blood.sh .work/blood
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-blood.sh .work/blood
```

macOS では観測をホストで実行し、検査を Docker で実行します。`toolchain/docker.sh` は170秒を超えるとコマンドを停止します。そのため次のコマンドは `correct` と `mutations` をそれぞれ8分割し、分割を1つずつ実行します。失敗した分割があれば、コマンドはその時点で停止します。

```sh
sh scripts/observe-blood.sh .work/blood
(
  set -e
  for part in correct mutations; do
    for i in 1 2 3 4 5 6 7 8; do
      LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh \
        sh scripts/check-blood.sh .work/blood "$part" "$i/8"
    done
  done
)
```

`scripts/check-blood.sh` の第2引数は、実行する検査の範囲を指定します。

- `correct`: 生成した Blood を検査
- `mutations`: 誤りを加えたすべての Blood を検査
- `decision-mutations`: 名前が `rule-` と `apply-` のどちらでも始まらないパッチを検査
- `rule-mutations`: 名前が `rule-` か `apply-` で始まるパッチだけを検査

第2引数を省略した場合、スクリプトは `correct` と `mutations` の検査を実行します。

第3引数の `I/N` は、I 番目から N 個おきのモジュールかパッチを検査します。170秒以内に終わらない検査は、この引数で分割してください。`scripts/observe-blood.sh` は、ディレクトリの後に同じ2つの引数 `correct` か `mutations`、続けて `I/N` を受け取ります。`mutations` を指定すると、この分割に含まれるパッチだけを観測します。

コンテナがマウントするのはリポジトリと Lyren だけで、どちらも読み取り専用です。そのため出力ディレクトリはリポジトリ内に置き、相対パスで指定してください。

## 制限事項

- 検査は、`rule`・`apply`・`judge_access`・`grant_access`・`apply_grant` を代表的な入力でのみ `spec/` と比較します。検査は全入力での一致を保証しません。
- 検査は、代表的な入力が Blood の全分岐を実行するかを測定していません。TypeScript の分岐は `codegen/coverage.test.ts` が測定します。
- 検査は、観測用のプログラムと証明モジュールを生成する `codegen/observe-blood.ts`・`codegen/observe-native.ts`・`codegen/proofs.ts` が正しいことを前提とします。`codegen/inventory.ts`、`generated/program/exchange.json` の宣言、代表的な入力、Blood のコンパイラが正しいことも前提とします。
- 識別子の比較は `==` を使用しており、定数時間であることを保証しません。
- `apply` は、イベントのたびに2つの `Map` テーブルを複製します。
- 規則は認可コードとトークンの値を作成しません。推測されにくい値は、ホスト側のプログラムが作成する必要があります。
- `as_str()` と `hash()` の結果からは、識別子の値が漏れる可能性があります。これらの結果の出力先は呼び出し側で管理してください。
- Blood はまだ 0.0 系の pre-alpha です。Blood の版が変わると、生成したコードがコンパイルできなくなる可能性があります。
