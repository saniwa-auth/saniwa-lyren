# 検証

[English](../verification.md) | 日本語

この文書では、`scripts/check.sh` が正本の規則を検査する方法を説明します。このスクリプトが規則の誤りを検出することを確認する方法も説明します。

## 検査の範囲

`scripts/check.sh` は次の検査を実行します。実行方法は[開発](development.md)で説明しています。

- `spec/` の規則の型検査
- `proofs/` にある[定理](properties.md)の検証
- 規則に誤りを加えると検査が不合格になることを確認する変異テスト

## 変異テスト

変異テストは、パッチで意図的に誤りを加えて検査が不合格になることを確認します。

[`mutations/spec/`](../../mutations/spec/) の各パッチは、正本の規則に誤りを加えます。テストはパッチごとに次の点を確認します。

- 指定した補題の証明が失敗すること
- 誤りを示す反例が型検査に合格すること

## コード生成の検査

生成器と生成したコードの検査は、[コード生成](code-generation.md)・[TypeScript のコード生成](code-generation-typescript.md)・[Rust のコード生成](code-generation-rust.md)・[Blood のコード生成](code-generation-blood.md)で説明しています。生成したコードと `spec/` を比較する方法は、[出力の検査](code-generation.md#出力の検査)で説明しています。
