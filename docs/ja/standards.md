# 標準仕様の宣言

[English](../standards.md) | 日本語

この文書では、`standards/` が宣言する内容と検査の範囲を説明します。要求を追加する手順も説明します。

`standards/` は、このリポジトリが標準仕様の要求をどう扱うかを Lyren で宣言します。プログラムがこの宣言から対応表を生成します。対応表には [英語版](../../generated/standards/conformance.md) と [日本語版](../../generated/standards/conformance.ja.md) があります。

`standards/` はいま、認可コードの発行と交換に関する RFC 6749 と RFC 7636 の要求を宣言しています。`standards/` は OAuth 2.1 の草案の要求も一部だけ宣言しています。`standards/` が宣言している要求は、対象の標準仕様の全要求ではありません。規則の正本は `spec/` のままです。`standards/` は規則を変えません。

## 宣言の内容

`standards/` のファイルの役割は次のとおりです。

- `ids.lyr`: 文書・要求・設計判断・影響・OAuth の区分・立場の識別子
- `types.lyr`: 宣言に使う型
- `documents.lyr`・`requirements.lyr`・`decisions.lyr`・`effects.lyr`: 以下の各節で説明する宣言
- `words.lyr`・`render.lyr`: 対応表の文言と構成
- `emit.lyr`: 検査が読み取る引用と識別子の一覧
- `main.lyr`: 対応表とこれらの一覧を出力するプログラム

### 文書

文書は、要求の引用元となる標準仕様や草案です。`standards/documents.lyr` は、文書ごとに次の項目を記録します。

- 表示名
- 題名
- 版
- 成熟度: 公開済みかインターネットドラフトか
- URL

宣言している文書は RFC 6749・RFC 7636・OAuth 2.1 の草案です。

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

同じ分岐が、その要求の扱いを1つ宣言します。扱いは次の5種類です。

- `met`: 引用した定理が要求を示す。対応表の表示は「満たす」
- `partly`: 引用した定理が要求の一部だけを示す。残る部分の説明も宣言する。対応表の表示は「一部を満たす」
- `host_duty`: 要求を満たす責任はホストにある。ホストがすることを説明する。対応表の表示は「ホストの責任」
- `unaddressed`: このプロジェクトは要求に対応していない。理由を説明する。対応表の表示は「未対応」
- `not_applicable`: 要求はこのプロジェクトに当てはまらない。理由を説明する。対応表の表示は「対象外」

`met` と `partly` は定理を1つ以上引用します。`met` と宣言した要求はまだありません。

### 設計判断

設計判断は、標準仕様の解釈のようなこのプロジェクトの判断です。`standards/decisions.lyr` は、判断ごとに次の項目を記録します。

- 題
- 理由
- 関係する要求
- 引用する定理

設計判断は定理を引用しなくてもかまいません。その場合、対応表はモデルで証明していないことを表示します。

### 選択肢ごとの影響

影響は、ある選択がそれぞれの立場に何をもたらすかの説明です。`standards/effects.lyr` は影響ごとに、次の立場への説明を OAuth 2.0 と OAuth 2.1 に分けて記録します。

- 利用者: `user`
- 正規クライアント: `legitimate_client`
- 第三者: `third_party`

説明ごとに、引用する定理か空の一覧を指定します。宣言している影響は、トークンリクエストでの `redirect_uri` の省略だけです。

## 検査が確認すること

`scripts/check-standards.sh` は次の点を確認します。

- すべての要求に扱いがあること。すべての影響に、区分と立場ごとの説明があること。分岐の書き忘れは Lyren の型検査が拒否します。
- 引用した名前が、指定した `proofs/` のモジュールに存在すること。
- `standards/ids.lyr` のすべての識別子が、一覧にちょうど1回あること。対象は文書・要求・設計判断・影響・OAuth の区分・立場の一覧です。検査は要求を文書ごとに数えます。そのため、引用元の文書が文書の一覧にない要求も拒否します。
- `standards/ids.lyr` の OAuth の区分の一覧が `spec/redemption.lyr` と同じであること。対応表を生成するプログラムは `spec/` を import できないため、一覧を2か所に書いています。
- `generated/standards/` の対応表がプログラムの出力と一致すること。

このスクリプトは、`mutations/standards/` の各パッチをそれぞれ別のファイルのコピーに適用します。各パッチは宣言か対応表に誤りを加えます。検査がコピーを想定したエラーで拒否しない場合、スクリプトは失敗します。

