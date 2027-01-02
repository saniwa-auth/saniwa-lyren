# Rust のコード生成

[English](../code-generation-rust.md) | 日本語

## 概要

生成器は Lyren の規則から Rust のコードを生成します。TypeScript・Rust・Blood の生成には同じ中間表現を使用します。規則の読み取り方法とその証明は[コード生成](code-generation.md)で説明しています。`codegen/lyren/representation.lyr` の宣言も同じ文書で説明しています。

`generated/rust/` のクレートの名前は `saniwa-lyren-exchange` です。このクレートは依存するクレートを持たず、規則の型と `check_redirect`・`check_client`・`check_verifier`・`check_issue`・`decide`・`rule`・`apply`・`initial`・`judge_client`・`judge_uri`・`check_request` の各関数を提供します。`rule` と `apply` が使う関数と、プリミティブの実装も公開します。

生成器が出力するのは `src/exchange.rs` だけです。`Cargo.toml`、`rust-toolchain.toml`、`src/lib.rs`、`tests/` は開発者が手書きします。このプロジェクトは、この名前のクレートを公開しません。まだ公開していない `saniwa-oauth` クレートが、生成した `exchange.rs` を含む予定です。詳しくは[ライブラリ](libraries.md)で説明しています。

## API

### 型

- `AuthorizationCode`・`ClientId`・`TokenId`・`NonceValue`・`SessionId`・`UserId`・`LoginId`・`LogoutId`・`BrowserId`・`AttemptSource`・`AttemptPair` は識別子を表すそれぞれ別の newtype です。各型の `new` 関数は、空文字列に対して `Err(EmptyIdentifier)` を返します。
- 識別子の `Debug` 出力は値を含みません。`as_str` メソッドは値を返します。値の出力先は呼び出し側で管理してください。
- `Time` と `Duration` は別の型で、それぞれ `u64` を保持します。
- `State` は時刻と2つの `BTreeMap` テーブルを保持します。`codes` に存在しないキーは `CodeState::Absent` を意味します。`tokens` に存在しないキーは `TokenSlot::NoToken` を意味します。`state_codes_at` 関数と `state_tokens_at` 関数は、この既定値を適用してテーブルを読み取ります。
- `AccessState` は、アクセストークンの有効条件とセッションの状態を2つの `BTreeMap` テーブルで保持します。存在しないキーは `TermsSlot::NoTerms` か `SessionStatus::UnknownSession` を意味します。
- 規則の直和型は列挙型です。生成した `match` 式には `_` の分岐がありません。列挙型には `#[non_exhaustive]` を付けていません。そのため規則の値が増えると、呼び出し側の `_` の分岐がない `match` 式は新しい値に対応するまでコンパイルできません。
- `LoginState` は、セッション、ログイン、コードの紐づけを3つの `BTreeMap` テーブルで保持します。`SessionRecord` はセッションの同意を `BTreeMap` で保持します。存在しないキーは `SessionSlot::NoSession`、`LoginSlot::NoLogin`、`BindingSlot::NoBinding`、`ConsentMark::NotConsented` のいずれかを意味します。
- `Count` と `Round` は別の型で、それぞれ `u64` を保持します。各型は `new` 関数と `get` 関数を持ちます。
- `TimeOverflow` は、計算結果が `u64` の範囲を超えたことを表すエラー型です。時刻と期間の和がこの範囲を超える場合に、`check_lifetime` と `grant_access` は `Err(TimeOverflow)` を返します。時刻・`Count`・`Round` に1を足した結果がこの範囲を超える場合にも、関数は `Err(TimeOverflow)` を返します。`TimeOverflow` という型の名前は回数と世代を含みません。
- `AttemptState` は、送信元の記録と組の記録を2つの `BTreeMap` テーブルで保持します。存在しないキーは `TallySlot::NoTally` を意味します。`attempt_state_sources_at` 関数と `attempt_state_pairs_at` 関数は、この既定値を適用してテーブルを読み取ります。
- トレイト `Identifier` を実装するのは識別子の型と `Round` だけです。
- クレートは `unsafe` のコードを禁止しています。

### 関数

規則から生成した関数は引数を参照で受け取り、新しい値を返します。これらの関数は引数を変更しません。

