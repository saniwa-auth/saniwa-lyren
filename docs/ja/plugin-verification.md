# プラグインの検証

[English](../plugin-verification.md) | 日本語

## 概要

`plugins/lyren/` のモジュールは、認可コードを保存するプラグインの要件を Lyren の型として定義します。定理は、要件を満たす保存方式が次の性質を持つことを証明しています。複数のリクエストの操作がどの順に割り込んでも、同じ認可コードの交換に成功するリクエストは1つ以下です。

Lyren の型検査器が検査する対象は、保存方式のモデルです。Lyren の型検査器は、Rust や TypeScript などで書いた実装を検査しません。

プラグインの検証についてリポジトリにあるものは、次のとおりです。

- 保存方式のモデル
- 要件
- 定理
- 保存方式の例と検査スクリプト
- プラグインが従う [Rust の契約](#rust-の契約)、PostgreSQL のプラグイン、それらの検査
- プラグインが従う [TypeScript の契約](#typescript-の契約)とその検査

モデルと Rust の契約の対応を確認する検査はありません。

## 要件

保存方式は型 `plugin l` の値です。`l` は1つのリクエストが持つ状態の型です。`plugin l` の値は4つの項目を持ちます。

- `begin`: リクエストの最初の状態
- `next`: リクエストの番号と状態から次の操作を決める関数
- `resume`: 状態と操作の応答から次の状態を決める関数
- `answer_of`: 状態から回答を決める関数

回答は `pending`・`granted`・`refused` のいずれかです。回答の `granted` は交換の成功を表します。

要件は型 `disciplined` で、次の3つの条件を持ちます。

- `fresh`: 最初の状態の回答は `granted` ではない。
- `no_write`: 保存方式は無条件の書き込みをしない。
- `earned`: `resume` の後の回答が `granted` になるのは、`resume` の前の回答が既に `granted` の場合か応答が `claimed` の場合だけである。応答の `claimed` は条件付き更新の成功を表す。

`plugins/lyren/safety.lyr` は、要件を次のように定義します。

```
let {pub} disciplined : forall {l : type 0} -> plugin l -> type 0 :=
  | p -> (
    fresh : p.answer_of p.begin = granted -> 1 <= 0,
    no_write : forall (i : nat) (x : l) (v : row) -> p.next i x = write v -> 1 <= 0,
    earned : forall (x : l) (r : response) -> p.answer_of (p.resume x r) = granted ->
      either (p.answer_of x = granted) (r = claimed)
  )
```

`1 <= 0` は偽の命題なので、`A -> 1 <= 0` は `A` が成り立たないことを表します。`either A B` は、`A` と `B` の少なくとも一方が成り立つことを表します。

3つの条件は、どれも同時実行に触れません。各条件が参照するのは、1つの保存方式の項目だけです。そのため保存方式の作者は、並行処理の証明を書かずに済みます。すべての実行順についての証明は `safety.lyr` にあります。

## モデル

`plugins/lyren/interleaving.lyr` がモデルを定義します。

### 行と操作

モデルの共有の保存領域は `stored` だけです。`stored` は認可コード1つ分の行です。行の値は次のいずれかです。

- `unused`: どのリクエストも認可コードを使用していない。
- `used i`: リクエスト `i` が認可コードを使用した。

関数 `next` は4つの操作のいずれかを返します。以下の `i` は、操作を実行するリクエストの番号です。

- `read`: 行を読み取る。応答は、行の現在の値 `v` を持つ `saw v` である。
- `write v`: 行の現在の値にかかわらず `v` を書き込む。応答は `wrote` である。
- `claim`: 行が `unused` の場合だけ行を `used i` に変更し、`claimed` を返す。行が使用済みの場合、`claim` は行を変更せずに `missed` を返す。
- `rest`: 行にアクセスしない。応答は `quiet` である。

`claim` は、未使用の行だけを更新する SQL の `UPDATE` に相当します。

### 実行順

モデルは、リクエストに自然数の番号を付けます。すべてのリクエストは状態 `begin` から始まり、行は `unused` から始まります。

関数 `schedule : nat -> nat` は、各ステップを実行するリクエストを決めます。1つのステップでは、`schedule` が選んだリクエストが操作を1つ実行します。モデルは応答を `resume` に渡し、リクエストの状態を更新します。`run p schedule n` は、保存方式 `p` を `n` ステップ実行した後の行と各リクエストの状態を返します。

## 定理

`plugins/lyren/safety.lyr` の定理 `at_most_one_winner` は、`disciplined` を満たす保存方式 `p` が性質 `at_most_one_ever` を持つことを証明します。

```
let {pub} at_most_one_ever : forall {l : type 0} -> plugin l -> type 0 :=
  | p ->
    forall (schedule : nat -> nat) (n delay i j : nat) ->
      p.answer_of ((run p schedule n).requests i) = granted ->
      p.answer_of ((run p schedule (later n delay)).requests j) = granted -> i = j
```

`later n delay` は `n` と `delay` の和です。性質 `at_most_one_ever` によると、次の2つがともに成り立つ場合の `i` と `j` は同じリクエストです。

- `n` ステップ後のリクエスト `i` の回答が `granted` である。
- `n + delay` ステップ後のリクエスト `j` の回答が `granted` である。

`delay` は任意の自然数です。そのため定理は、後の時点で別のリクエストが成功する場合も否定します。`schedule` は任意の関数なので、定理はすべての実行順に当てはまります。

## 例

### 条件付き更新

`plugins/lyren/conditional_update.lyr` の保存方式 `conditional_update` は、要件を満たします。

`conditional_update` のリクエストは、最初に `claim` を実行します。応答が `claimed` の場合の回答は `granted` で、それ以外の場合の回答は `refused` です。回答が決まったリクエストは、`rest` だけを実行します。

モジュールは次のことを証明します。

- `conditional_update_disciplined`: `conditional_update` は `disciplined` を満たす。
- `conditional_update_wins_once`: `conditional_update` で成功するリクエストは1つ以下である。
- `conditional_update_grants`: リクエスト `0` が1ステップ実行すると、リクエスト `0` は成功する。

`conditional_update_grants` は、リクエストが成功する実行の存在を示します。

### 読んでから書く方式

`plugins/lyren/read_then_write.lyr` の保存方式 `read_then_write` は、要件を満たしません。リクエストは最初に行を読み取ります。行が `unused` の場合、リクエストは `write (used i)` を実行します。リクエストは `wrote` を受け取ると成功します。行が使用済みの場合、保存方式はリクエストを拒否します。

`write` は無条件の書き込みなので、`read_then_write` は `no_write` を満たしません。

次の順序では、2つのリクエストがともに成功します。

1. リクエスト `0` が行を読み取る。
2. リクエスト `1` が行を読み取る。
3. リクエスト `0` が行を書き込む。
4. リクエスト `1` が行を書き込む。

両方のリクエストは `unused` を読み取るので、両方とも書き込みに進みます。

モジュールは次のことを証明します。

- `first_is_granted` と `second_is_granted`: 上の順序では、リクエスト `0` と `1` がともに成功する。
- `read_then_write_wins_twice`: `read_then_write` は性質 `at_most_one_ever` を持たない。
- `read_then_write_not_disciplined`: `read_then_write` は `disciplined` を満たさない。

## 検査

`scripts/check-plugins.sh` は次のことを検査します。

1. `plugins/lyren/` の直下にあるすべてのモジュールが、Lyren の型検査器の検査に通ること。
2. Lyren の型検査器が `plugins/lyren/rejected/read_then_write_disciplined.lyr` を拒否すること。このモジュールは、`read_then_write` が `disciplined` を満たすことの証明を試みます。型検査器が報告するエラーは、想定した1件だけである必要があります。
3. `plugins/mutations/claim-used-row.patch` で `claim` の意味を変えると、`safety.lyr` の補題 `keeps_used` の証明が失敗すること。パッチを適用した `claim` は、使用済みの行も上書きして `claimed` を返します。

検査スクリプトは、パッチを適用したモデルで反例 `plugins/mutations/claim-used-row.lyr` も検査します。反例は、パッチを適用したモデルで `conditional_update` の2つのリクエストがともに成功することを示します。

### 手順

次のツールが必要です。

- `toolchain/install.sh` でインストールする Lyren。検査スクリプトは `lyr` コマンドを実行するので、`lyr` が `PATH` にある必要があります。
- `git`
- macOS の場合は Docker

以下のコマンドは、リポジトリのルートディレクトリで実行してください。最初に Lyren をインストールします。

```sh
sh toolchain/install.sh "$HOME/lyren"
```

Linux x86_64 で検査を実行します。

```sh
PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-plugins.sh
```

macOS では Docker を使って検査を実行します。

```sh
LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-plugins.sh
```

## Rust の契約

`plugins/rust/contract/` のクレートは、認可コードとトークンを保存するプラグインの契約を定義します。`plugins/rust/postgres/` のクレートは、PostgreSQL 用のプラグインです。2つのクレートは[生成した Rust](code-generation-rust.md) を使用します。

プラグインは、4つの操作 `issue`・`find`・`exchange`・`revoke` と、認可コードの記録と保存形式の変換を実装します。認可コードの記録は、クライアント、有効期限、OAuth の版、`code_challenge` の有無、クライアントの種類を持ちます。プラグインは、受け取ったすべての項目をそのまま返す必要があります。`nonce` の有無は記録に含まれません。規則が `nonce` を使うのは、認可コードを発行するときだけだからです。

host はすべてのリクエストで `rule` を呼び出すので、可否の判定は生成した規則が行います。`rule` は `check_issue` も呼び出します。必要な `code_challenge` がない発行を、host は `invalid_request` で拒否します。

host は、次の場合に保存の操作を再試行します。再試行は、1つのリクエストにつき合計5回までです。

- データベースが、直列化の失敗で操作を中止した場合
- `find` か `revoke` の途中で接続が切れた場合。`find` は読み取りだけを行い、同じトークンに対する2回目の `revoke` の結果は1回目と同じです

`issue` と `exchange` の途中で接続が切れた場合、host は操作を再試行せず、エラーを返します。書き込みの結果が分からないからです。

provider は、現在のソースと、同じ保存の型と codec の型に対する実行記録があるプラグインだけを受け付けます。`scripts/verify-plugin.sh` は、ビルド、テスト、Kani の検査、適合テストがすべて合格した場合だけ、実行記録を書きます。適合テストは実際のデータベースに対して実行し、次の検査を含みます。

- 4つの操作の結果
- 擬似乱数で作った操作列での、生成した規則との比較
- 1つのコードに対する同時の交換
- すべての版、`code_challenge` の値、クライアントの種類の組み合わせを、別の接続から読み出す検査
- NUL を含む識別子、ASCII 以外の文字を含む識別子、5000バイトの識別子を使う検査

### 対応する構成

実行記録が有効な構成は、`plugins/rust/contract/src/scope.rs` が定義します。実行記録を書くツールは、最初に構成を判定します。次の条件のいずれかを満たさない場合、ツールは実行記録を書かず、満たさない条件を報告します。

- ターゲットは `x86_64-unknown-linux-gnu` である。このリポジトリの CI が検査を実行するターゲットは、これだけである。
- プラグインは、検証スクリプトと同じリポジトリの写しにあるワークスペース `plugins/rust/` のメンバーである。そのため、プラグインと契約は1つの `Cargo.lock` を共有する。
- プラグインは、その写しの `plugins/rust/contract/` にある契約をリンクする。`saniwa-lyren-plugin` という名前の別のパッケージはリンクしない。
- ほかのパッケージの取得元は、crates.io かローカルのディレクトリである。Git リポジトリとほかのレジストリには対応しない。
- 同じ名前のローカルのパッケージは2つ以上ない。
- ローカルのパッケージのディレクトリには、通常のファイルとディレクトリだけがある。シンボリックリンクには対応しない。

プラグインのライブラリは、Cargo がパッケージ名から決める既定の名前を使う必要があります。保存の型は、`verify_codec!` で指定した codec を使う必要があります。このマクロは、プラグインのライブラリの中で呼び出す必要があります。マクロは、codec の型を、Kani のハーネスのモジュールを含む完全なパスに対応付けます。別のモジュールにある同じ名前の codec を保存の型に指定すると、コンパイルに失敗します。

対応する構成の外でも、ビルドは成功します。開発用の feature を使えるようにするためです。このビルドの `verified` は、理由を含むエラーを返します。ビルドのターゲットが実行記録のターゲットと異なる場合も、`verified` はエラーを返します。

### 実行記録の入力

実行記録のハッシュは、次の入力を対象にします。

- プラグインと、プラグインが依存するすべてのローカルのパッケージの全ファイル。パッケージの一覧は、すべてのターゲットの依存と、プラグインのすべての feature の依存を含みます。隠しファイルも対象です
- 各パッケージのワークスペースの `Cargo.toml`
- プラグインのワークスペースの `Cargo.lock`
- `rust-toolchain.toml`

ハッシュの対象から除くものは、パッケージのディレクトリの直下にある `.git`、`target`、`verification.record`、`.verification.record` だけです。

プラグインのビルドスクリプトは、`cargo tree` を使ってハッシュを再計算します。このコマンドには、すべてのターゲットのパッケージが必要です。オフラインでビルドする場合は、先に `cargo fetch --locked` を実行してください。

### PostgreSQL のプラグイン

PostgreSQL のプラグインは、各識別子をバイト列で保存します。行のキーは識別子の SHA-256 ハッシュです。検索では、識別子そのものの一致も確認します。`create_tables` は advisory lock を取得するので、複数のプロセスが同時に呼び出せます。

PostgreSQL のプラグインは、接続が切れた場合に `ConnectionLost` を返します。このとき、書き込みの結果は分かりません。プラグイン自身は操作を再実行しません。次の操作が新しい接続を開きます。新しい接続を開けない場合、その操作は実行されていません。プラグインは接続のエラーを返します。

### PostgreSQL のプラグインの検査

`scripts/check-plugins-rust.sh` は、PostgreSQL のプラグインの検証を実行します。このスクリプトは `plugins/rust/mutations/` の各パッチも適用し、検査が違反を検出することを確認します。必要なものは Cargo、Clippy、`cargo-kani`、`git` です。さらに `SANIWA_LYREN_POSTGRES` が指す PostgreSQL か Docker が必要です。

```sh
sh scripts/check-plugins-rust.sh
```

### Rust の契約の制限

Rust の契約には、次の制限があります。

- 検査の目的は誤りの検出です。悪意のあるプラグインと偽造した実行記録は、検査で防げません。
- 実行記録が有効なのは、ワークスペース `plugins/rust/` の中のビルドだけです。別のワークスペースからのビルドは、検証した `Cargo.lock` と異なる版の依存を解決することがあります。実行記録の確認は、この違いを検出できません。
- 実行記録の確認は、ビルドがローカルのパッケージのディレクトリの外から読むファイルの変更を検出しません。ハッシュの対象から除いた名前のファイルの変更も検出しません。
- 実行記録の確認は、別のパッケージ名にした契約の写しを検出しません。
- 同時実行のテストは、操作のすべての順序を網羅しません。
- Kani が検査するクライアントの識別子は、4バイトまでです。
- 実行記録のハッシュは、`.cargo/config.toml`、`RUSTFLAGS` などの環境変数、ビルドが有効にする Cargo の feature を対象にしません。
- PostgreSQL のプラグインは TLS に対応しません。
- PostgreSQL のプラグインは、識別子を暗号化せずに保存します。
- PostgreSQL のプラグインには PostgreSQL 12 以降が必要です。検査は PostgreSQL 16 だけで実行しています。
- PostgreSQL のプラグインは、既存のテーブルを移行しません。

## TypeScript の契約

`plugins/typescript/contract/` は、Rust の契約と同じ4つの操作 `issue`・`find`・`exchange`・`revoke` を TypeScript で定義します。各操作は、結果とエラーを値として返します。プラグインの利用者は、認可コードと交換に付ける属性の型を決められます。契約の関数 `connect` は、[実行記録](#実行記録)があるプラグインだけを接続します。

### 操作と再試行

host は、保存の操作を1つのリクエストにつき合計5回まで再試行します。ほかのリクエストとの競合が起きた場合、host は認可コードを3回まで読み直します。

- host は直列化の失敗の後にすべての操作を再試行します。
- host は接続が切れた後に `find` と `revoke` を再試行します。
- host は接続が切れた後に `issue` と `exchange` を再試行しません。書き込みの結果が分からないからです。

host は再試行の間に待ち時間を入れません。Rust の契約の上限も同じ回数です。Rust の host も再試行の間に待ち時間を入れません。

リクエストが上限を超えた場合、host はエラーを返します。

- 競合による読み直しの上限を超えた場合、host は競合のエラー `contention` を返します。
- 再試行の上限を超えた場合、host は最後の保存のエラーと、エラーが起きた段階を返します。段階は find・書き込み・失効のいずれかです。

呼び出し側は、このエラーを成功とも拒否とも扱ってはなりません。呼び出し側はサーバーのエラーとして回答する必要があります。失効の段階でリクエストが上限に達した場合、トークンは有効なまま残る可能性があります。同じ認可コードが再び提示されると、host は失効をもう一度試みます。

契約には、保存の形が2つあります。

- `Storage`: 操作は非同期です。
- `TransactionStorage`: 操作は、呼び出し側の同期トランザクションの中で実行されます。操作がエラーを返した場合、呼び出し側はトランザクションを rollback する必要があります。

生成した規則が認可コードの再提示を検出した場合、host はトークンを失効させます。host が返す結果は、保存の形によって異なります。

- `Storage`: host は、失効の操作が成功した後にだけ結果 `revoked` を返します。この結果は、失効を伴う拒否です。
- `TransactionStorage`: host が結果を返す時点では、呼び出し側のトランザクションは失効をまだ commit していません。そのため host は、結果 `revocation_to_commit` を返します。この結果の種類は、普通の拒否 `refused` とは異なります。拒否の内容はフィールド `refusalAfterCommit` にあるため、型検査は、この結果を普通の拒否として読むコードを拒否します。呼び出し側は、トランザクションを commit した後に拒否を回答する必要があります。呼び出し側がトランザクションを rollback すると、失効は取り消されてトークンは有効なまま残ります。

host は、発行または交換の内容に含まれる認可コードだけを使います。判定の関数は認可コードを返しません。host が記録に認可コードを付けます。そのため判定の関数は、別の認可コードの記録を作れません。

関数 `separately` は、`TransactionStorage` の各操作を1つのトランザクションで実行します。`separately` は、データベースの例外を `StorageError` に変換する関数を必須の引数として受け取ります。変換の関数は、トランザクションが何も書き込んでいない場合にだけ `serialization` を返す必要があります。commit の結果が分からない場合、変換の関数は `connection_lost` を返す必要があります。変換の関数が例外を変換できない場合、`separately` の呼び出し側はその例外をそのまま受け取ります。

### 行の保持

プラグインは、有効期限を過ぎた未使用の認可コードを削除してもかまいません。host は、期限切れの認可コードも存在しない認可コードも交換しません。

プラグインは、使用済みの認可コードとそのトークンの記録を、トークンが受け入れられなくなる時刻まで残す必要があります。認可コードが再び提示されたとき、host は使用済みの認可コードからトークンを見つけて失効させるからです。

この時刻を決めるのはトークンの有効期限であり、認可コードの有効期限ではありません。契約の型はトークンの有効期限を持ちません。そのためプラグインの利用者は、トークンの有効期限を属性としてプラグインに渡します。利用者がこの有効期限を渡せない場合、プラグインはこれらの行を削除してはなりません。

プラグインは、トークンの記録を認可コードの記録より先に削除してはなりません。プラグインがトークンの記録を先に削除すると、再提示のときの失効の結果は `token_not_recorded` になり、host はエラーを返します。

### Rust の契約との違い

| 保証 | Rust | TypeScript |
| --- | --- | --- |
| 4つの操作の結果 | テスト | テスト |
| 1つのコードに対する同時の交換 | テスト | テスト |
| 2つの交換の操作の全実行順 | 未検査 | テスト |
| 1つのコードに対する同時の発行 | 未検査 | テスト |
| host の状態遷移 | Kani の上限付き検査 | テスト |
| すべての記録の保存形式への変換 | Kani の上限付き検査 | サンプルでテスト |
| 実行記録がある場合だけの接続 | あり | あり |
| 実行記録とソースの照合 | 接続時 | バンドル時 |

Rust では、プラグインのビルドスクリプトが入力のハッシュを計算します。Rust のプログラムは、接続時にこのハッシュを実行記録と照合します。TypeScript のプログラムは、接続時にハッシュを照合しません。デモは、wrangler が Worker をバンドルする前にハッシュを照合します。

TypeScript の契約には、Kani に相当する検査はありません。TypeScript の検査は、すべて選んだ入力に対するテストです。テストは、すべての入力について性質を確認するものではありません。そのため文書と結果の報告は、TypeScript の契約の保証を「テスト済み」と表して「検査済み」とは表しません。TypeScript は実行時に型を検査しません。そのため、型アサーションか `any` を使うコードは、契約の型を回避できます。

### 適合テスト

適合テストは、プラグインへの接続を開く関数と、grant とプラグインの属性との変換を `conform` に渡すと実行できます。適合テストは、次の内容を含みます。

- 操作の結果
- 生成した規則との比較
- 同じコードに対する同時の発行
- 2つの交換の操作の実行順の全通り
- 同時の交換
- 交換中の再提示
- 有効期限の境界と、別の接続からの読み直し
- 認可コードとトークンの識別子のうち、NUL を含むもの、ASCII 以外の文字を含むもの、5000文字のもの
- 大文字と小文字、末尾の空白、Unicode の正規化のいずれかだけが違う認可コードとトークンの識別子を、プラグインが別の識別子として扱うこと

行が残ることを確認するテストは、遠い将来の有効期限を使います。そのため、期限切れの行を削除するプラグインもこれらのテストを実行できます。適合テストは、テストが開いた接続をすべて閉じます。

同時のリクエストのテストでは、リクエストが再試行の上限に達するまで直列化の失敗が続くことがあります。適合テストは、このリクエストを違反ではなく `unsettled` として数えます。適合テストは、この場合も保存の状態をテストします。すべての試行に `unsettled` のリクエストがある場合、適合テストは違反を報告します。

適合テストは、プリミティブ・単純なオブジェクト・配列・型付き配列からなる属性を比較できます。適合テストは、`Date`・`Map`・`Set` などのほかの値を違反として報告します。

このリポジトリのテストは、`plugins/typescript/contract/testing/broken.ts` の壊れた実装を適合テストが検出することを確認しています。

### 実行記録

`plugins/typescript/contract/verified.ts` の関数 `connect` は、`Verified.of` が受け付けたプラグインだけを受け取ります。`Verified.of` は、次の場合にエラーを返します。

- 実行記録がない。
- 実行記録を読み取れない。
- 実行記録の構成が[対応する構成](#対応する構成-1)と異なる。
- 実行記録のプラグイン名が、接続するプラグインの名前と異なる。
- 適合テストの項目の不足か重複、または実行回数が既定より少ない項目がある。

検証が実行記録を書くのは、適合テストの全項目が既定の回数の実行を終え、違反も `unsettled` のリクエストもない場合だけです。

`plugins/typescript/contract/development.ts` の関数 `connectUnverified` は、開発とテストのために、実行記録がないプラグインを接続します。`connectUnverified` の戻り値の型は、`connect` の戻り値の型と異なります。デモの Worker が `development.ts` を import すると、`demo/check-layout.sh` が拒否します。

実行記録を作るには、`demo/` で `pnpm verify:plugin` を実行します。`pnpm build` も、最後の手順でこのコマンドを実行します。このコマンドは、workerd の Durable Object の中で適合テストを実行し、`demo/worker/generated/code-storage.verification.json` を書きます。このコマンドは最初に以前の実行記録を削除するので、検証が失敗すると実行記録は残りません。

`node scripts/verify-plugin.ts check` は、実行記録を現在のソースと構成に照合します。この照合は、`demo/worker/wrangler.jsonc` の `build.command` が実行します。そのため wrangler は、`pnpm dev` とデプロイで Worker をバンドルする前に照合します。

実行記録のハッシュは、次の入力を対象にします。

- `demo/verification/worker.ts` と、このファイルから相対 import でたどれる全ファイル
- `demo/verification/wrangler.jsonc`
- `demo/pnpm-lock.yaml`
- `demo/scripts/verify-plugin.ts`

`node scripts/verify-plugin.ts inputs` は、これらのファイルの一覧を出力します。動的な `import()` のように検証スクリプトがたどれない import があると、検証は失敗します。`demo/worker/wrangler.jsonc` と `demo/verification/wrangler.jsonc` の互換性の設定が異なる場合も、検証は失敗します。

### 対応する構成

実行記録が有効な構成は、`plugins/typescript/contract/scope.ts` の値 `SUPPORTED` が定義する次の1つだけです。

- ランタイムは workerd のバージョン 1.20261217.1
- 互換性の日付は 2026-12-01
- 互換性のフラグは `nodejs_compat`
- 保存先は SQLite を使う Durable Object

検証は、ほかの構成では実行記録を書きません。さらに `connect` には、保存の形が `TransactionStorage` のプラグインが必要です。非同期の `Storage` のプラグインは、適合テストを実行できます。ただし実行記録の対象外なので、`connect` はこのプラグインを接続できません。

### Durable Object のプラグイン

`demo/worker/plugins/authorization-code.ts` は、認可コードとトークンを Durable Object の SQLite に保存するプラグインです。認可コードと行の変換は、`demo/worker/app/provider/code-storage.ts` がプラグインに渡します。プラグインのすべての操作は同期で、読み取りと書き込みの間に `await` がありません。そのため、ほかのリクエストは操作の途中に割り込みません。デモでは、各操作は発行か交換のほかの書き込みと同じトランザクションの中で実行されます。操作がエラーを返した場合、デモはトランザクションを rollback します。

`demo/scripts/check-plugin-mutations.sh` は、`plugins/typescript/mutations/` の各パッチをコードの写しに適用し、適合テストが誤りを検出することを確認します。各パッチは、プラグインか `code-storage.ts` の変換に誤りを加えます。

### 検査

以下のコマンドは、リポジトリのルートディレクトリで実行してください。検査には、Lyren もデータベースも不要です。

```sh
pnpm install --frozen-lockfile
pnpm typecheck
sh scripts/check-plugins-typescript.sh
```

Durable Object のプラグインの検証と変異の検査を実行するには、`demo/` で次のコマンドを実行してください。必要なものは Node.js 24 以降、pnpm、`git` です。`pnpm verify:plugin` に Lyren は不要です。検証も実行する `pnpm build` には Lyren が必要です。

```sh
pnpm install --frozen-lockfile
pnpm verify:plugin
sh scripts/check-plugin-mutations.sh
```

### TypeScript の契約の制限

TypeScript の契約には、次の制限があります。

- 実行順の全通りのテストが含むのは、1つの操作が終わってから次の操作が始まる順だけです。操作の途中への割り込みを調べるのは、同時の発行と交換のテストだけです。これらのテストは、すべての割り込み方を調べません。
- 時刻は、2^53-1 までの整数です。
- テストは、対になっていないサロゲートを含む識別子を使いません。識別子を UTF-8 に変換して保存するプラグインは、異なる識別子を同じ値として保存する場合があります。
- 適合テストは、操作の途中でプロセスやデータベースが停止した場合を試験しません。
- 適合テストは、時間を経過させる方法では保持の条件を試験しません。適合テストが確認するのは、遠い将来の有効期限を持つ使用済みの行が残ることだけです。適合テストは、使用済みの認可コードを認可コードの有効期限で削除するプラグインを検出しません。この場合は、各プラグインのテストが確認する必要があります。
- テストは、悪意のあるプラグインを検出しません。
- 適合テストは、呼び出し側が `separately` に渡す変換の関数を試験しません。
- 適合テストは、呼び出し側が結果 `revocation_to_commit` の後にトランザクションを commit することを試験しません。
- Lyren のモデルと TypeScript の契約の対応を確認する検査はありません。
- 実行記録が示すのは、手元か CI の workerd で実行した適合テストの結果です。Cloudflare の本番の workerd のバージョンは確認できません。
- デモがソースのハッシュを照合するのは、wrangler が Worker をバンドルする前だけです。実行時の `Verified.of` が確認するのは、実行記録の有無と内容のうち構成・プラグイン名・項目だけです。`Verified.of` はソースのハッシュを照合しません。
- 実行記録には署名がありません。検査は、偽造した実行記録を検出しません。
- `Verified.of` は、プラグインを名前だけで識別します。同じ名前の別のプラグインは区別できません。
- 適合テストが workerd で開く接続は、すべて同じ Durable Object の中にあります。そのため適合テストは、再起動の後に認可コードとトークンを読み直しません。デモの workerd のテストは、再起動の後もセッションが残ることを確認します。再起動の後に認可コードとトークンを読み直すテストはありません。
- `demo/worker/app/provider/authorization-code.ts` は、発行と交換の判定を保存の契約に渡します。このファイルはハッシュの対象外です。この判定はデモのテストが試験します。
- トランザクション全体の rollback は、呼び出し側の責任です。適合テストは各操作を別々のトランザクションで実行し、複数の操作をまとめたトランザクションを試験しません。
- 変異の検査は、適合テストを workerd ではなく `node:sqlite` で実行します。workerd でも実行する変異は `revoke-does-nothing` だけです。

## 制限事項

次の制限は、Lyren のモデルに関するものです。

- モデルは、1つの操作の途中にほかの操作が割り込まないことを前提とします。条件付き更新の `claim` も前提の対象です。
- 検査は、モデルがデータベースや実装と対応することを確認しません。
- モデルが扱う認可コードは1つだけです。
- 要件は、すべての無条件の書き込みを禁止します。そのため定理は、別の方法で正しく書き込む保存方式を扱えません。
- モデルは、認可コードの有効期限とトークンの記録を扱いません。
- 定理は、いずれかのリクエストがいつか必ず成功することを証明しません。