## 検査が確認しないこと

次の点は人がレビューで確認します。

- 要求の載せ忘れがないこと。検査が見つけるのは、`ids.lyr` にある識別子がどの配列にもない場合だけです。
- 原文の写し間違いがないこと。
- 引用した定理が要求を本当に満たすこと。
- 説明の文が引用した定理と合っていること。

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

3. `proofs/` の定理の主張を読んで、扱いを決めます。定理の名前から判断しないでください。定理が要求の一部しか示さない場合は `partly` にします。扱いの説明は英語と日本語の両方を書きます。引用できるのは `proofs/` の名前だけです。
4. `standards/requirements.lyr` の `requirement_of` に分岐を追加します。分岐には `name`・`document`・`section`・`strength`・`text`・`versions`・`treatment` の欄を書きます。分岐の識別子は `ids.code_reuse_denied` のような修飾名で書きます。この識別子の import は不要です。`name` には識別子と同じ文字列を指定します。`met` のようにまだ import していないコンストラクターは、`let env.types.(...)` に追加します。
5. `standards/requirements.lyr` の配列の1つに、識別子を修飾名で1行追加します。次に、`each_requirement` にあるその配列の範囲の終わりを配列の件数に合わせます。範囲は `rfc7636_sections_4_1_to_4_3[0..6]` のように書きます。終わりが件数より大きいと、`lyr check` が `This range ends past the last element` で止まります。終わりが件数より小さいと、検査は要求の漏れを見つけて `completeness` の段階で失敗します。

   配列は文書と節ごとに分かれています。たとえば `rfc7636_sections_4_1_to_4_3` は RFC 7636 の 4.1 節から 4.3 節の要求の配列です。`each_requirement` は配列を順に処理します。文書と節に合う配列を選んでください。

   1つの配列は10件以下にしてください。配列が10件を超える場合は、配列を分けて新しい配列を `each_requirement` に加えてください。配列の長さの上限は、要求の総数が増えると下がります。1つの配列を10件以下にした測定では、要求の合計が94件まで `lyr build` が成功しました。この測定は `code_reuse_denied` の宣言を複写して実施しました。そのため、宣言の長さや形によって上限は変わる可能性があります。上限に当たった場合も `lyr check` は成功します。このとき `lyr build` は `Not compiled: the generator's limit on text literals was reached` と `limit steps` を出力します。

   新しい文書の場合は、その文書の配列を作って `each_requirement` に加えます。宣言済みの文書の要求を追加する場合は、`render.lyr` と `emit.lyr` を編集しません。

6. 英語と日本語の対応表を再生成します。出力は一時ファイルに書き込み、その後で生成先に移動します。出力先に直接リダイレクトすると、プログラムが実行される前にファイルが空になります。そのため生成に失敗すると、空のファイルが残ります。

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

7. `mutations/standards/` のすべてのパッチが適用できることを確認します。一部のパッチは、編集した行を変更対象にしています。たとえば `drop-requirement.patch` と `repeat-requirement.patch` は配列 `oauth21_sections_7_5_3_and_10_2` を変更します。`drop-requirement.patch` は `each_requirement` にあるこの配列の範囲も変更します。`drop-treatment-arm.patch` は `requirement_of` の分岐を削除します。次のコマンドが報告したパッチは作り直してください。

   ```sh
   for patch in mutations/standards/*.patch; do
     git apply --check "$patch" || echo "recreate: $patch"
   done
   ```

8. 検査を実行します。成功した場合、最後の行は `OK` です。

   Linux x86_64 で検査します。

   ```sh
   PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-standards.sh
   ```

   macOS で Docker を使って検査します。

   ```sh
   LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-standards.sh
   ```

### 影響と設計判断の追加

影響と設計判断には扱いがありません。残りの手順は同じで、編集するファイルと定義は次のとおりです。

- 設計判断: `ids.lyr` の `decision_id`・`decisions.lyr` の `all_decisions` と `decision_of`・`emit.lyr` の `decision_item`
- 影響: `ids.lyr` の `effect_id`・`effects.lyr` の `all_effects` と `effect_title` と `consequence_of`・`emit.lyr` の `effect_item`

`consequence_of` には、影響ごとに6つの分岐が必要です。分岐は2つの区分と3つの立場の組み合わせです。
