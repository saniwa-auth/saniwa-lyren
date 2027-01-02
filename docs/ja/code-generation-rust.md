# Rust のコード生成

[English](../code-generation-rust.md) | 日本語

## 概要

生成器は Lyren の規則から Rust のコードを生成します。Rust と TypeScript の生成には同じ中間表現を使用します。規則の読み取り方法とその証明は[コード生成](code-generation.md)で説明しています。`codegen/representation.ts` の宣言も同じ文書で説明しています。

`generated/rust/` のクレートの名前は `saniwa-lyren-exchange` です。このクレートは依存するクレートを持たず、規則の型と `check_redirect`・`check_client`・`check_verifier`・`check_issue`・`decide`・`rule`・`apply`・`initial` の各関数を提供します。`rule` と `apply` が使う関数と、プリミティブの実装も公開します。

生成器が出力するのは `src/exchange.rs` だけです。`Cargo.toml`、`rust-toolchain.toml`、`src/lib.rs`、`tests/` は開発者が手書きします。このプロジェクトはクレートを crates.io に公開しません。

## API

### 型

- `AuthorizationCode`、`ClientId`、`TokenId`、`SessionId` は識別子を表すそれぞれ別の newtype です。各型の `new` 関数は、空文字列に対して `Err(EmptyIdentifier)` を返します。
- 識別子の `Debug` 出力は値を含みません。`as_str` メソッドは値を返します。値の出力先は呼び出し側で管理してください。
- `Time` と `Duration` は別の型で、それぞれ `u64` を保持します。時刻と期間の和が `u64` の範囲を超える場合、`check_lifetime` と `grant_access` は `Err(TimeOverflow)` を返します。
- `State` は時刻と2つの `BTreeMap` テーブルを保持します。`codes` に存在しないキーは `CodeState::Absent` を意味します。`tokens` に存在しないキーは `TokenSlot::NoToken` を意味します。`state_codes_at` 関数と `state_tokens_at` 関数は、この既定値を適用してテーブルを読み取ります。
- `AccessState` は、アクセストークンの有効条件とセッションの状態を2つの `BTreeMap` テーブルで保持します。存在しないキーは `TermsSlot::NoTerms` か `SessionStatus::UnknownSession` を意味します。
- 規則の直和型は列挙型です。生成した `match` 式には `_` の分岐がありません。列挙型には `#[non_exhaustive]` を付けていません。そのため規則の値が増えると、呼び出し側の `_` の分岐がない `match` 式は新しい値に対応するまでコンパイルできません。
- クレートは `unsafe` のコードを禁止しています。

### 関数

規則から生成した関数は引数を参照で受け取り、新しい値を返します。これらの関数は引数を変更しません。

- `check_redirect` は OAuth の区分と `redirect_uri` の比較結果を受け取り、`RedirectCheck` を返します。
- `check_client` はクライアントの比較結果・クライアントの種類・クライアント認証の結果を受け取り、`ClientCheck` を返します。
- `check_verifier` は OAuth の区分・クライアントの種類・`code_challenge` の有無・`code_verifier` の比較結果を受け取り、`VerifierCheck` を返します。
- `check_issue` は OAuth の区分・クライアントの種類・`code_challenge` の有無・`nonce` の有無を受け取り、`IssueCheck` を返します。
- `decide` は `ClientCheck`・`RedirectCheck`・`VerifierCheck` を含むリクエストの事実を受け取り、`Redemption` を返します。
- `rule` は状態とコマンドを受け取ります。戻り値の `Verdict` は、応答と最大1つのイベントを保持します。
- `apply` は状態とイベントを受け取り、新しい状態を返します。`Err(TimeOverflow)` を返すのは `apply` だけです。時刻が `u64::MAX` を超える場合に、`apply` はこのエラーを返します。
- `initial` は、時刻が0でテーブルが空の状態を返します。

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

`scripts/observe-rust.sh` は、`codegen/testdata/` の `exchange.exp` と `standard.exp` から Rust を生成します。これらのファイルと Lyren の型検査器のエクスポートとの一致は、`scripts/check-codegen.sh` が確認します。そのため `spec/` の変更でエクスポートが変わる場合は、`codegen/testdata/` のファイルも更新する必要があります。

`scripts/observe-rust.sh` は、観測用のプログラムと証明モジュールを `generated/program/exchange.json` から作ります。その前にこのスクリプトは、このファイルが生成器の出力と一致することと、生成した Rust の[すべての公開関数を宣言している](code-generation.md#宣言の-json)ことを確認します。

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

`src/exchange.rs` の更新が必要な変更では、[宣言の JSON](development.md#宣言の-json-の再生成) の更新も必要になることがあります。

以下のコマンドは出力を一時ファイルに書き込んだ後、そのファイルを生成先に移動します。出力先に直接リダイレクトすると、生成器が実行される前にファイルが空になります。

Linux x86_64 で再生成します。

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/generate.sh rust > generated/rust/src/exchange.rs.tmp &&
  mv generated/rust/src/exchange.rs.tmp generated/rust/src/exchange.rs
```

macOS で Docker を使って再生成します。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" LYREN_IMAGE=node:24-bookworm sh toolchain/docker.sh sh scripts/generate.sh rust > generated/rust/src/exchange.rs.tmp &&
  mv generated/rust/src/exchange.rs.tmp generated/rust/src/exchange.rs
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

macOS では観測をホストで実行し、検査を Docker で実行します。

```sh
sh scripts/observe-rust.sh .work/rust
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-rust.sh .work/rust
```

コンテナがマウントするのはリポジトリと Lyren だけで、どちらも読み取り専用です。そのため出力ディレクトリはリポジトリ内に置き、相対パスで指定してください。

`toolchain/docker.sh` は、170秒を超えるとコマンドを停止します。実行が遅い環境では、検査を2つに分けて実行してください。引数 `correct` は生成した Rust を検査し、引数 `mutations` は誤りを加えた Rust を検査します。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-rust.sh .work/rust correct
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-rust.sh .work/rust mutations
```

## 制限事項

- 検査は、`rule` と `apply` を代表的な入力でのみ `spec/` と比較します。検査は全入力での一致を保証しません。
- 検査は、代表的な入力が Rust の全分岐を実行するかを測定していません。TypeScript の分岐は `codegen/coverage.test.ts` が測定します。
- 検査は、観測用のプログラムと証明モジュールを生成する `codegen/observe-rust.ts` と `codegen/proofs.ts` が正しいことを前提とします。この2つのプログラムが import する `codegen/` のほかのファイルも、正しいことを前提とします。`generated/program/exchange.json` の宣言、代表的な入力、`rustc` についても同じです。
- 識別子の比較は定数時間ではありません。
- `apply` は、イベントのたびに2つのテーブル全体を複製します。
