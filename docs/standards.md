# Standards

English | [日本語](ja/standards.md)

This document explains what `standards/` declares, what its check confirms and how to add a requirement.

`standards/` declares in Lyren how this repository treats the requirements of the standards. A program generates a conformance table from these declarations. The table is available in [English](../generated/standards/conformance.md) and in [Japanese](../generated/standards/conformance.ja.md).

So far, `standards/` declares requirements of RFC 6749, RFC 7636, RFC 8252, RFC 8414, RFC 9700 and OpenID Connect Core 1.0 on the issuance and exchange of authorization codes. It also declares some of the requirements of the OAuth 2.1 draft on the same subject. For example, it does not declare the `iss` parameter of the authorization response, which section 4.1.2 of the draft describes. These are not all the requirements of the standards in scope. The rules in `spec/` remain authoritative, and `standards/` does not change them.

## Declarations

The files in `standards/` have the following roles:

- `ids.lyr`: the identifiers of documents, requirements, design decisions, effects, OAuth versions and parties. The code calls a party `stance`
- `types.lyr`: the types of the declarations
- `documents.lyr`, `requirements.lyr`, `decisions.lyr` and `effects.lyr`: the declarations that the following sections describe
- `claims/`: propositions and their proofs for requirements, design decisions and effects
- `claims/vocabulary.lyr`: the terms that the propositions use, such as `changes_nothing`, `not_accepted` and `presented_by_owner`
- `words.lyr` and `render.lyr`: the wording and the structure of the table
- `emit.lyr`: the lists of identifiers, treatments and supports that the check reads
- `print_en.lyr`, `print_ja.lyr`, `print_items.lyr` and `print_treatments.lyr`: the programs that print the English table, the Japanese table and the two lists
- `uncited.txt`: the rules and theorems that no claim uses, each with the reason

`standards/` does not build on its own. `render.lyr` imports the theorem names of the table from the module `cited`. `scripts/check-standards.sh` reads these names from the files in `standards/claims/` and generates `cited.lyr` in a temporary directory.

### Documents

A document is a standard or a draft that requirements quote. `standards/documents.lyr` records the following items for each document:

- label
- title
- version
- maturity: published or Internet-Draft
- URL

The declared documents are RFC 6749, RFC 7636, RFC 8252, RFC 8414, RFC 9700, OpenID Connect Core 1.0 and the OAuth 2.1 draft.

### Requirements and treatments

A requirement is one statement quoted from a document. `standards/requirements.lyr` declares each requirement in one branch of `requirement_of`. The branch records the following items:

- the name, which is the same text as the identifier
- the document and the section
- the strength: `must`, `must_not`, `should`, `should_not`, `may` or `unstated`
  - Declare REQUIRED as `must`, RECOMMENDED as `should` and OPTIONAL as `may`.
  - Declare `unstated` if the quoted sentence has no requirement word of RFC 2119, such as MUST. Definitions of error codes are an example.
  - If one sentence has more than one requirement word, declare the strength of the word that applies to the requirement that you declare. If you declare the sentence as one requirement, declare the strength of the strongest word.
- the original text
- the OAuth versions: `both_versions`, `only_2_0` or `only_2_1`
  - Declare `only_2_0` if a requirement of an RFC conflicts with the OAuth 2.1 draft. Describe how the draft treats the point in the explanation of the treatment. For example, `challenge_method_defaults_to_plain` is `only_2_0` because the draft prohibits `plain`.
  - Declare `both_versions` if the wording differs from the draft but the requirement does not conflict with the draft.
  - Declare `only_2_1` for a requirement of the OAuth 2.1 draft that applies only to OAuth 2.1. For example, `plain_method_is_forbidden` is `only_2_1`. You may declare a requirement whose wording is specific to the draft, even if it overlaps with a requirement of an RFC. For example, `access_token_is_returned_once` overlaps with `code_reuse_denied`. If the draft repeats the wording of a requirement that is declared as `both_versions`, do not declare it again.

The same branch gives each requirement one treatment. There are five treatments:

- `met`: the evidence shows the requirement. The table shows "met"
- `partly`: the evidence shows only a part of the requirement. The declaration also explains what remains. The table shows "partly met"
- `host_duty`: the host is responsible for the requirement. The declaration explains what the host must do. The table shows "host duty"
- `unaddressed`: the project does not address the requirement. The declaration gives the reason. The table shows "not addressed"
- `not_applicable`: the requirement does not apply to this project. The declaration gives the reason. The table shows "not applicable"

