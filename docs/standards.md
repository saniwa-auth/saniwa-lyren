# Standards

English | [日本語](ja/standards.md)

This document explains what `standards/` declares, what its check confirms and how to add a requirement.

`standards/` declares in Lyren how this repository treats the requirements of the standards. A program generates a conformance table from these declarations. The table is available in [English](../generated/standards/conformance.md) and in [Japanese](../generated/standards/conformance.ja.md).

So far, `standards/` declares requirements of RFC 6749 and RFC 7636 on the issuance and exchange of authorization codes. It also declares a few requirements of the OAuth 2.1 draft. These are not all the requirements of the standards in scope. The rules in `spec/` remain authoritative, and `standards/` does not change them.

## Declarations

The files in `standards/` have the following roles:

- `ids.lyr`: the identifiers of documents, requirements, design decisions, effects, OAuth versions and parties. The code calls a party `stance`
- `types.lyr`: the types of the declarations
- `documents.lyr`, `requirements.lyr`, `decisions.lyr` and `effects.lyr`: the declarations that the following sections describe
- `words.lyr` and `render.lyr`: the wording and the structure of the table
- `emit.lyr`: the lists of citations and identifiers that the check reads
- `main.lyr`: the program that prints the table and these lists

### Documents

A document is a standard or a draft that requirements quote. `standards/documents.lyr` records the following items for each document:

- label
- title
- version
- maturity: published or Internet-Draft
- URL

The declared documents are RFC 6749, RFC 7636 and the OAuth 2.1 draft.

### Requirements and treatments

A requirement is one statement quoted from a document. `standards/requirements.lyr` records the following items for each requirement:

- the document and the section
- the strength: `must`, `must_not`, `should`, `should_not`, `may` or `unstated`
  - Declare REQUIRED as `must`, RECOMMENDED as `should` and OPTIONAL as `may`.
  - Declare `unstated` if the quoted sentence has no requirement word of RFC 2119, such as MUST. Definitions of error codes are an example.
  - If one sentence has more than one requirement word, declare the strength of the word that applies to the requirement that you declare. If you declare the sentence as one requirement, declare the strength of the strongest word.
- the original text
- the OAuth versions: `both_versions`, `only_2_0` or `only_2_1`
  - Declare `only_2_0` if a requirement of an RFC conflicts with the OAuth 2.1 draft. Describe how the draft treats the point in the explanation of the treatment. For example, `challenge_method_defaults_to_plain` is `only_2_0` because the draft prohibits `plain`.
  - Declare `both_versions` if the wording differs from the draft but the requirement does not conflict with the draft.

The same file gives each requirement one treatment. There are five treatments:

- `met`: the cited theorems show the requirement. The table shows "met"
- `partly`: the cited theorems show only a part of the requirement. The declaration also explains what remains. The table shows "partly met"
- `host_duty`: the host is responsible for the requirement. The declaration explains what the host must do. The table shows "host duty"
- `unaddressed`: the project does not address the requirement. The declaration gives the reason. The table shows "not addressed"
- `not_applicable`: the requirement does not apply to this project. The declaration gives the reason. The table shows "not applicable"

`met` and `partly` cite at least one theorem. No requirement is declared as `met` yet.

### Design decisions

A design decision is a judgment of this project, such as an interpretation of a standard. `standards/decisions.lyr` records the following items for each decision:

- title
- reason
- related requirements
- cited theorems

A design decision may cite no theorem. The table then states that the model does not prove it.

### Effects of choices

An effect explains what a choice means for each party. For each effect, `standards/effects.lyr` records one explanation for each of the following parties, separately for OAuth 2.0 and OAuth 2.1:

- the user: `user`
- the legitimate client: `legitimate_client`
- a third party: `third_party`

Each explanation names the theorems that it cites, or an empty list. The only declared effect is the omission of `redirect_uri` in the token request.

## What the check confirms

`scripts/check-standards.sh` confirms the following:

- Every requirement has a treatment, and every effect has an explanation for each OAuth version and party. The Lyren type checker rejects a missing branch.
- Every cited name exists in the cited module in `proofs/`.
- The lists contain every identifier in `standards/ids.lyr` exactly once. This applies to documents, requirements, design decisions, effects, OAuth versions and parties. The check counts requirements document by document, so it also rejects a requirement whose document is missing from the list of documents.
- The list of OAuth versions in `standards/ids.lyr` is the same as in `spec/redemption.lyr`. The program that generates the table cannot import `spec/`, so the list is written in both places.
- The tables in `generated/standards/` are identical to the output of the program.

