# Standards

English | [日本語](ja/standards.md)

This document explains what `standards/` declares, what its check confirms and how to add a requirement.

`standards/` declares in Lyren how this repository treats the requirements of the standards. A program generates a conformance table from these declarations. The table is available in [English](../generated/standards/conformance.md) and in [Japanese](../generated/standards/conformance.ja.md).

So far, `standards/` declares requirements of RFC 6749, RFC 7636, RFC 8252, RFC 8414, RFC 9700 and OpenID Connect Core 1.0 on the issuance and exchange of authorization codes. It also declares a few requirements of the OAuth 2.1 draft. These are not all the requirements of the standards in scope. The rules in `spec/` remain authoritative, and `standards/` does not change them.

## Declarations

The files in `standards/` have the following roles:

- `ids.lyr`: the identifiers of documents, requirements, design decisions, effects, OAuth versions and parties. The code calls a party `stance`
- `types.lyr`: the types of the declarations
- `documents.lyr`, `requirements.lyr`, `decisions.lyr` and `effects.lyr`: the declarations that the following sections describe
- `claims/`: for each requirement that is met or partly met, a proposition that states its meaning and a proof of the proposition
- `claims/vocabulary.lyr`: the terms that the propositions use, such as `changes_nothing`, `not_accepted` and `presented_by_owner`
- `words.lyr` and `render.lyr`: the wording and the structure of the table
- `emit.lyr`: the lists of citations, identifiers and treatments that the check reads
- `main.lyr`: the program that prints the table and these lists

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

The same branch gives each requirement one treatment. There are five treatments:

- `met`: the evidence shows the requirement. The table shows "met"
- `partly`: the evidence shows only a part of the requirement. The declaration also explains what remains. The table shows "partly met"
- `host_duty`: the host is responsible for the requirement. The declaration explains what the host must do. The table shows "host duty"
- `unaddressed`: the project does not address the requirement. The declaration gives the reason. The table shows "not addressed"
- `not_applicable`: the requirement does not apply to this project. The declaration gives the reason. The table shows "not applicable"

A treatment does not cite theorems. `met` takes no argument, and `partly` takes only the explanation of what remains. Both need the evidence that the next section describes. No requirement is declared as `met` yet.

### Claims and evidence

Each requirement that is `met` or `partly` has the file `standards/claims/<identifier>.lyr`. A requirement with another treatment has no such file. The file is written in the dependent dialect of Lyren and declares two items:

- `<identifier>_claim`: a proposition that states what the requirement means
- `<identifier>_evidence`: a proof of the proposition, built from theorems in `proofs/`

The type checker confirms that the evidence proves the proposition, so it rejects a theorem that does not fit. It does not compare the proposition with the quoted text.

For each requirement that is `met` or `partly`, the table links to the claim file and lists theorems. `scripts/check-standards.sh` reads the theorem names from the definition of `<identifier>_evidence`. A theorem appears in the table if all of the following are true:

- `proofs/` declares it with `opaque`
- the claim file imports it by name
- the definition of `<identifier>_evidence` names it

A theorem that the evidence uses only through another definition in the same file does not appear. Put such a helper lemma in `proofs/`.

### Design decisions

A design decision is a judgment of this project, such as an interpretation of a standard. `standards/decisions.lyr` records the following items for each decision:

- title
- reason
- related requirements
- cited theorems

A design decision may cite no theorem. The table then states that the model does not prove it.

A design decision cites a theorem with two strings, the module name and the theorem name. It has no claim file, and the check confirms only that the cited name exists.

### Effects of choices

An effect explains what a choice means for each party. For each effect, `standards/effects.lyr` records one explanation for each of the following parties, separately for OAuth 2.0 and OAuth 2.1:

- the user: `user`
- the legitimate client: `legitimate_client`
- a third party: `third_party`

Each explanation names the theorems that it cites, or an empty list. An effect cites theorems in the same way as a design decision. The only declared effect is the omission of `redirect_uri` in the token request.

## What the check confirms

`scripts/check-standards.sh` confirms the following:

- Every requirement has a treatment, and every effect has an explanation for each OAuth version and party. The Lyren type checker rejects a missing branch.
- Every `met` or `partly` requirement has a claim file, and no other requirement has one. Every file in `standards/claims/` except `vocabulary.lyr` is named after a requirement.
- Every name that a claim file imports from a module of `proofs/` is declared in that module. Every `<identifier>_evidence` definition names at least one theorem of `proofs/`.
- The evidence in every claim file passes the type check.
- Every name that a design decision or an effect cites exists in the cited module in `proofs/`.
- The lists contain every identifier in `standards/ids.lyr` exactly once. This applies to documents, requirements, design decisions, effects, OAuth versions and parties. The check counts requirements document by document, so it also rejects a requirement whose document is missing from the list of documents.
- The list of OAuth versions in `standards/ids.lyr` is the same as in `spec/redemption.lyr`. The program that generates the table cannot import `spec/`, so the list is written in both places.
- The tables in `generated/standards/` are identical to the output of the program.

The script runs the check in stages. The `theorems` stage checks the imports of the claim files, and the `evidence` stage checks which requirements have claim files and whether the evidence type checks. The `citations` stage checks the names that design decisions and effects cite.

The script also applies each patch in `mutations/standards/` to its own copy of the files. Each patch introduces an error into the declarations, the claim files or the table. The script fails if the check does not reject the copy at the expected stage with the expected error. For the patched copies, the script runs the `evidence` stage only with `wrong-theorem.patch`, `drop-evidence.patch` and `extra-evidence.patch`.

## What the check does not confirm

A person has to review the following points:

- No requirement is missing. The check finds only a requirement that `ids.lyr` defines and no array contains.
- Each quoted text matches the original text.
- Each proposition means what the quoted text says. A proposition that says nothing about the requirement, such as `0 = 0`, also passes the type check.
- The theorems that a design decision or an effect cites support it.
- Each explanation matches the proposition and the theorems.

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

   Keep each array to 10 items or fewer. If an array would have more than 10 items, split it and add the new array to `each_requirement`. The limit on the length of an array falls as the total number of requirements grows. In a measurement with 10 items or fewer in each array, `lyr build` passed with up to 94 requirements in total. The measurement used copies of the declaration of `code_reuse_denied`, so the length and the shape of the declarations can change the limit. When a program reaches the limit, `lyr check` passes, and `lyr build` prints `Not compiled: the generator's limit on text literals was reached` and `limit steps`.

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

An effect and a design decision have no treatment and no claim file, so skip step 4. Each cites theorems with `proof "<module>" "<theorem>"`. The remaining steps are the same, with the following files and definitions:

- design decision: `decision_id` in `ids.lyr`, `all_decisions` and `decision_of` in `decisions.lyr`, and `decision_item` in `emit.lyr`
- effect: `effect_id` in `ids.lyr`, `all_effects`, `effect_title` and `consequence_of` in `effects.lyr`, and `effect_item` in `emit.lyr`

`consequence_of` needs six branches for each effect, one for each combination of the two OAuth versions and the three parties.
