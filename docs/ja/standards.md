# 標準仕様の宣言

[English](../standards.md) | 日本語

この文書では、`standards/` が宣言する内容と検査の範囲を説明します。要求を追加する手順も説明します。

`standards/` は、このリポジトリが標準仕様の要求をどう扱うかを Lyren で宣言します。プログラムがこの宣言から対応表を生成します。対応表には [英語版](../../generated/standards/conformance.md) と [日本語版](../../generated/standards/conformance.ja.md) があります。

`standards/` はいま、認可コードの発行と交換に関する RFC 6749・RFC 7636・RFC 8252・RFC 8414・RFC 9700・OpenID Connect Core 1.0 の要求を宣言しています。`standards/` は、同じ範囲にある OAuth 2.1 の草案の要求も一部だけ宣言しています。たとえば、草案の 4.1.2 節にある認可レスポンスの `iss` パラメーターは宣言していません。`standards/` が宣言している要求は、対象の標準仕様の全要求ではありません。規則の正本は `spec/` のままです。`standards/` は規則を変えません。

## 宣言の内容

`standards/` のファイルの役割は次のとおりです。

- `ids.lyr`: 文書・要求・設計判断・影響・OAuth の区分・立場の識別子
- `types.lyr`: 宣言に使う型
- `documents.lyr`・`requirements.lyr`・`decisions.lyr`・`effects.lyr`: 以下の各節で説明する宣言
- `claims/`: 要求・設計判断・影響の命題とその証明
- `claims/vocabulary.lyr`: 命題で使う語彙。例は `changes_nothing`・`not_accepted`・`presented_by_owner`
- `words.lyr`・`render.lyr`: 対応表の文言と構成
- `emit.lyr`: 検査が読み取る識別子・扱い・`support` の一覧
- `print_en.lyr`・`print_ja.lyr`・`print_items.lyr`・`print_treatments.lyr`: 英語の対応表、日本語の対応表、2つの一覧をそれぞれ出力するプログラム
- `uncited.txt`: どの命題や証拠も使わない規則と定理の一覧。1件ごとに理由を書く

`standards/` は単独では build できません。`render.lyr` は、対応表に載せる定理の名前を `cited` モジュールから import します。`scripts/check-standards.sh` は定理の名前を `standards/claims/` のファイルから読み取り、一時ディレクトリに `cited.lyr` を生成します。

### 文書

文書は、要求の引用元となる標準仕様や草案です。`standards/documents.lyr` は、文書ごとに次の項目を記録します。

- 表示名
- 題名
- 版
- 成熟度: 公開済みかインターネットドラフトか
- URL

宣言している文書は RFC 6749・RFC 7636・RFC 8252・RFC 8414・RFC 9700・OpenID Connect Core 1.0・OAuth 2.1 の草案です。

### 要求と扱い

要求は、文書から引用した1つの記述です。`standards/requirements.lyr` は、1つの要求を `requirement_of` の1つの分岐で宣言します。分岐は次の項目を記録します。

- 名前: 識別子と同じ文字列
- 引用元の文書と節番号
- 強さ: `must`・`must_not`・`should`・`should_not`・`may`・`unstated`
  - 原文の REQUIRED・RECOMMENDED・OPTIONAL は、それぞれ `must`・`should`・`may` として宣言する
  - 引用した文に MUST などの RFC 2119 の要求語がない場合は、`unstated` を宣言する。エラーコードの定義がその例
  - 1つの文に要求語が複数ある場合は、宣言する要求にかかる要求語の強さを宣言する。文を1つの要求として宣言する場合は、最も強い要求語の強さを宣言する
- 原文
- 対象の区分: `both_versions`・`only_2_0`・`only_2_1`
  - RFC の要求が OAuth 2.1 の草案と矛盾する場合は、`only_2_0` を宣言する。草案がその点をどう定めているかは、扱いの説明に書く。たとえば草案は `plain` を禁止しているため、`challenge_method_defaults_to_plain` の区分は `only_2_0`
  - RFC の文言が草案の文言と違っていても要求が草案と矛盾しない場合は、`both_versions` を宣言する
  - OAuth 2.1 の草案の要求のうち、OAuth 2.1 だけに適用する要求には `only_2_1` を宣言する。たとえば `plain_method_is_forbidden` は `only_2_1` である。文言が草案独自の要求は、RFC の要求と内容が重なっていても宣言してよい。たとえば `access_token_is_returned_once` は `code_reuse_denied` と内容が重なる。`both_versions` で宣言済みの要求の文言を草案が繰り返している場合は、重ねて宣言しない