The script also applies each patch in `mutations/standards/` to its own copy of the files. Each patch introduces an error into the declarations or the table. The script fails if the check does not reject the copy with the expected error.

## What the check does not confirm

A person has to review the following points:

- No requirement is missing. The check finds only a requirement that `ids.lyr` defines and a list omits.
- Each quoted text matches the original text.
- The cited theorems really satisfy the requirement.
- Each explanation matches the cited theorems.

## Adding a requirement

Run the commands from the repository root. Install Lyren first as shown in [Check the proofs](../README.md#check-the-proofs).

1. In `standards/ids.lyr`, add an identifier to `requirement_id`.
2. In `standards/requirements.lyr`, import the identifier in `let env.ids.(...)`, add it to the list for its document and add a branch to `requirement_of`. Add to `let env.types.(...)` each constructor that the file does not import yet, such as `met`.

   `all_requirements` concatenates six lists, which are divided by document and section: `rfc6749_sections_2_and_3`, `rfc6749_section_4`, `rfc6749_sections_5_and_10`, `rfc7636_sections_4_1_to_4_4`, `rfc7636_sections_4_5_and_4_6` and `oauth21_requirements`. For RFC 6749 and RFC 7636, choose the list that matches the section. Keep each list to 12 items or fewer, because the Lyren build fails with `limit depth` if a list has 13 items. If a list would have more than 12 items, split it and concatenate the new lists in `all_requirements`.

3. Compare the section, the strength and the text with the original document at the URL in `standards/documents.lyr`. The check does not compare them. If the document is not declared yet, also add it to `document_id` in `ids.lyr`. Then add it to `all_documents`, `document_number` and `document_of` in `documents.lyr`. In `emit.lyr`, import the identifier in `let env.ids.(...)` and add it to `document_item`. Also create a list for the document in `requirements.lyr` and concatenate it in `all_requirements`.

   Quote the text as follows:

   - Quote the whole sentence, including the conditions under which it applies.
     - Exception: if one sentence states several requirements and you declare them as separate requirements, you may quote for each requirement only the part that applies to it.
   - For an item of a bulleted list, quote the introductory sentence followed by the item. An example is "The authorization server MUST: verify that the authorization code is valid".
   - Replace each line break and each run of consecutive spaces with one space.

4. Read the statements of the theorems in `proofs/` and choose a treatment. Do not judge from the name of a theorem. If the theorems show only a part of the requirement, choose `partly`. Add a branch to `treatment_of` in `requirements.lyr`, with each explanation in English and Japanese. You can cite only names in `proofs/`.
5. In `standards/render.lyr`, import the identifier in `let env.ids.(...)` and add a branch to `requirement_name`.
6. Regenerate the English and Japanese tables. Write each output to a temporary file and then move the file to its destination. A direct redirection to the destination would empty the file before the program runs, so a failed run would leave an empty file.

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

7. Confirm that every patch in `mutations/standards/` still applies. Some patches change the lines that you edited. For example, `drop-requirement.patch` and `repeat-requirement.patch` change the list in `oauth21_requirements`. Recreate each patch that the following command reports:

   ```sh
   for patch in mutations/standards/*.patch; do
     git apply --check "$patch" || echo "recreate: $patch"
   done
   ```

8. Run the check. The last line of a successful run is `OK`.

   On Linux x86_64:

   ```sh
   PATH="$HOME/lyren/lyren-linux-x86_64:$PATH" sh scripts/check-standards.sh
   ```

   On macOS with Docker:

   ```sh
   LYREN_DIST="$HOME/lyren/lyren-linux-x86_64" sh toolchain/docker.sh sh scripts/check-standards.sh
   ```

### Adding an effect or a design decision

An effect and a design decision have no treatment. The remaining steps are the same, with the following files and definitions:

- design decision: `decision_id` in `ids.lyr`, `all_decisions` and `decision_of` in `decisions.lyr`, and `decision_item` in `emit.lyr`
- effect: `effect_id` in `ids.lyr`, `all_effects`, `effect_title` and `consequence_of` in `effects.lyr`, and `effect_item` in `emit.lyr`

`consequence_of` needs six branches for each effect, one for each combination of the two OAuth versions and the three parties.