- `check_redirect` は OAuth の区分と `redirect_uri` の比較結果を受け取り、`RedirectCheck` を返します。
- `check_client` はクライアントの比較結果・クライアントの種類・クライアント認証の結果を受け取り、`ClientCheck` を返します。
- `check_verifier` は OAuth の区分・クライアントの種類・`code_challenge` の有無・`code_verifier` の比較結果を受け取り、`VerifierCheck` を返します。
- `check_issue` は OAuth の区分・クライアントの種類・`code_challenge` の有無・`nonce` の有無を受け取り、`IssueCheck` を返します。
- `decide` は `ClientCheck`・`RedirectCheck`・`VerifierCheck` を含むリクエストの事実を受け取り、`Redemption` を返します。
- `rule` は状態とコマンドを受け取ります。戻り値の `Verdict` は、応答と最大1つのイベントを保持します。
- `apply` は状態とイベントを受け取り、新しい状態を返します。時刻が `u64::MAX` を超える場合に、`apply` は `Err(TimeOverflow)` を返します。
- `initial` は、時刻が0でテーブルが空の状態を返します。
- `match_number` は同じ型の2つの識別子か2つの `Round` の値を受け取り、`NumberMatch` を返します。2種類の識別子・`Time`・`Count` を渡す呼び出しはコンパイルできません。
- `login_rule` は状態、ログインの状態、セッションの制限、ログインのコマンドを受け取り、`LoginVerdict` を返します。時刻が `u64::MAX` を超える場合に、`login_rule` は `Err(TimeOverflow)` を返します。
- `apply_login` はログインの状態と `LoginEffect` を受け取り、新しいログインの状態を返します。`initial_login` は、テーブルが空のログインの状態を返します。
- `logout_rule` は状態、ログアウトの状態、ログアウトの確認の有効期間、ログアウトのコマンドを受け取り、`LogoutVerdict` を返します。時刻が `u64::MAX` を超える場合に、`logout_rule` は `Err(TimeOverflow)` を返します。
- `apply_logout` はログアウトの状態と `LogoutVerdict` を受け取り、新しいログアウトの状態を返します。
- `exchange_for_user` と `judge_bearer` は、利用者がセッションと一致しないコードとトークンを拒否します。
- `answer_userinfo` は `judge_bearer` と同じ引数を受け取り、`UserinfoReply` を返します。`UserinfoReply` は、受理したトークンの利用者を保持します。
- `metadata_of` は `BasicSupport` と `PublicClientSupport` を受け取り、`MetadataReply` を返します。サーバーがどちらの認証方式も受け付けない場合に、`metadata_of` は `MetadataRejected` を返します。
- `issue_noted` は状態と `NotedIssuance` を受け取り、判定と nonce を持つ `NotedVerdict` を返します。`apply_noted` は ID トークンの状態と `NotedVerdict` を受け取り、新しい ID トークンの状態を返します。
- `respond` は ID トークンの状態、ログインの状態、`IdentityRequest` を受け取り、`TokenResponse` を返します。`respond` は、時刻が `u64::MAX` を超える場合に `Err(TimeOverflow)` を返します。`apply_response` は ID トークンの状態と `TokenResponse` を受け取り、新しい ID トークンの状態を返します。
- `initial_identity` は、初期状態の `State` と、nonce の空の `BTreeMap` を持つ ID トークンの状態を返します。存在しないキーは `NonceSlot::NoNonce` を意味します。
- `attempt_rule` は状態・試行の状態・`AttemptLimits`・`AttemptCommand` を受け取り、`AttemptVerdict` を返します。期間の終わり・回数・世代が `u64::MAX` を超える場合に、`attempt_rule` は `Err(TimeOverflow)` を返します。
- `apply_attempt` は試行の状態と `AttemptVerdict` を受け取り、新しい試行の状態を返します。`initial_attempts` は、テーブルが空の試行の状態を返します。

### 使用例

次のプログラムは、認可コードを発行した後にそのコードを交換します。

```rust
use saniwa_lyren_exchange::*;

fn step(state: State, command: &Command) -> Result<(State, Reply), TimeOverflow> {
    let verdict = rule(&state, command);
    let next = match &verdict.outcome {
        Outcome::NoEvent => state,
        Outcome::Happened(event) => apply(&state, event)?,
    };
    Ok((next, verdict.reply))
}

fn main() {
    let code = AuthorizationCode::new("code-1".to_string()).expect("empty code");
    let client = ClientId::new("client-1".to_string()).expect("empty client");
    let token = TokenId::new("token-1".to_string()).expect("empty token");

    let issue = Command::IssueCode(Issuance {
        code: code.clone(),
        client: client.clone(),
        expires_at: Time::new(1),
        version: OauthVersion::Oauth20,
        challenge: CodeChallenge::WithChallenge,
        kind: ClientKind::Confidential,
        nonce: NoncePresence::WithNonce,
    });
    let (state, reply) = step(initial(), &issue).expect("time overflow");
    assert_eq!(reply, Reply::Accepted);

    let exchange = Command::ExchangeCode(Presentation {
        code,
        client,
        token,
        authentication: ClientAuthentication::Authenticated,
        redirect: RedirectMatch::SameRedirectUri,
        verifier: VerifierMatch::VerifierMatches,
    });
    let (_state, reply) = step(state, &exchange).expect("time overflow");
    assert_eq!(reply, Reply::Accepted);
}
```

## 規則との照合