同じ分岐が、その要求の扱いを1つ宣言します。扱いは次の5種類です。

- `met`: 証拠が要求を示す。対応表の表示は「満たす」
- `partly`: 証拠が要求の一部だけを示す。残る部分の説明も宣言する。対応表の表示は「一部を満たす」
- `host_duty`: 要求を満たす責任はホストにある。ホストがすることを説明する。対応表の表示は「ホストの責任」
- `unaddressed`: このプロジェクトは要求に対応していない。理由を説明する。対応表の表示は「未対応」
- `not_applicable`: 要求はこのプロジェクトに当てはまらない。理由を説明する。対応表の表示は「対象外」

扱いの宣言は定理を引用しません。`met` は引数を持ちません。`partly` が持つ引数は、残る部分の説明だけです。`met` と `partly` の要求には、次の節で説明する証拠が必要です。`met` と宣言した要求はまだありません。

### 命題と証拠

命題のファイルは、命題とその証明を持ちます。要求・設計判断・影響は、命題のファイルを同じ方法で使います。

設計判断と影響の説明は、それぞれ `support` を1つ持ちます。

- `partly_proven`: 命題が判断や説明の一部だけを示す。残る部分の説明も宣言する。対応表の表示は「一部を証明済み」
- `unproven`: 命題がない。理由を宣言する。対応表の表示は「証明なし」

次の対象には、`standards/claims/<名前>.lyr` というファイルがあります。

- 扱いが `met` か `partly` の要求。`<名前>` は識別子
- `support` が `partly_proven` の設計判断。`<名前>` は識別子
- `support` が `partly_proven` の影響の説明。`<名前>` は `<影響>_<区分>_<立場>` の形式。例は `redirect_uri_omission_oauth_2_0_legitimate_client`

ほかの要求・設計判断・影響の説明には、このファイルがありません。このファイルは Lyren の dependent の方言で書き、次の2つを宣言します。

- `<名前>_claim`: 要求・設計判断・影響の説明の意味を述べる命題
- `<名前>_evidence`: `proofs/` の定理から組み立てた命題の証明

型検査は、証拠が命題を証明することを確認します。そのため型検査は、命題に合わない定理を拒否します。型検査は命題を原文や説明の文と照合しません。

対応表は、命題のファイルごとにファイルへのリンクと定理の名前を載せます。`scripts/check-standards.sh` は定理の名前を `<名前>_evidence` の定義から読み取ります。対応表に載る定理は、次の条件をすべて満たす定理です。

- `proofs/` が `opaque` を付けて宣言している
- `standards/claims/` のファイルが名前を指定して import している
- `<名前>_evidence` の定義に名前がある

証拠が同じファイルの別の定義を経由して使う定理は、対応表に載りません。そのような補助の補題は `proofs/` に置いてください。

### 規則からの参照

`spec/` のコメントは、規則の分岐が従う宣言の名前を示します。標準仕様の節番号や原文は、コメントに重ねて書きません。コメントは次の形式で書きます。

```
// standards: code_reuse_denied, code_reuse_revokes
// standards: invalid_client_error. <宣言に書いていない理由>
```

名前は、要求か設計判断か影響の識別子です。内容は[対応表](../../generated/standards/conformance.ja.md)で確認してください。要求をまだ宣言していない場合は、コメントで標準仕様を直接引用してもかまいません。

### 設計判断

設計判断は、標準仕様の解釈のようなこのプロジェクトの判断です。`standards/decisions.lyr` は、判断ごとに次の項目を記録します。

