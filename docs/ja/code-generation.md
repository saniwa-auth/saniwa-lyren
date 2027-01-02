# コード生成

[English](../code-generation.md) | 日本語

この文書では、Lyren で書いた規則から実装を生成するしくみを説明します。対象は、出力するすべての言語に共通する部分です。

## 対象の言語

次の順に対応する予定です。

1. Rust
2. Blood
3. TypeScript

Go と Java への対応は後の課題です。現時点で生成できる言語は TypeScript・Rust・Blood です。TypeScript と Rust は TypeScript で書いた生成器が出力します。Blood は `codegen/lyren/` にある Lyren で書いた生成器が出力します。言語ごとの内容は次の文書で説明します。

- [TypeScript のコード生成](code-generation-typescript.md)
- [Rust のコード生成](code-generation-rust.md)
- [Blood のコード生成](code-generation-blood.md)

## 全体の流れ

```mermaid
flowchart TD
    spec["spec/ の規則"] -->|検査してエクスポート| terms["検査済みの項"]
    terms --> generator["生成器 codegen/main.ts"]
    declarations["codegen/representation.ts の宣言"] --> generator
    generator --> output["生成コード<br>TypeScript と Rust"]
    generator --> program["宣言の JSON<br>generated/program/"]
    generator --> readback["Lyren に逆変換した規則"]
    readback --> reading["読み取りの検査: spec/ と等しいことを証明"]
    spec --> reading
    output --> comparison["出力の検査: 実行結果を spec/ と比較"]
    terms --> lyrenGenerator["Lyren 版の生成器<br>codegen/lyren/main_lower.lyr と main_blood.lyr"]
    lyrenDeclarations["codegen/lyren/representation.lyr の宣言"] --> lyrenGenerator
    lyrenGenerator --> blood["生成した Blood<br>generated/blood/"]
    blood --> comparison
    program --> comparison
    spec --> comparison
```

2つの検査の合否は、どちらも Lyren の型検査器が判定します。`scripts/check-codegen.sh` は読み取りの検査を実行し、生成した TypeScript の `check_redirect`・`check_client`・`check_verifier`・`check_issue`・`decide` を全入力で比較します。代表的な入力での TypeScript の比較は `scripts/check-codegen-rules.sh` が実行します。Rust の出力の検査は `scripts/observe-rust.sh` と `scripts/check-rust.sh` が実行します。Blood の出力の検査は `scripts/observe-blood.sh` と `scripts/check-blood.sh` が実行します。コマンドは [開発](development.md) で説明します。

## 生成器の入力と出力

Lyren の型検査器は、検査済みの項を `lyr check --dependent --export` でエクスポートします。項は、規則の定義を構成する式です。生成器が Lyren のソースコードから読み取るのは、公開する宣言の名前と import だけです。

`codegen/main.ts` には次のサブコマンドがあります。`SPEC` は規則のディレクトリで、`WORK` は作業用のディレクトリです。

- `modules SPEC WORK`: 型検査器に渡すモジュールを `WORK` に用意
- `typescript SPEC WORK`: エクスポートから TypeScript を生成して標準出力に出力
- `rust SPEC WORK`: エクスポートから Rust を生成して標準出力に出力
- `readback SPEC WORK`: 読み取った規則を Lyren に逆変換して `WORK` の `readback.lyr` に出力
- `program SPEC WORK`: 生成器がエクスポートと `codegen/representation.ts` から得た宣言を JSON として標準出力に出力
- `standalone EXPORT`: 1つのエクスポートの宣言を、`codegen/representation.ts` を使わずに JSON として標準出力に出力

`modules` は `spec/` のモジュールをコピーし、次の2つのモジュールを追加します。

- `representation_fields.lyr`: レコードのフィールドを読み取る関数のモジュール。`spec/` の項のエクスポートに使用
- `representation_base.lyr`: `spec/` が使う標準ライブラリの import だけのモジュール。標準ライブラリの宣言と `spec/` の宣言の区別に使用

`scripts/generate.sh` は `modules`・エクスポート・コードの生成を順に実行します。生成する言語は引数の `typescript`・`rust`・`blood` のいずれかで指定し、省略した場合は `typescript` です。`blood` の場合、このスクリプトは `codegen/main.ts` でコードを生成しません。`lyr` で `codegen/lyren/main_lower.lyr` と `codegen/lyren/main_blood.lyr` をビルドし、2つのプログラムを実行します。

## 表現の宣言

Lyren の規則は、識別子と時刻を自然数で表現します。自然数だけでは値の種類を区別できないため、`codegen/representation.ts` で種類を宣言します。

このファイルは次の内容を宣言します。

- `records`: 各レコードフィールドの型
- `generated`: 生成の起点にする関数と定数
- `helpers`: 起点から呼び出される関数
- `primitives`: 生成器が固定の実装に置き換える関数
- `initial`: 初期状態の定数

数値型のレコードフィールドと関数引数は、次のいずれかの種類を持ちます。

- `authorization_code`
- `client_id`
- `token_id`
- `time`

生成器は次の関数をプリミティブとして扱います。

- `match_client`: 識別子の一致判定
- `timeliness_at`: 時刻の比較
- `put`: 表の更新

