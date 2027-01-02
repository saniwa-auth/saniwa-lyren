# 変異テスト

[English](README.md) | 日本語

このディレクトリには、意図的な小さな誤りを置いています。検査スクリプトは一時的なコピーに誤りを1つずつ加えて、検査が失敗することを確認します。すべてを合格にする壊れた検査は、通常の実行でも合格します。そのため、このテストがないと検査の故障に気付けません。スクリプトがリポジトリ本体にパッチを適用することはありません。

## ディレクトリ

- `spec/`: 規則の誤り。`proofs/` の定理の検査が失敗する必要があります。この失敗は、定理がその誤りを排除できる強さを持つことを示します。各 `.patch` には同じ名前の `.lyr` ファイルがあります。このファイルは、変更後の規則が実際に誤った動作をすることを反例で証明します。
- `readback/`: 生成器が規則を読み取る処理の誤り。読み取った結果と `spec/` を比較する証明が失敗する必要があります。`drop-declaration` は、定数をその証明と一緒に削除します。証明した名前と `generated/program/exchange.json` の比較が、この欠落を検出する必要があります。
- `typescript/`・`rust/`・`blood/`: 生成コードの誤り。`spec/` との比較が失敗する必要があります。名前が `rule-` か `apply-` で始まるファイルは、状態遷移を変更します。ほかのファイルは個別の判定を変更します。
- `standards/`: `standards/` の宣言と、生成した対応表の誤りと、どの命題や証拠も使わない規則。`scripts/check-standards.sh` が失敗する必要があります。

プラグインのモデルの変異は [`plugins/mutations/`](../plugins/mutations/) にあります。

## スクリプト

- `scripts/check.sh`: `spec/`
- `scripts/check-codegen.sh`: `readback/` と、`typescript/` の個別の判定
- `scripts/check-codegen-rules.sh`: `typescript/` の状態遷移
- `scripts/observe-rust.sh` と `scripts/check-rust.sh`: `rust/`
- `scripts/observe-blood.sh` と `scripts/check-blood.sh`: `blood/`
- `scripts/check-standards.sh`: `standards/`

スクリプトは、想定したエラーが出たことも確認します。Lyren の容量の上限など、別の原因による失敗は検出と数えません。

## パッチを適用できなくなった場合

規則や生成コードを変更すると、パッチを適用できなくなることがあります。この場合、検査は途中で停止します。新しいコードに同じ誤りを加えるパッチを作り直してください。パッチを追加する場合は、スクリプトが想定する失敗を名前ごとに列挙しているかを確認します。列挙している場合は、追加したパッチの想定もスクリプトに加えます。

コマンドは [開発](../docs/ja/development.md) で説明しています。