A treatment does not cite theorems. `met` takes no argument, and `partly` takes only the explanation of what remains. Both need the evidence that the next section describes. No requirement is declared as `met` yet.

### Claims and evidence

A claim file holds a proposition and its proof. Requirements, design decisions and effects use claim files in the same way.

Each design decision and each explanation of an effect has one `support`:

- `partly_proven`: the proposition shows only a part of the decision or explanation. The declaration also explains what remains. The table shows "partly proven"
- `unproven`: there is no proposition. The declaration gives the reason. The table shows "not proven"

Each of the following has the file `standards/claims/<name>.lyr`:

- a requirement that is `met` or `partly`. `<name>` is the identifier
- a design decision that is `partly_proven`. `<name>` is the identifier
- an explanation of an effect that is `partly_proven`. `<name>` is `<effect>_<version>_<party>`, such as `redirect_uri_omission_oauth_2_0_legitimate_client`

No other requirement, design decision or explanation has such a file. The file is written in the dependent dialect of Lyren and declares two items:

- `<name>_claim`: a proposition that states what the requirement, the design decision or the explanation means
- `<name>_evidence`: a proof of the proposition, built from theorems in `proofs/`

The type checker confirms that the evidence proves the proposition, so it rejects a theorem that does not fit. It does not compare the proposition with the quoted text or with the explanation.

For each claim file, the table links to the file and lists theorems. `scripts/check-standards.sh` reads the theorem names from the definition of `<name>_evidence`. A theorem appears in the table if all of the following are true:

- `proofs/` declares it with `opaque`
- the claim file imports it by name
- the definition of `<name>_evidence` names it

A theorem that the evidence uses only through another definition in the same file does not appear. Put such a helper lemma in `proofs/`.

### References from the rules

A comment in `spec/` names the declarations that a branch of a rule follows. It does not repeat the section or the text of the standard. The comment has the following form:

```
// standards: code_reuse_denied, code_reuse_revokes
// standards: invalid_client_error. <a reason that the declaration does not give>
```

Each name is the identifier of a requirement, a design decision or an effect. Look up the name in the [conformance table](../generated/standards/conformance.md). If a requirement is not declared yet, a comment may still cite the standard directly.

### Design decisions

A design decision is a judgment of this project, such as an interpretation of a standard. `standards/decisions.lyr` records the following items for each decision:

