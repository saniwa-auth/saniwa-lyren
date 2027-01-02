# saniwa-lyren

[English](README.md) | 日本語

このプロジェクトの目的は、標準仕様への準拠と実装の自由度を両立した OpenID Provider を構築できるようにすることです。

saniwa-lyren は、この目的に向けた実験的なプロジェクトです。認可サーバーの規則を [Lyren](https://github.com/lyren-lang/lyren) で直接記述し、規則の性質を同じ言語で証明します。正本は Lyren で書いた規則です。実装は規則から生成します。

## 現在の対応範囲

規則の対象は OAuth の一部で、認可コードの発行と交換、アクセストークンを受理するかの判定、およびクライアントの登録と認可リクエストのリダイレクトの判定です。発行の判定が確認するのは、PKCE を省略できるかと、コードが使用中でないかだけです。認可リクエストのその他の内容は確認しません。`redirect_uri` の扱いと PKCE を省略できるかどうかは、認可コードの発行時に記録した区分に従います。区分は OAuth 2.0 と、草案段階の OAuth 2.1 の2つです。規則はアクセストークンの有効期間も制限します。

現在提供しているもの:

- 認可コードの発行と交換の規則、ID トークンの一部のクレームの規則と、Lyren で検証済みの証明
- 規則から生成した TypeScript・Rust・Blood
- 標準仕様の要求の宣言と、その一部に対する命題と証明。宣言から生成した対応表も含む
- [クライアントの定義を検査する](docs/ja/client-definitions.md) CLI。ソースからビルドして使用する
- 評価用の OpenID Provider の[デモ](docs/ja/demo.md)。本番の認証には使用できません。デモが生成した TypeScript を使うのは、認可コードの発行と交換・認可リクエストの `client_id` と `redirect_uri` の確認・アクセストークンを受理するかの判定だけです。その他の規則は手書きで、証明の対象外です

今後提供する予定のもの:

- **動作する認可サーバー。** 現時点では、saniwa-lyren を認可サーバーや OpenID Provider として利用することはできません。
- ID トークンの利用者・認証の時刻・セッションについての証明付きの規則
- 認可リクエストの残りの検査と、セッション・ログイン・ログアウトの証明付きの規則
- 生成コードのライブラリの公開。[ライブラリ](docs/ja/libraries.md)は準備済みですが未公開のため、まだ導入できません
- CLI の配布と、保存プラグインと他の実装を検証する CLI の機能

予定している作業とその順序は[ロードマップ](https://github.com/saniwa-auth/saniwa-lyren/issues/27)に記載しています。

証明の対象は Lyren の規則であり、生成したコードではありません。検査スクリプトは、生成した状態遷移を代表的な入力だけで規則と比較します。そのため、すべての入力で両者が一致することは保証されません。制限の全項目は[制限事項](docs/ja/limitations.md)に記載しています。

## 証明済みの性質

- 同じ認可コードは、1回しか交換されません。
- 使用済みの認可コードの再提示が記録されると、そのコードから発行したすべてのトークンは失効します。
- 発行先ではないクライアントが認可コードを提示しても、状態は変わりません。
- 期限切れで未使用の認可コードを提示しても、状態は変わりません。
- 失効したアクセストークン、期限切れのアクセストークン、終了したセッションのアクセストークンは拒否されます。

同時に届くリクエストは、別のモデルで扱います。このモデルでは所定の要件を満たすどの保存方式でも、同じ認可コードの交換に成功するリクエストは最大1つです。モデルは、条件付き更新の途中にほかの操作が割り込まないことを前提とします。保存の実装は証明の対象外です。詳細は[プラグインの検証](docs/ja/plugin-verification.md)で説明しています。

主な定理と成立条件は[性質](docs/ja/properties.md)に記載しています。

## しくみ

![コード生成と検証の流れ。人が標準仕様と命題を比較し、Lyren は規則の証明が命題を示すことを検査する。Lyren で実装した生成器は規則から TypeScript・Rust・Blood を生成し、Lyren は生成器の読み取り結果と生成コードの出力を規則と照合する。](docs/images/flow.ja.svg)

`spec/` の規則が正本です。`codegen/lyren/` の生成器は、Lyren で書いたプログラムです。生成器は Lyren の型検査器がエクスポートした規則を読み取り、TypeScript・Rust・Blood を出力します。

結果は次の方法で検査します。

- **標準仕様への適合:** 命題は標準仕様の要求を表し、証明は規則が命題を満たすことを示します。現在の命題は、どれも要求の一部だけを対象にします。命題と標準仕様は人が比較します。このプロジェクトの設計判断と、選択肢ごとの影響も宣言しており、その一部には命題と証明があります。詳細は[標準仕様の宣言](docs/ja/standards.md)で説明しています。
- **読み取りの検査:** 生成器が読み取った規則と `spec/` の規則が等しいことを、Lyren で証明します。
- **出力の検査:** 生成コードの実行結果と規則を、Lyren で比較します。詳細は[コード生成](docs/ja/code-generation.md)で説明しています。

## 証明の検査

コマンドはリポジトリのルートディレクトリで実行します。

macOS で必要なものは Docker・`curl`・`tar` です。さらに `sha256sum` か `shasum` のいずれかも必要です。

```sh
sh toolchain/install.sh "$HOME/lyren"
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh
```

Linux x86_64 で必要なものは `curl`・`git`・`sha256sum`・`tar` です。

```sh
sh toolchain/install.sh "$HOME/lyren"
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check.sh
```

変異テストは、意図的に加えた誤りのエラーを出力します。最後の行が `OK` であれば検査は合格です。

このコマンドが検査するのは、`spec/` の規則と `proofs/` の定理です。標準仕様に関する命題、同時リクエストのモデル、生成コードは別のスクリプトで検査します。コマンドは[開発](docs/ja/development.md)で説明しています。

## ドキュメント

- [性質](docs/ja/properties.md): モデルと証明済みの定理
- [規則](docs/ja/rules.md): 規則の構成・応答・判定
- [クライアントの定義](docs/ja/client-definitions.md): IdP の設定とクライアントの宣言、およびそれを検査する CLI
- [検証](docs/ja/verification.md): 規則の検査と変異テスト
- [プラグインの検証](docs/ja/plugin-verification.md): 保存方式のモデル・要件・定理
- [標準仕様の宣言](docs/ja/standards.md): 標準仕様の要求・設計判断・命題・対応表
- [コード生成](docs/ja/code-generation.md): 生成器とその検査
- [TypeScript のコード生成](docs/ja/code-generation-typescript.md): 型・検査・再生成
- [Rust のコード生成](docs/ja/code-generation-rust.md): API・検査・再生成
- [Blood のコード生成](docs/ja/code-generation-blood.md): API・検査・再生成
- [ライブラリ](docs/ja/libraries.md): 生成コードのパッケージ・版・公開の手順
- [デモ](docs/ja/demo.md): OpenID Provider のデモ・実行方法・検証の範囲
- [制限事項](docs/ja/limitations.md): モデルと検査の対象外となる事項
- [開発](docs/ja/development.md): ディレクトリ構成・コマンド・CI

## ライセンス

saniwa-lyren は [MIT License](LICENSE) で公開しています。
