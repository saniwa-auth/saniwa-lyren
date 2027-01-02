# コード生成

[English](../code-generation.md) | 日本語

この文書では、Lyren で書いた規則から実装を生成するしくみを説明します。対象は、出力するすべての言語に共通する部分です。

## 対象の言語

次の順に対応する予定です。

1. Rust
2. Blood
3. TypeScript

Go と Java への対応は後の課題です。現時点で生成できる言語は TypeScript・Rust・Blood です。言語ごとの内容は次の文書で説明します。

- [TypeScript のコード生成](code-generation-typescript.md)
- [Rust のコード生成](code-generation-rust.md)
- [Blood のコード生成](code-generation-blood.md)

## 全体の流れ

```mermaid
flowchart TD
    spec["spec/ の規則"] -->|検査してエクスポート| terms["検査済みの項"]
    terms --> generator["生成器 codegen/lyren/"]
    declarations["codegen/lyren/representation.lyr の宣言"] --> generator
    generator --> output["生成コード<br>TypeScript・Rust・Blood"]
    generator --> program["宣言の JSON<br>generated/program/"]
    generator --> readback["Lyren に逆変換した規則"]
    readback --> reading["読み取りの検査: spec/ と等しいことを証明"]
    spec --> reading
    output --> comparison["出力の検査: 実行結果を spec/ と比較"]
    program --> comparison
    spec --> comparison
```

2つの検査の合否は、どちらも Lyren の型検査器が判定します。`scripts/check-codegen.sh` は読み取りの検査を実行し、生成した TypeScript の `check_redirect`・`check_client`・`check_verifier`・`check_issue`・`decide` を全入力で比較します。代表的な入力での TypeScript の比較は `scripts/check-codegen-rules.sh` が実行します。Rust の出力の検査は `scripts/observe-rust.sh` と `scripts/check-rust.sh` が実行します。Blood の出力の検査は `scripts/observe-blood.sh` と `scripts/check-blood.sh` が実行します。コマンドは [開発](development.md) で説明します。

## 生成器の入力と出力

生成器は Lyren で書いたプログラムです。生成器は Lyren の型検査器のエクスポートを読み取り、TypeScript・Rust・Blood・JSON を出力します。生成には Node.js が不要です。

Lyren の型検査器は、検査済みの項を `lyr check --dependent --export` でエクスポートします。項は、規則の定義を構成する式です。生成器が Lyren のソースコードから読み取る内容は次の4つだけです。

- 公開する宣言の名前
- import
- レコードの定義
- 定数の型の名前

生成器は段ごとに別の実行ファイルです。`main_lower.lyr` が中間表現をテキストで出力し、後続の段はこのテキストを読み取ります。各実行ファイルのソースは `codegen/lyren/` にあります。`SPEC` は規則のディレクトリで、`WORK` は作業用のディレクトリです。`PROGRAM` は中間表現を格納したファイルです。

- `main_modules.lyr SPEC WORK`: 型検査器に渡すモジュールを `WORK` に用意
- `main_lower.lyr EXPORT [BASE SPEC]`: 中間表現を標準出力に出力。`BASE` と `SPEC` を指定した場合は、`SPEC` のソースの定義と `codegen/lyren/representation.lyr` の宣言を使用。`BASE` は `representation_base.lyr` のエクスポート。省略した場合は、この定義と宣言を使わずに1つのエクスポートを読み取り
- `main_rust.lyr PROGRAM`: Rust を標準出力に出力
- `main_typescript.lyr PROGRAM`: TypeScript を標準出力に出力
- `main_blood.lyr PROGRAM`: Blood を標準出力に出力
- `main_json.lyr PROGRAM`: 宣言を JSON として標準出力に出力
- `main_readback.lyr SPEC WORK PROGRAM`: 生成器が読み取った規則を Lyren に逆変換して `WORK` の `readback.lyr` に出力

