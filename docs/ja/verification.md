# 検証

[English](../verification.md) | 日本語

この文書では、手書きの判定と正本の規則を照合する方法を説明します。検査が規則の誤りを検出することを確認する方法も説明します。

## 検査の範囲

`scripts/check.sh` は次の検査を実行します。実行方法は[開発](development.md)で説明しています。

- `spec/` の規則の型検査
- 手書きの判定と `spec/` の照合
- `proofs/` にある[定理](properties.md)の検証
- 判定や規則に誤りを加えると検査が不合格になることを確認する変異テスト

## 2つの方言と手書きの判定

Lyren には、証明用の方言 `dependent` と実行用の方言 `full` があります。2つの方言はモジュールを共有できません。そのため、[`runtime/redemption.lyr`](../../runtime/redemption.lyr) には [`decide`](rules.md#判定関数-decide) を実行用の方言で手書きしています。

## 規則との照合

検査は、手書きの `decide` と `spec/` の `decide` の結果を全144通りの入力で比較します。この検査を「規則との照合」と呼びます。照合の対象は `decide` だけです。手書きの実行用コードには `check_client`・`check_redirect`・`check_verifier`・`check_issue` がありません。手順は次のとおりです。

1. [`runtime/main.lyr`](../../runtime/main.lyr) が、すべての入力について実行用の判定を評価します。
2. 同じプログラムが、結果を `dependent` 方言の表として出力します。
3. `dependent` の型検査器が、表と `spec/` の一致を示す [`conformance/`](../../conformance/) の証明を検証します。

## 変異テスト

変異テストは、パッチで意図的に誤りを加えて検査が不合格になることを確認します。

### 実行用の判定

[`mutations/runtime/`](../../mutations/runtime/) の各パッチは、実行用の判定に誤りを加えます。変更後の判定が、規則との照合で不合格になることを確認します。

### 正本の規則

[`mutations/spec/`](../../mutations/spec/) の各パッチは、正本の規則に誤りを加えます。テストはパッチごとに次の点を確認します。

- 指定した補題の証明が失敗すること
- 誤りを示す反例が型検査に合格すること

## コード生成の検査

生成器と生成したコードの検査は、[コード生成](code-generation.md)・[TypeScript のコード生成](code-generation-typescript.md)・[Rust のコード生成](code-generation-rust.md)・[Blood のコード生成](code-generation-blood.md)で説明しています。