- 名前: 識別子と同じ文字列
- 題
- 理由
- 関係する要求
- `support`: 種類は [命題と証拠](#命題と証拠) で説明

### 選択肢ごとの影響

影響は、ある選択がそれぞれの立場に何をもたらすかの説明です。`standards/effects.lyr` は影響ごとに、次の立場への説明を OAuth 2.0 と OAuth 2.1 に分けて記録します。

- 利用者: `user`
- 正規クライアント: `legitimate_client`
- 第三者: `third_party`

区分と立場の組み合わせは、それぞれ固有の文と `support` を持ちます。`standards/` は各説明の名前を `effects.lyr` の `effect_name`・`version_name`・`stance_name` から組み立てます。

宣言している影響は、トークンリクエストでの `redirect_uri` の省略だけです。この影響の利用者への2つの説明は `unproven` です。理由は、モデルに利用者もログインもないことです。

## 検査が確認すること

`scripts/check-standards.sh` は次の点を確認します。

- すべての要求に扱いがあること。すべての影響に、区分と立場ごとの説明があること。分岐の書き忘れは Lyren の型検査が拒否します。
- 扱いが `met` か `partly` のすべての要求に `standards/claims/` のファイルがあること。`support` が `partly_proven` のすべての設計判断と影響の説明にもファイルがあること。ほかの要求・設計判断・影響の説明にはファイルがないこと。
- `standards/claims/` の `vocabulary.lyr` 以外のファイル名が、要求・設計判断・影響の説明のいずれかの名前と一致すること。
- `standards/claims/` の各ファイルが `proofs/` のモジュールから import する名前は、そのモジュールに宣言があること。各証拠の定義に `proofs/` の定理の名前が1つ以上あること。
- すべての証拠が型検査を通ること。
- `standards/ids.lyr` のすべての識別子が、一覧にちょうど1回あること。対象は文書・要求・設計判断・影響・OAuth の区分・立場の一覧です。検査は要求を文書ごとに数えます。そのため、引用元の文書が文書の一覧にない要求も拒否します。
- `standards/ids.lyr` の OAuth の区分の一覧が `spec/redemption.lyr` と同じであること。対応表を生成するプログラムは `spec/` を import できないため、一覧を2か所に書いています。
- `spec/` の `// standards:` のコメントにあるすべての名前が、要求か設計判断か影響の識別子であること。コメントの形式が[規則からの参照](#規則からの参照)の説明と一致すること。
- `spec/` のすべての定義と `proofs/` のすべての公開の定理が、命題か証拠で使われているか、`standards/uncited.txt` にあること。この検査は[命題や証拠が使わない規則と定理](#命題や証拠が使わない規則と定理)で説明します。
- `generated/standards/` の対応表がプログラムの出力と一致すること。

このスクリプトは検査を段階に分けて実行します。`theorems` の段階は、`standards/claims/` のファイルの import と各証拠が `proofs/` の定理を使うことを確認します。`references` の段階は、`spec/` の `// standards:` のコメントを確認します。`evidence` の段階は、ファイルの有無と証拠が型検査を通るかを確認します。`theorems` と `evidence` の段階は、要求・設計判断・影響のすべてを対象にします。`citations` の段階は、どの命題や証拠も使わない規則と定理を見つけます。

このスクリプトは、`mutations/standards/` の各パッチをそれぞれ別のファイルのコピーに適用します。各パッチは、宣言・`standards/claims/` のファイル・`uncited.txt`・規則・対応表のいずれかに誤りを加えます。検査がコピーを想定した段階とエラーで拒否しない場合、スクリプトは失敗します。パッチを適用したコピーでも、`evidence` の段階は命題のファイルの有無を常に全件確認します。証拠を型検査するのは、`wrong-theorem.patch`・`wrong-effect-theorem.patch`・`rename-module.patch` の場合だけです。このとき型検査の対象は、パッチが対象にする命題1つだけです。

### 命題や証拠が使わない規則と定理

どの命題や証拠も使わない規則や定理がある場合、要求や設計判断の宣言が漏れている可能性があります。そのため検査は、`standards/uncited.txt` に理由とともに記載していない規則や定理を拒否します。

命題か証拠が定義の名前を書いている場合、検査はその定義を使用済みとみなします。`spec/`・`proofs/`・`standards/claims/` の別の定義を経由した使用も含みます。検査は、ソースコードに書かれた名前を比較します。検査の対象は次のとおりです。

- `spec/` のトップレベルのすべての定義。型も含む
- `proofs/` で `{pub}` と `opaque` を付けて宣言したすべての定理

`uncited.txt` の各行は、次のどちらかの形式で書きます。

- `<モジュール>.<名前>: <理由>`: 1つの規則か定理。その規則や定理が使う別の定理には、行は不要です。一覧にある定理だけが使う `spec/` の定義には、個別の行が必要です。
- `<モジュール>.*: <理由>`: モジュールのすべての規則と定理。この形式は、どの命題や証拠も使わないモジュールだけに使います。例は、要求をまだ宣言していない新しい規則のモジュールです。

行が示す規則や定理を命題か証拠が使っている場合と、行の名前が存在しない場合も、検査は失敗します。この場合は、その行を削除してください。

検査には次の限界があります。

- 使用済みの関数に追加した新しい分岐は見つけません。
- 命題がその定義について述べていることは示しません。ほぼすべての命題が `rule` を使い、`rule` は `spec/` の大半の定義を使います。
- 同じモジュールの定義か import した定義と同じ名前の局所的な変数も、定義の使用とみなします。`p.client` や `client := 1` の `client` のようなフィールド名と、`(w : world)` のコロンの前の名前は、使用とみなしません。
- 理由が正しいことは確認しません。

## 検査が確認しないこと

次の点は人がレビューで確認します。

- 要求の載せ忘れがないこと。検査が見つけるのは、`ids.lyr` にある識別子がどの配列にもない場合だけです。
- 原文の写し間違いがないこと。
- 各命題が原文・設計判断・影響の説明の意味と合っていること。`0 = 0` のような対象と無関係な命題も型検査を通ります。
- 命題のない設計判断と影響の説明が正しいこと。
- 扱いの説明の文と残る部分の説明の文が命題と定理に合っていること。
- `standards/uncited.txt` の理由が正しいこと。
- `spec/` の `// standards:` のコメントが、その分岐に当てはまる宣言を示していること。

## 要求の追加

コマンドはリポジトリのルートディレクトリで実行してください。事前に [証明の検査](../../README.ja.md#証明の検査) の手順で Lyren をインストールしてください。

1. `standards/ids.lyr` の `requirement_id` に識別子を追加します。
2. `standards/documents.lyr` の URL にある原文書で、節番号・強さ・原文を確認します。検査はこれらを原文書と照合しません。

   文書が未宣言の場合は、先に文書を宣言します。

   - `ids.lyr` の `document_id` に識別子を追加する
   - `documents.lyr` の `all_documents`・`document_number`・`document_of` に追加する
   - `emit.lyr` の `let env.ids.(...)` で識別子を import して `document_item` に追加する
   - `requirements.lyr` の `let env.ids.(...)` で識別子を import する

   原文は次のように引用してください。

   - 適用条件を含めて、文全体を引用する
     - 例外: 1つの文が述べる複数の要求を別々の要求として宣言する場合は、要求ごとに該当する部分だけを引用してもよい
   - 箇条書きの項目は、導入文の後に項目を続けて引用する。例は "The authorization server MUST: verify that the authorization code is valid"
   - 改行と連続する空白は、空白1つに置き換える

3. `proofs/` の定理の主張を読んで、扱いを決めます。定理の名前から判断しないでください。定理が要求の一部しか示さない場合は `partly` にします。扱いの説明は英語と日本語の両方を書きます。
4. 扱いが `met` か `partly` の場合は、`standards/claims/<識別子>.lyr` を作成します。検査器の容量が小さいため、1つのファイルには1つの要求だけを書きます。ファイルが容量を超えると、`lyr` が何も表示せずに失敗することがあります。このときスクリプトは、容量を超えた可能性を表示します。

   - `<識別子>_claim` は原文から書く。定理の主張を写さない。定理の主張を写した命題は、原文と意味が違っていても型検査を通る
   - 証明できない部分は命題に含めず、扱いの説明に書く
   - 命題の前提が規則の結果や履歴の記録に依存する場合は、その前提が実際に成り立つことを同じ命題の別の部分で示す。示さないと、前提が一度も成り立たない規則でも命題が成り立つ。例えば `code_reuse_revokes_claim` の `tokens_of_a_recorded_code_are_revoked` は、再提示が記録されたコードのトークンが失効していることを述べる。同じ命題の `the_replay_is_recorded` は、確認を通った発行先のクライアントの再提示を規則が記録することを述べる
   - `standards/claims/vocabulary.lyr` の語彙を使う
   - `<識別子>_evidence` は `proofs/` の定理から組み立てる。各定理は `let env.<モジュール名>.(...)` で名前を指定して import する

   例として、`code_expires_shortly` の原文は "The authorization code MUST expire shortly after it is issued to mitigate the risk of leaks." です。`standards/claims/code_expires_shortly.lyr` は、この要求を次の命題で述べます。

   ```
   let {pub} code_expires_shortly_claim : type 0 := (
     expired_code_changes_nothing :
       forall (w : world) (p : presentation) (g : grant) ->
         unused_and_expired w p g -> changes_nothing w p,
     expired_code_is_not_accepted :
       forall (w : world) (p : presentation) (g : grant) ->
         unused_and_expired w p g -> not_accepted w p
   )
   ```

   2つの欄の前提 `unused_and_expired` は、コードが未使用で状態の時刻が有効期限に達していることを表します。1つ目の欄は、そのようなコードのリクエストが何も変更しないことを述べます。2つ目の欄は、規則がそのリクエストを受理しないことを述べます。規則は有効期限をホストから受け取り、有効期間の長さを制限しません。そのため命題は "shortly" の意味を含めず、扱いの説明がこの点を記述します。

5. `standards/requirements.lyr` の `requirement_of` に分岐を追加します。分岐には `name`・`document`・`section`・`strength`・`text`・`versions`・`treatment` の欄を書きます。分岐の識別子は `ids.code_reuse_denied` のような修飾名で書きます。この識別子の import は不要です。`name` には識別子と同じ文字列を指定します。`met` のようにまだ import していないコンストラクターは、`let env.types.(...)` に追加します。
6. `standards/requirements.lyr` の配列の1つに、識別子を修飾名で1行追加します。次に、`each_requirement` にあるその配列の範囲の終わりを配列の件数に合わせます。範囲は `rfc7636_sections_4_1_to_4_3[0..6]` のように書きます。終わりが件数より大きいと、`lyr check` が `This range ends past the last element` で止まります。終わりが件数より小さいと、検査は要求の漏れを見つけて `completeness` の段階で失敗します。

   配列は文書と節ごとに分かれています。たとえば `rfc7636_sections_4_1_to_4_3` は RFC 7636 の 4.1 節から 4.3 節の要求の配列です。`each_requirement` は配列を順に処理します。文書と節に合う配列を選んでください。

   `scripts/check-standards.sh` は、出力用の各プログラムを `lyr run --interpret` で evaluator に実行させます。Lyren `nightly-2027-01-02.1` での測定では、要求の合計が235件まで、すべてのプログラムが成功しました。238件では、プログラムが `Not checked: the checker's steps limit was reached` を出力して停止しました。10件を超える配列を使っても、この上限は下がりませんでした。この測定では、全文書の既存の宣言を複写して件数を増やしました。そのため、新しい宣言の長さによって上限は変わる可能性があります。evaluator は出力の大きさも制限します。そのため、各プログラムは対応表か一覧を1つだけ出力します。

   evaluator を `lyr build` に置き換えないでください。同じ測定で、すべてを出力する1つの native プログラムは、92件では成功し、102件では失敗しました。このとき `lyr build` は `Not compiled: the generator's limit on text literals was reached` を出力しました。`requirements.lyr` を文書ごとのモジュールに分けても、結果は変わりませんでした。

   新しい文書の場合は、その文書の配列を作って `each_requirement` に加えます。宣言済みの文書の要求を追加する場合は、`render.lyr` と `emit.lyr` を編集しません。

7. 英語と日本語の対応表を再生成します。出力は一時ファイルに書き込み、その後で生成先に移動します。出力先に直接リダイレクトすると、プログラムが実行される前にファイルが空になります。そのため生成に失敗すると、空のファイルが残ります。証拠が `proofs/` にない名前を import するなどの理由で定理の名前を `standards/claims/` から読み取れない場合、スクリプトは対応表を出力せずに `FAIL` で終了します。

   Linux x86_64 で再生成します。

   ```sh
   PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-standards.sh --print en > generated/standards/conformance.md.tmp &&
     mv generated/standards/conformance.md.tmp generated/standards/conformance.md
   PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-standards.sh --print ja > generated/standards/conformance.ja.md.tmp &&
     mv generated/standards/conformance.ja.md.tmp generated/standards/conformance.ja.md
   ```

   macOS で Docker を使って再生成します。

   ```sh
   LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-standards.sh --print en > generated/standards/conformance.md.tmp &&
     mv generated/standards/conformance.md.tmp generated/standards/conformance.md
   LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-standards.sh --print ja > generated/standards/conformance.ja.md.tmp &&
     mv generated/standards/conformance.ja.md.tmp generated/standards/conformance.ja.md
   ```

8. `mutations/standards/` のすべてのパッチが適用できることを確認します。一部のパッチは、編集した行を変更対象にしています。たとえば `drop-requirement.patch` と `repeat-requirement.patch` は配列 `oauth21_sections_7_5_3_and_10_2` を変更します。`drop-requirement.patch` は `each_requirement` にあるこの配列の範囲も変更します。`drop-treatment-arm.patch` は `requirement_of` の分岐を削除します。次のパッチは `standards/claims/` のファイルを変更します。

   - `rename-theorem.patch`: `code_reuse_denied.lyr` が import する定理を、`proofs/` に宣言がない名前に置き換える
   - `wrong-theorem.patch`: `code_expires_shortly.lyr` の定理を、命題を証明しない定理に置き換える
   - `drop-evidence.patch`: `matching_verifier_continues.lyr` を削除する
   - `extra-evidence.patch`: 扱いが `host_duty` の要求のファイル `code_lifetime_is_limited.lyr` を追加する
   - `rename-module.patch`: 影響の命題のファイルの import を、存在しないモジュールに置き換える
   - `wrong-effect-theorem.patch`: 影響の証拠の定理を、命題を証明しない定理に置き換える
   - `drop-decision-evidence.patch`: 設計判断の命題のファイルを削除する
   - `extra-effect-evidence.patch`: `support` が `unproven` の影響の説明に命題のファイルを追加する

   次のパッチは、`uncited.txt` の検査を試します。

   - `drop-uncited-entry.patch`: どの命題や証拠も使わない定理の行を削除する
   - `extra-uncited-entry.patch`: 証拠が使う定理の行を追加する
   - `unknown-uncited-entry.patch`: 存在しない定理の行を追加する
   - `add-uncited-rule.patch`: どの命題や証拠も使わない規則を `spec/issue.lyr` に追加する
   - `add-rule-of-exception.patch`: `uncited.txt` にある定理だけが使う規則を追加する
   - `add-rule-named-as-field.patch`: レコードのフィールドと同じ名前の定義を `spec/model.lyr` に追加する

   次のパッチは、`spec/` からの参照の検査を試します。

   - `unknown-reference.patch`: コメントの名前を、宣言にない名前に変更する
   - `malformed-reference.patch`: 2つの名前の間のコンマを削除する

   次のコマンドが報告したパッチは作り直してください。

   ```sh
   for patch in mutations/standards/*.patch; do
     git apply --check "$patch" || echo "recreate: $patch"
   done
   ```

9. 検査を実行します。成功した場合、最後の行は `OK` です。

   Linux x86_64 で検査します。

   ```sh
   PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-standards.sh
   ```

   macOS で Docker を使って検査します。

   ```sh
   LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-standards.sh
   ```

### 影響と設計判断の追加

影響と設計判断には扱いがありません。扱いの代わりに、設計判断と影響の説明はそれぞれ `support` を持ちます。上の手順は、次の点を変えて実施します。

- 手順3: 扱いの代わりに `support` を選ぶ。`proofs/` の定理の主張を読んで判断する。`partly_proven` の場合は、残る部分を英語と日本語で書く。`unproven` の場合は、理由を英語と日本語で書く
- 手順4: `partly_proven` の場合は、`standards/claims/<名前>.lyr` を作成する。`unproven` の場合は、このファイルを作成しない
  - `<名前>_claim` は、設計判断か影響の説明の内容を表すように書く。定理の主張は写さない
  - 設計判断や説明の文のうち命題が示さない内容は、文を直すか残る部分に書く
  - ホストが行う照合の結果に依存する内容は、残る部分に書く
  - 手順4のほかの決まりも適用する

ほかの手順で編集するファイルと定義は次のとおりです。

- 設計判断: `ids.lyr` の `decision_id`・`decisions.lyr` の `all_decisions` と `decision_of`・`emit.lyr` の `decision_item`
- 影響: `ids.lyr` の `effect_id`・`effects.lyr` の `all_effects` と `effect_name` と `effect_title` と `consequence_of`・`emit.lyr` の `effect_item`

`consequence_of` には、影響ごとに6つの分岐が必要です。分岐は2つの区分と3つの立場の組み合わせです。