`main_modules.lyr` は `spec/` のモジュールをコピーし、次の2つのモジュールを追加します。

- `representation_fields.lyr`: レコードのフィールドを読み取る関数のモジュール。`spec/` の項のエクスポートに使用
- `representation_base.lyr`: `spec/` が使う標準ライブラリの import だけのモジュール。標準ライブラリの宣言と `spec/` の宣言の区別に使用

`scripts/generate.sh OUT` は生成器をビルドしてエクスポートを作成します。このスクリプトは次のファイルをディレクトリ `OUT` に出力します。

- `OUT/generated/`: 生成コードと宣言の JSON
- `OUT/codegen/testdata/`: 規則の3つのエクスポート
- `OUT/work/`: エクスポート用のモジュールとそのエクスポートと `readback.lyr`

`scripts/generate.sh --tar` は、`generated/` と `codegen/testdata/` を tar アーカイブとして標準出力に出力します。リポジトリを読み取り専用でマウントするコンテナからファイルを取り出すときに使用できます。通常の開発では、代わりに [`scripts/codegen.sh`](development.md#コードの生成と検査) を実行します。

## 表現の宣言

Lyren の規則は、識別子・時刻・期間を自然数で表現します。自然数だけでは値の種類を区別できません。そのため生成器は、`spec/` のソースの定義と `codegen/lyren/representation.lyr` の宣言を組み合わせます。

生成器は、レコードの名前とフィールドの名前・順序・型を `spec/` のソースから読み取ります。受け付けるフィールドの型は次の3つだけです。

- `nat`: 数値
- 名前: その名前の型の値
- `nat -> 名前`: 数値から、その名前の型の値への表

`codegen/lyren/representation.lyr` に人が書く宣言は、次の7つです。

- `number_meanings`: 数値のフィールド名と意味の対応
- `key_meanings`: 表のフィールド名とキーの意味の対応
- `constructor_meanings`: 直和型のコンストラクター名と、そのコンストラクターが持つ数値の意味の対応
- `empty_values`: 初期状態の定数を持たないレコードの表ごとの、存在しないキーに対する値
- `primitives`: 生成器が固定の実装に置き換える関数
- `measured_functions`: 数値の引数を持つ関数と、その引数の意味
- `expanded_functions`: 生成器が呼び出し元に展開する関数

同じ名前のフィールドは、すべてのレコードで同じ意味を持ちます。数値の意味は次のいずれかです。

- `authorization_code`
- `client_id`
- `token_id`
- `nonce_value`
- `session_id`
- `user_id`
- `login_id`
- `logout_id`
- `browser_id`
- `attempt_source`
- `attempt_pair`
- `time_meaning`
- `duration_meaning`
- `count_meaning`
- `round_meaning`

`attempt_source` と `attempt_pair` は識別子の種類で、生成する型は `AttemptSource` と `AttemptPair` です。`count_meaning` は試行の回数かその上限で、生成する型は `Count` です。`round_meaning` は試行の記録の世代で、生成する型は `Round` です。

生成器は次の関数をプリミティブとして扱います。

- `match_client`: 識別子の一致判定
- `timeliness_at`: 時刻の比較
- `match_number`: 同じ種類の2つの識別子か2つの世代の一致判定。呼び出しごとの種類は、1つ目の引数の種類です
- `put`: 表の更新
- `room_under`: 回数が上限未満かどうかの判定
- `one_fewer`: 回数から1を引く減算。回数が0の場合は0のまま

生成器は次の内容を `spec/` から導きます。そのため `representation.lyr` はこれらを列挙しません。

- 生成する関数と定数: プリミティブと展開する関数を除く、公開するすべての関数と定数
- 初期状態: 型が表を持つレコードである公開の定数。初期状態は、存在しないキーに対する値を定めます。レコードが持てるこの定数は1つまでです

次の場合、生成器はエラーを報告します。

- 数値のフィールド・表のフィールド・数値の引数・コンストラクターが持つ数値のどれかに、意味の宣言がない場合
- レコードのフィールドが、受け付けない型を持つ場合
- `number_meanings` か `key_meanings` に、どのレコードも使わない対応がある場合
- `constructor_meanings` が、どの直和型にもないコンストラクターか、数値を持たないコンストラクターを指定する場合
- `spec/` にない関数の名前が `representation.lyr` にある場合
- 表の存在しないキーに対する値が、初期状態の定数にも `empty_values` にもない場合
- レコードの初期状態の定数が2つ以上ある場合
- `empty_values` が、どのレコードにもない表、初期状態の定数を持つレコードの表、または表の値の型の引数なしのコンストラクターでない値を指定する場合
- 規則の中の定数の表が、存在しないキーに対する値と異なる値を返す場合
- 規則が識別子でも世代でもない値を `match_number` に渡す場合
- 規則が異なる種類の識別子を比較する場合
- 規則が識別子の大小を比較するか、識別子を計算に使う場合
- 規則がある種類の数値を別の種類の数値として使う場合。例は、時刻を期間として使う場合と世代を回数として使う場合
- 規則が0以外の数を回数か世代として書く場合

## 対応する構文と対応しない構文

生成器は次のものに対応しています。

- コンストラクターの引数が0個または1個の直和型。引数は数値でもかまいません
- レコード
- レコードのフィールドとして持つ、数値から値への表。そのレコードをほかの値が持つ形も含みます
- 同じ式で1回更新した表の読み取り
- 関数
- 場合分け
- 定数
- 時刻への1の加算と、時刻への期間の加算
- 回数か世代としての数値の0
- 回数か世代への1の加算

回数と上限の比較には `room_under` を使います。回数から1を引く減算には `one_fewer` を使います。回数と世代への加算はあふれる可能性があります。この場合、生成したコードは時刻と同じように失敗します。

生成器は次のものに対応していません。

- 再帰型
- 型パラメーター
- 乗算
- 時刻どうしの加算と、時刻への1以外の数の加算
- 回数か世代としての0以外の数値
- 回数どうしの加算と、回数か世代への期間の加算
- 世代から1を引く減算
- 同じ式で2回以上更新した表の読み取り
- `opaque` の定義

対応していない項がある場合、生成器はエラーを報告して何も出力しません。

`codegen/unsupported/` には、Lyren の型検査には合格するものの生成器が拒否すべきサンプルがあります。各サンプルの1行目は、期待するエラーメッセージを示します。`scripts/check-lyren-generator.sh` の `lower-unsupported` は、生成器が各サンプルをそのメッセージで拒否して何も出力しないことを確認します。

## 読み取りの検査

生成器は、読み取った規則を Lyren に逆変換します。Lyren の型検査器は、逆変換した各関数と各定数が全入力で正本の規則と等しいことを検証します。`scripts/check-codegen.sh` は、この証明の名前が `generated/program/exchange.json` の関数と定数に一致することも確認します。逆変換した規則に欠落があると検査は失敗します。

6つのプリミティブは、この証明の対象外です。プリミティブは、生成したコードを代表的な入力で比較することだけで検査します。

この証明は、数値に宣言した意味が正しいことを確認しません。詳しくは [制限事項](limitations.md#検査が保証しないこと) を参照してください。

`mutations/readback/` の各ファイルは、逆変換した規則に誤りを加える変異を記述します。`codegen/mutate-readback.ts` は、宣言を名前で探し、宣言の中の1つの式を変更するか、指定された宣言を削除します。そのため、束縛変数の番号や宣言の位置が変わっても、ファイルの更新は不要です。式の中の `{b}` のような波括弧の名前は、任意の束縛変数を表します。各宣言がちょうど1つ存在し、宣言が対象の式をちょうど1つ含む場合だけ、変異は成功します。

`scripts/check-codegen.sh` は、変異ごとに定めた証明が失敗することを確認します。定数をその証明と一緒に削除する変異では、名前の比較がその定数の欠落を検出することを確認します。

## 出力の検査

Lyren の型検査器は、生成したコードの実行結果を `spec/` と比較します。比較に使う入力は対象によって異なります。

- `check_redirect`・`check_client`・`check_verifier`・`check_issue`・`decide`: 全入力
- クライアントの登録と認可リクエストを判定する、`spec/registration.lyr` と `spec/request.lyr` の23関数: 全入力
- `spec/` に由来するその他の関数と定数: 代表的な入力

[代表的な入力](#代表的な入力) は、すべての言語で共通です。

JSON が宣言する関数・定数・プリミティブのうち1つでも比較の対象に含まれていない場合、検査は失敗します。`spec/` の `judge` と `choose` は呼び出し元に展開されるため、検査はこの2つを名前では比較しません。

結果の表に、検査が比較しないキーがある場合も、検査は失敗します。TypeScript では、関数の呼び出しが入力を変更した場合も検査は失敗します。

結果は、レコードや直和型の中に表を持つことがあります。検査プログラムは、結果が持つそのような表を、比較するすべてのキーで生成された関数を使って読み取ります。Lyren の型検査器は、規則の結果と観測した結果のすべての表を、1つのキーの項目を返す表に置き換えてから、2つの値を比較します。表の中の表には、別のキーを使います。そのため検査プログラムは、値のすべてのフィールドと、すべての表の比較対象のキーを比較します。

`match_number` は、生成コードが使うすべての種類の識別子と世代で比較します。

比較は `cases_N.lyr` のモジュールに分割します。モジュールが Lyren の型検査器の容量を超える場合があります。この場合は `scripts/check-cases.sh` がモジュールを半分ずつに分けて検査するため、比較は省かれません。

`scripts/check-codegen.sh` は、`generated/typescript/exchange.ts`・`generated/rust/src/exchange.rs`・`generated/blood/exchange.blood` が生成器の出力と完全に一致することも確認します。`scripts/check-codegen-rules.sh` と `scripts/observe-rust.sh` と `scripts/observe-blood.sh` はコミットしたこれらのファイルを読み、生成器を実行しません。

`generated/rust/` の `Cargo.toml`・`rust-toolchain.toml`・`src/lib.rs`・`tests/` は開発者が手書きします。`generated/blood/` の `package.blood` と `exchange_tests.blood` も開発者が手書きします。

### 代表的な入力

`codegen/samples.ts` は、`generated/program/exchange.json` の型とシグネチャから代表的な入力を作成します。意味ごとの数値は `NUMBERS` にあります。そのため、新しい種類の識別子や数値を追加する場合は `NUMBERS` に1行を追加します。

関数の自動の入力は、引数ごとに選んだ値を次のように組み合わせます。

- 組み合わせが64通り以下の場合と、すべての引数が「引数を持たないコンストラクターだけの直和型」の場合は、すべての組み合わせ
- それ以外の場合は、2つの引数の値のすべての2つ組を1回以上含む組み合わせ

レコードの中にレコードがあると、値の件数が掛け合わされます。そのため、次の2つの上限で値を絞ります。

- 値が64件を超えるレコード型は、部分集合だけを使います。部分集合は、どの値のどの場所に現れるコンストラクターと数値もすべて含みます。
- 行が400行を超える場合か、比較が1200件を超える場合は、関数の引数の値を絞ります。各引数の部分集合も、すべてのコンストラクターと数値を含みます。

`state` のように表を持つレコードの値には、表のすべてのキーが同じ項目を持つものがあります。この項目は、すべてのコンストラクターを含みます。失効したトークンのように、最初の項目と直和型のフィールドが1つだけ異なる項目も含みます。項目の期限は3で、レコードの時刻は2・3・4のどれかです。そのため自動の入力は、期限切れだけを理由に拒否するトークンと、失効だけを理由に拒否するトークンを含みます。

`codegen/cases.ts` には、関数か表の入力を手書きできます。手書きの入力は、その関数か表の自動の入力を置き換えます。手書きするのは、自動の入力が分岐に届かない場合か、誤りの検出を強めたい場合だけです。自動の入力も残す場合は、`automaticCases(program)(name)` の結果を項目に含めます。

セッションとログインの規則の入力は、自動の入力に手書きの入力を追加しています。手書きの入力は、自動の入力では確実には作れない次の場面を含みます。

- アイドル期限か有効期限の片方だけを過ぎたセッション。その時刻の直前・ちょうど・直後
- サインインの再送で、最初の応答の番号が Cookie・候補・予備のそれぞれと等しい場合と、どれとも等しくない場合
- 候補が終了したセッションの番号である場合と、候補と予備の両方が使用中である場合
- ログインのセッションと Cookie のセッションの両方を終了するサインイン
- 利用者だけ、クライアントだけ、またはセッションだけがセッションと異なるコードとトークン

サインインの試行の規則の入力も、自動の入力に `codegen/attempt-cases.ts` の手書きの入力を追加しています。自動の値は、回数をその上限の近くに置きません。返却をその対象の記録に合わせることもしません。手書きの入力は次の場面を含みます。

- 上限未満の送信元と組・上限に達した送信元と組・0の上限
- 現在の時刻の直前・ちょうど・直後に終わる期間
- 終わりの時刻か世代が記録と違う返却
- 同じ番号で異なる記録を持つ送信元と組
- その番号の記録がない表

### 宣言の JSON

実行結果を比較するプログラムは TypeScript で書いてあり、生成器のコードを使いません。これらのプログラムは、型・関数のシグネチャ・表を `generated/program/` の JSON ファイルから読みます。生成コードの中の名前も、`codegen/names.ts` で独自に導きます。リポジトリは次のファイルをコミットします。

- `exchange.json`: 生成コードの宣言。代表的な入力の比較と分岐の網羅のテストがこのファイルを読みます
- `redemption.json` と `issue.json`: `spec/redemption.lyr` と `spec/issue.lyr` の宣言。全入力の比較がこの2つのファイルを読みます

`scripts/check-codegen.sh` は、コミットした JSON ファイルと生成器の出力の違いを検出します。このスクリプトは3つのファイルすべてを比較します。

生成器が JSON に宣言を書き漏らす可能性があります。そのため代表的な入力を比較するプログラムは、生成コードと `exchange.json` の対応も検査します。

- TypeScript: JSON が宣言していない値をモジュールが export している場合、検査は失敗します。識別子・時刻・期間・回数・世代の作成関数は例外です
- Rust: JSON が宣言していない公開関数、関数・構造体・列挙型以外の公開項目、未知の公開メソッドのどれかがコードにある場合、検査は失敗します。関数が `Result` を返すかどうかがコードと JSON で異なる場合も、検査は失敗します
- Blood: JSON が宣言していない公開関数か未知の形の項目がコードにある場合、検査は失敗します。識別子・時刻・期間・回数・世代の作成関数と値を読む関数は例外です。関数が失敗しうるかどうかがコードと JSON で異なる場合も、検査は失敗します。失敗しうる関数は、コードでは `fails` を持ちます

この3つの検査は、JSON の型・コンストラクター・フィールド・引数の型を生成コードと比較しません。そのため、JSON が宣言していない公開の構造体か列挙型があっても、Rust の検査は失敗しません。

代表的な入力を比較するプログラムは、`spec/` のソースも自分で読み取ります。型でない公開の定義が `exchange.json` にない場合、検査は失敗します。例外は `choose` と `judge` だけです。この2つは `codegen/inventory.ts` の一覧にあります。

このファイルを再生成するコマンドは [コードの生成と検査](development.md#コードの生成と検査) で説明します。

検査が保証しない範囲は [制限事項](limitations.md) で説明します。