公開する関数・定数・レコードを `spec/` に追加する開発者は、このファイルにも宣言を追加する必要があります。Lyren 版の生成器は宣言を `codegen/lyren/representation.lyr` から読みます。そのため開発者は、このファイルにも同じ変更を加える必要があります。次の場合、生成器はエラーを報告します。

- 宣言が不足している場合
- `spec/` にないものをこのファイルが宣言している場合
- 規則が異なる種類の識別子を比較する場合
- 規則が識別子の大小を比較するか、識別子を計算に使う場合

## 対応する構文と対応しない構文

生成器は次のものに対応しています。

- コンストラクターの引数が0個または1個の直和型
- レコード
- レコードのフィールドとして持つ、数値から値への表
- 関数
- 場合分け
- 定数

生成器は次のものに対応していません。

- 再帰型
- 型パラメーター
- 乗算
- `opaque` の定義

対応していない項がある場合、生成器はエラーを報告して何も出力しません。

`codegen/unsupported/` には、Lyren の型検査には合格するものの生成器が拒否すべきサンプルがあります。各サンプルの1行目は、期待するエラーメッセージを示します。`scripts/check-codegen.sh` は、生成器が各サンプルをそのメッセージで拒否して何も出力しないことを確認します。

## 読み取りの検査

生成器は、読み取った規則を Lyren に逆変換します。Lyren の型検査器は、逆変換した各関数と各定数が全入力で正本の規則と等しいことを検証します。

3つのプリミティブは、この証明の対象外です。プリミティブは、生成したコードを代表的な入力で比較することだけで検査します。

`mutations/readback/` の各パッチは、逆変換した規則に誤りを加えます。`scripts/check-codegen.sh` は、パッチごとに定めた証明が失敗することを確認します。

## 出力の検査

Lyren の型検査器は、生成したコードの実行結果を `spec/` と比較します。比較に使う入力は対象によって異なります。

- `check_redirect`・`check_client`・`check_verifier`・`check_issue`・`decide`: 全入力
- `spec/` に由来するその他の関数と定数: 代表的な入力

代表的な入力は `codegen/cases.ts` で定義しており、すべての言語で共通です。

JSON が宣言する関数・定数・プリミティブのうち1つでも比較の対象に含まれていない場合、検査は失敗します。`spec/` の `judge` と `choose` は呼び出し元に展開されるため、検査はこの2つを名前では比較しません。

結果の表に、検査が比較しないキーがある場合も、検査は失敗します。TypeScript では、関数の呼び出しが入力を変更した場合も検査は失敗します。

検査は、`generated/typescript/exchange.ts`・`generated/rust/src/exchange.rs`・`generated/blood/exchange.blood` が生成器の出力と完全に一致することも確認します。確認するスクリプトは次のとおりです。

- TypeScript: `scripts/check-codegen.sh` と `scripts/check-codegen-rules.sh`
- Rust: `scripts/check-codegen.sh` と `scripts/observe-rust.sh`
- Blood: `scripts/check-codegen.sh` と `scripts/check-lyren-generator.sh`

`generated/rust/` の `Cargo.toml`・`rust-toolchain.toml`・`src/lib.rs`・`tests/` は開発者が手書きします。`generated/blood/` の `package.blood` と `exchange_tests.blood` も開発者が手書きします。

### 宣言の JSON

実行結果を比較するプログラムは、生成器を import しません。これらのプログラムは、型・関数のシグネチャ・表を `generated/program/` の JSON ファイルから読みます。生成コードの中の名前も、`codegen/names.ts` で独自に導きます。リポジトリは次のファイルをコミットします。

- `exchange.json`: 生成コードの宣言。代表的な入力の比較と分岐の網羅のテストがこのファイルを読みます
- `redemption.json` と `issue.json`: `spec/redemption.lyr` と `spec/issue.lyr` の宣言。全入力の比較がこの2つのファイルを読みます

次の検査は、コミットした JSON ファイルと生成器の出力の違いを検出します。

- `scripts/check-codegen.sh`: 3つのファイルすべて
- `scripts/check-codegen-rules.sh` と `scripts/observe-rust.sh`: `exchange.json`
- `pnpm test`: `exchange.json` と `redemption.json`。`codegen/testdata/` のエクスポートを使います

生成器が JSON に宣言を書き漏らす可能性があります。そのため代表的な入力を比較するプログラムは、生成コードと `exchange.json` の対応も検査します。

- TypeScript: JSON が宣言していない値をモジュールが export している場合、検査は失敗します。識別子と時刻の作成関数は例外です
- Rust: JSON が宣言していない公開関数、関数・構造体・列挙型以外の公開項目、未知の公開メソッドのどれかがコードにある場合、検査は失敗します。関数が `Result` を返すかどうかがコードと JSON で異なる場合も、検査は失敗します
- Blood: JSON が宣言していない公開関数か未知の形の項目がコードにある場合、検査は失敗します。識別子と時刻の作成関数と値を読む関数は例外です。関数が失敗しうるかどうかがコードと JSON で異なる場合も、検査は失敗します。失敗しうる関数は、コードでは `fails` を持ちます

この3つの検査は、JSON の型・コンストラクター・フィールド・引数の型を生成コードと比較しません。そのため、JSON が宣言していない公開の構造体か列挙型があっても、Rust の検査は失敗しません。

コマンドは [宣言の JSON の再生成](development.md#宣言の-json-の再生成) で説明します。

検査が保証しない範囲は [制限事項](limitations.md) で説明します。