- name, which is the same text as the identifier
- title
- reason
- related requirements
- `support`, which [Claims and evidence](#claims-and-evidence) describes

### Effects of choices

An effect explains what a choice means for each party. For each effect, `standards/effects.lyr` records one explanation for each of the following parties, separately for OAuth 2.0 and OAuth 2.1:

- the user: `user`
- the legitimate client: `legitimate_client`
- a third party: `third_party`

Each combination of a version and a party has its own text and its own `support`. `standards/` builds the name of each explanation from `effect_name`, `version_name` and `stance_name` in `effects.lyr`.

The only declared effect is the omission of `redirect_uri` in the token request. Its two explanations for the user are `unproven`, because the model has neither users nor sign-in.

## What the check confirms

`scripts/check-standards.sh` confirms the following:

- Every requirement has a treatment, and every effect has an explanation for each OAuth version and party. The Lyren type checker rejects a missing branch.
- Every `met` or `partly` requirement has a claim file. Every `partly_proven` design decision and explanation of an effect also has one. No other requirement, design decision or explanation has one.
- Every file in `standards/claims/` except `vocabulary.lyr` is named after a requirement, a design decision or an explanation of an effect.
- Every name that a claim file imports from a module of `proofs/` is declared in that module. Every `<name>_evidence` definition names at least one theorem of `proofs/`.
- The evidence in every claim file passes the type check.
- The lists contain every identifier in `standards/ids.lyr` exactly once. This applies to documents, requirements, design decisions, effects, OAuth versions and parties. The check counts requirements document by document, so it also rejects a requirement whose document is missing from the list of documents.
- The list of OAuth versions in `standards/ids.lyr` is the same as in `spec/redemption.lyr`. The program that generates the table cannot import `spec/`, so the list is written in both places.
- Every name in a `// standards:` comment in `spec/` is the identifier of a requirement, a design decision or an effect, and the comment has the form that [References from the rules](#references-from-the-rules) describes.
- Every definition in `spec/` and every public theorem in `proofs/` is used by a claim or listed in `standards/uncited.txt`. [Rules and theorems without a claim](#rules-and-theorems-without-a-claim) describes this check.
- The tables in `generated/standards/` are identical to the output of the programs.

The script runs the check in stages. The `theorems` stage checks the imports of the claim files and whether each evidence uses a theorem of `proofs/`. The `references` stage checks the `// standards:` comments in `spec/`. The `evidence` stage checks which claim files exist and whether the evidence type checks. The `theorems` and `evidence` stages cover requirements, design decisions and effects. The `citations` stage finds the rules and theorems that no claim uses.

The script also applies each patch in `mutations/standards/` to its own copy of the files. Each patch introduces an error into the declarations, the claim files, `uncited.txt`, a rule or the table. The script fails if the check does not reject the copy at the expected stage with the expected error. For a patched copy, the `evidence` stage always checks which claim files exist. It type-checks evidence only for `wrong-theorem.patch`, `wrong-effect-theorem.patch` and `rename-module.patch`, and only the proposition that the patch targets.

### Rules and theorems without a claim

A rule or a theorem that no claim uses can mean that a requirement or a design decision is not declared yet. The check therefore rejects it unless `standards/uncited.txt` lists it with a reason.

A claim uses a definition if the proposition or the evidence names it, directly or through other definitions in `spec/`, `proofs/` and `standards/claims/`. The check compares names in the source text. It covers the following:

- every top-level definition in `spec/`, including types
- every theorem in `proofs/` that is declared with `{pub}` and `opaque`

Each line of `uncited.txt` has one of the following forms:

- `<module>.<name>: <reason>`: one rule or theorem. The theorems that it uses need no line of their own. A definition in `spec/` that only listed theorems use needs its own line.
- `<module>.*: <reason>`: every rule and theorem of a module. Use this form only for a module that no claim uses, such as a module of new rules whose requirements are not declared yet.

The check also rejects a line if a claim uses what the line names, or if the name does not exist. Remove the line in these cases.

The check has the following limits:

- It does not find a new branch in a function that a claim already uses.
- It does not show that the claim says something about the definition. Almost every claim uses `rule`, and `rule` uses most of the definitions in `spec/`.
- It counts a local variable as a use if a definition in the same module or an imported definition has the same name. It does not count field names, such as `client` in `p.client` and `client := 1`, or the names before the colon in `(w : world)`.
- It does not confirm that a reason is correct.

## What the check does not confirm

A person has to review the following points:

- No requirement is missing. The check finds only a requirement that `ids.lyr` defines and no array contains.
- Each quoted text matches the original text.
- Each proposition means what the quoted text, the design decision or the explanation of the effect says. A proposition that says nothing about it, such as `0 = 0`, also passes the type check.
- Each design decision and explanation of an effect that has no proposition is correct.
- Each explanation of a treatment or of what remains matches the proposition and the theorems.
- Each reason in `standards/uncited.txt` is correct.
- Each `// standards:` comment in `spec/` names the declaration that applies to the branch.

## Adding a requirement

Run the commands from the repository root. Install Lyren first as shown in [Check the proofs](../README.md#check-the-proofs).

1. In `standards/ids.lyr`, add an identifier to `requirement_id`.
2. Take the section, the strength and the text from the original document at the URL in `standards/documents.lyr`. The check does not compare them with the original document.

   If the document is not declared yet, declare it first:

   - add it to `document_id` in `ids.lyr`
   - add it to `all_documents`, `document_number` and `document_of` in `documents.lyr`
   - in `emit.lyr`, import the identifier in `let env.ids.(...)` and add it to `document_item`
   - in `requirements.lyr`, import the identifier in `let env.ids.(...)`

   Quote the text as follows:

   - Quote the whole sentence, including the conditions under which it applies.
     - Exception: if one sentence states several requirements and you declare them as separate requirements, you may quote for each requirement only the part that applies to it.
   - For an item of a bulleted list, quote the introductory sentence followed by the item. An example is "The authorization server MUST: verify that the authorization code is valid".
   - Replace each line break and each run of consecutive spaces with one space.

3. Read the statements of the theorems in `proofs/` and choose a treatment. Do not judge from the name of a theorem. If the theorems show only a part of the requirement, choose `partly`. Write each explanation in English and Japanese.
4. For `met` or `partly`, create `standards/claims/<identifier>.lyr`. Write only one requirement in one file, because the capacity of the checker is small. When a file exceeds the capacity, `lyr` can fail without printing anything. The script then reports that the capacity may be exceeded.

   - Write `<identifier>_claim` from the original text. Do not copy the statement of a theorem. A copied statement passes the type check even if it means something other than the original text.
   - Leave what you cannot prove out of the proposition, and describe it in the explanation of the treatment.
   - If a premise of the proposition depends on a result of the rules or on a record in the history, show in another part of the same proposition that the premise actually holds. Otherwise the proposition also holds for rules that never make the premise true. For example, `tokens_of_a_recorded_code_are_revoked` in `code_reuse_revokes_claim` states that the tokens of a code with a recorded replay are revoked. `the_replay_is_recorded` in the same proposition states that the rules record a replay by the original client that passes the checks.
   - Use the terms in `standards/claims/vocabulary.lyr`.
   - Build `<identifier>_evidence` from theorems in `proofs/`. Import each theorem by name with `let env.<module>.(...)`.

   For example, `code_expires_shortly` quotes "The authorization code MUST expire shortly after it is issued to mitigate the risk of leaks." `standards/claims/code_expires_shortly.lyr` states the requirement as follows:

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

   Both fields have the premise `unused_and_expired`, which means that the code is still unused and that the clock in the state has reached the expiry time of the code. The first field states that a request with such a code changes nothing. The second field states that the rules do not accept the request. The rules take the expiry time from the host and do not limit the lifetime. The proposition therefore leaves out "shortly", and the explanation of the treatment describes this point.

5. In `standards/requirements.lyr`, add a branch to `requirement_of` with the fields `name`, `document`, `section`, `strength`, `text`, `versions` and `treatment`. Write the identifier as a qualified name, such as `ids.code_reuse_denied`. You do not need to import it. Set `name` to the same text as the identifier. Add to `let env.types.(...)` each constructor that the file does not import yet, such as `met`.
6. In `standards/requirements.lyr`, add the identifier to one array, on its own line and as a qualified name. Then set the end of the range for that array in `each_requirement` to the number of items, as in `rfc7636_sections_4_1_to_4_3[0..6]`. If the end is larger than the number of items, `lyr check` stops with `This range ends past the last element`. If the end is smaller, the check fails at the `completeness` stage because a requirement is missing.

   The arrays are divided by document and section. For example, `rfc7636_sections_4_1_to_4_3` holds the requirements of sections 4.1 to 4.3 of RFC 7636. `each_requirement` processes the arrays in order. Choose the array that matches the document and the section.

   `scripts/check-standards.sh` runs each printing program in the evaluator with `lyr run --interpret`. With Lyren `nightly-2027-01-02.1`, every program passed with up to 235 requirements in total. With 238 requirements, the programs stopped with `Not checked: the checker's steps limit was reached`. Arrays with more than 10 items did not lower this limit. The measurement added copies of the existing declarations of all documents, so the length of new declarations can change the limit. The evaluator also limits the size of the output, so each program prints one table or one list.

   Do not replace the evaluator with `lyr build`. In the same measurement, one native program that printed everything passed with 92 requirements and failed with 102. `lyr build` then printed `Not compiled: the generator's limit on text literals was reached`. Dividing `requirements.lyr` into one module for each document did not change this result.

   If the document is new, create an array for the document and add the array to `each_requirement`. To add a requirement of a declared document, you do not edit `render.lyr` or `emit.lyr`.

7. Regenerate the English and Japanese tables. Write each output to a temporary file and then move the file to its destination. A direct redirection to the destination would empty the file before the program runs, so a failed run would leave an empty file. If the script cannot read the theorem names from `standards/claims/`, for example because evidence imports a name that `proofs/` does not declare, it ends with `FAIL` and prints no table.

   On Linux x86_64:

   ```sh
   PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-standards.sh --print en > generated/standards/conformance.md.tmp &&
     mv generated/standards/conformance.md.tmp generated/standards/conformance.md
   PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-standards.sh --print ja > generated/standards/conformance.ja.md.tmp &&
     mv generated/standards/conformance.ja.md.tmp generated/standards/conformance.ja.md
   ```

   On macOS with Docker:

   ```sh
   LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-standards.sh --print en > generated/standards/conformance.md.tmp &&
     mv generated/standards/conformance.md.tmp generated/standards/conformance.md
   LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-standards.sh --print ja > generated/standards/conformance.ja.md.tmp &&
     mv generated/standards/conformance.ja.md.tmp generated/standards/conformance.ja.md
   ```

8. Confirm that every patch in `mutations/standards/` still applies. Some patches change the lines that you edited. For example, `drop-requirement.patch` and `repeat-requirement.patch` change the array `oauth21_sections_7_5_3_and_10_2`, and `drop-requirement.patch` also changes its range in `each_requirement`. `drop-treatment-arm.patch` removes a branch of `requirement_of`. The following patches change files in `standards/claims/`:

   - `rename-theorem.patch`: replaces an imported theorem in `code_reuse_denied.lyr` with a name that `proofs/` does not declare
   - `wrong-theorem.patch`: replaces a theorem in `code_expires_shortly.lyr` with one that does not prove the proposition
   - `drop-evidence.patch`: deletes `matching_verifier_continues.lyr`
   - `extra-evidence.patch`: adds `code_lifetime_is_limited.lyr` for a requirement that is `host_duty`
   - `rename-module.patch`: replaces an import in the claim file of an effect with a module that does not exist
   - `wrong-effect-theorem.patch`: replaces a theorem in the evidence for an effect with one that does not prove the proposition
   - `drop-decision-evidence.patch`: deletes the claim file of a design decision
   - `extra-effect-evidence.patch`: adds a claim file for an explanation of an effect that is `unproven`

   The following patches test the check of `uncited.txt`:

   - `drop-uncited-entry.patch`: removes the line of a theorem that no claim uses
   - `extra-uncited-entry.patch`: adds a line for a theorem that a claim uses
   - `unknown-uncited-entry.patch`: adds a line for a theorem that does not exist
   - `add-uncited-rule.patch`: adds a rule to `spec/issue.lyr` that no claim uses
   - `add-rule-of-exception.patch`: adds a rule that only a theorem in `uncited.txt` uses
   - `add-rule-named-as-field.patch`: adds a definition to `spec/model.lyr` with the name of a record field

   The following patches test the check of the references from `spec/`:

   - `unknown-reference.patch`: changes a name in a comment to one that is not declared
   - `malformed-reference.patch`: removes the comma between two names

   Recreate each patch that the following command reports:

   ```sh
   for patch in mutations/standards/*.patch; do
     git apply --check "$patch" || echo "recreate: $patch"
   done
   ```

9. Run the check. The last line of a successful run is `OK`.

   On Linux x86_64:

   ```sh
   PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-standards.sh
   ```

   On macOS with Docker:

   ```sh
   LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-standards.sh
   ```

### Adding an effect or a design decision

An effect and a design decision have no treatment. Instead, each design decision and each explanation of an effect has a `support`. Follow the steps above with the following differences:

- Step 3: choose a `support` instead of a treatment. Judge from the statements of the theorems in `proofs/`. For `partly_proven`, write what remains in English and Japanese. For `unproven`, write the reason in English and Japanese.
- Step 4: for `partly_proven`, create `standards/claims/<name>.lyr`. For `unproven`, do not create the file.
  - Write `<name>_claim` so that it states the content of the design decision or of the explanation. Do not copy the statement of a theorem.
  - If the design decision or the explanation says something that the proposition does not show, correct the text or describe that content in what remains.
  - Describe content that depends on the result of a comparison by the host in what remains.
  - The other rules of step 4 also apply.

In the other steps, edit the following files and definitions:

- design decision: `decision_id` in `ids.lyr`, `all_decisions` and `decision_of` in `decisions.lyr`, and `decision_item` in `emit.lyr`
- effect: `effect_id` in `ids.lyr`, `all_effects`, `effect_name`, `effect_title` and `consequence_of` in `effects.lyr`, and `effect_item` in `emit.lyr`

`consequence_of` needs six branches for each effect, one for each combination of the two OAuth versions and the three parties.