照合のスクリプトは生成した Rust を実行し、Lyren の型検査器が各結果を `spec/` と比較します。比較に使う入力と失敗する条件は、コード生成の[出力の検査](code-generation.md#出力の検査)で説明しています。

照合は2段階で実行します。

1. 観測: `scripts/observe-rust.sh` は Node.js と Cargo を使用し、Lyren を使用しません。このスクリプトは生成した Rust を実行し、結果を Lyren の証明モジュールに書き出します。
2. 検査: `scripts/check-rust.sh` は Lyren だけを使用します。証明モジュールは Lyren の型検査器で検査します。

この2つのスクリプトは、次の点も確認します。

- `mutations/rust/` の各パッチで誤りを加えた Rust を、Lyren の型検査器が拒否すること。
- クレートを正しく使用する `codegen/misuse/accepted.rs` がコンパイルできること。
- `codegen/misuse/` のほかの各ファイルを、`rustc` が想定どおりのエラーで拒否すること。各ファイルは、`ClientId` を `AuthorizationCode` として渡すといった誤用を含みます。

`scripts/observe-rust.sh` はコミットした `generated/rust/src/exchange.rs` を実行し、生成器を実行しません。このファイルと `generated/program/exchange.json` が生成器の出力と完全に一致することは、`scripts/check-codegen.sh` が確認します。

`scripts/observe-rust.sh` は、観測用のプログラムと証明モジュールを `generated/program/exchange.json` から作ります。その前にこのスクリプトは、このファイルが生成した Rust の[すべての公開関数を宣言している](code-generation.md#宣言の-json)ことを確認します。

## 手順

次のツールが必要です。

- Node.js 24 以降
- `generated/rust/rust-toolchain.toml` で指定した版の Rust をインストールする `rustup`
- `git`
- `toolchain/install.sh` でインストールする Lyren
- macOS の場合は Docker

以下のコマンドは、リポジトリのルートディレクトリで実行してください。最初に Lyren をインストールします。

```sh
sh toolchain/install.sh "$HOME/lyren"
```

### 再生成

このコマンドは、`src/exchange.rs` と生成した TypeScript と生成した Blood と[宣言の JSON](code-generation.md#宣言の-json) を含むすべての生成ファイルを再生成します。リポジトリのファイルが変わるのは、すべての手順が成功した場合だけです。再生成には Node.js が不要です。詳しくは [コードの生成と検査](development.md#コードの生成と検査) で説明します。

Linux x86_64 で再生成します。

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/codegen.sh generate
```

macOS で Docker を使って再生成します。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh scripts/codegen.sh generate
```

### クレートの検査

指定した版の Rust をインストールした後、クレートの Clippy とテストを実行します。

```sh
(cd generated/rust && rustup toolchain install)
(cd generated/rust && cargo clippy --locked --all-targets -- -D warnings)
(cd generated/rust && cargo test --locked)
```

### 照合の実行

`scripts/observe-rust.sh` は、指定したディレクトリに出力します。このディレクトリは、空であるかこのスクリプトの以前の出力を含む必要があります。以下のコマンドは、Git の管理対象外である `.work/rust` を使用します。

Linux x86_64 では、2つの段階を続けて実行します。

```sh
sh scripts/observe-rust.sh .work/rust
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-rust.sh .work/rust
```

macOS では観測をホストで実行し、検査を Docker で実行します。`toolchain/docker.sh` は170秒を超えるとコマンドを停止します。そのため次のコマンドは `correct` と `mutations` をそれぞれ8分割し、分割を1つずつ実行します。失敗した分割があれば、コマンドはその時点で停止します。

```sh
sh scripts/observe-rust.sh .work/rust
(
  set -e
  for part in correct mutations; do
    for i in 1 2 3 4 5 6 7 8; do
      LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh \
        sh scripts/check-rust.sh .work/rust "$part" "$i/8"
    done
  done
)
```

`scripts/check-rust.sh` の第2引数は、実行する検査の範囲を指定します。

- `correct`: 生成した Rust を検査
- `mutations`: 誤りを加えたすべての Rust を検査
- `decision-mutations`: 名前が `rule-` と `apply-` のどちらでも始まらないパッチを検査
- `rule-mutations`: 名前が `rule-` か `apply-` で始まるパッチだけを検査

第2引数を省略した場合、スクリプトは `correct` と `mutations` の検査を実行します。

第3引数の `I/N` は、I 番目から N 個おきのモジュールかパッチを検査します。170秒以内に終わらない検査は、この引数で分割してください。`scripts/observe-rust.sh` は、ディレクトリの後に同じ2つの引数 `correct` か `mutations`、続けて `I/N` を受け取ります。`mutations` を指定すると、この分割に含まれるパッチだけを観測します。

コンテナがマウントするのはリポジトリと Lyren だけで、どちらも読み取り専用です。そのため出力ディレクトリはリポジトリ内に置き、相対パスで指定してください。

## 制限事項

- 検査は、`rule` と `apply` を代表的な入力でのみ `spec/` と比較します。検査は全入力での一致を保証しません。
- 検査は、代表的な入力が Rust の全分岐を実行するかを測定していません。TypeScript の分岐は `codegen/coverage.test.ts` が測定します。
- 検査は、観測用のプログラムと証明モジュールを生成する `codegen/observe-rust.ts` と `codegen/proofs.ts` が正しいことを前提とします。この2つのプログラムが import する `codegen/` のほかのファイルも、正しいことを前提とします。`generated/program/exchange.json` の宣言、代表的な入力、`rustc` についても同じです。
- 識別子の比較は定数時間ではありません。
- `apply` は、イベントのたびに2つのテーブル全体を複製します。
