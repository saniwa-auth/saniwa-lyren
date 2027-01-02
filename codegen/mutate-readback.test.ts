import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { mutate, parseMutation, type Mutation } from "./mutate-readback.ts";

const directory = new URL("../mutations/readback/", import.meta.url);

const readback = (first: number): string => `let env.core.proof.(refl)

let {pub} gen_initial : state :=
  (clock := 0)

let {pub} same_initial : initial = gen_initial := opaque refl

let {pub} gen_issue_at_once : grant -> outcome :=
  | x1 ->
    (elim
      (happened (code_issued x1))
      (| (b${first} : grant) -> no_event)
      x1)

let {pub} gen_issue_at : issuance -> code_state -> outcome :=
  | x1 x2 ->
    (elim
      (| (y : code_state) -> outcome)
      (happened (code_issued x1))
      (| (b${first + 1} : grant) -> no_event)
      (| (b${first + 2} : spent) -> no_event)
      x2)

let {pub} same_issue_at :
  forall (x1 : issuance) -> issue_at x1 = gen_issue_at x1 :=
  opaque | x1 -> refl
`;

const swap: Mutation = {
  kind: "replace",
  declaration: "gen_issue_at",
  from: "(happened (code_issued x1))\n      (| ({b} : grant) -> no_event)",
  to: "no_event\n      (| ({b} : grant) -> (happened (code_issued x1)))",
};

test("every mutation of the repository has a known form", () => {
  const names = readdirSync(directory);
  assert.ok(names.length > 0);
  for (const name of names) {
    assert.match(name, /^[a-z-]+\.json$/);
    parseMutation(readFileSync(new URL(name, directory), "utf8"));
  }
  assert.deepEqual(parseMutation(readFileSync(new URL("swap-branches.json", directory), "utf8")), swap);
});

test("a mutation changes only the named declaration, whatever the numbers of the bound variables", () => {
  for (const first of [7, 99, 195]) {
    const source = readback(first);
    const before = `      (happened (code_issued x1))
      (| (b${first + 1} : grant) -> no_event)
`;
    const after = `      no_event
      (| (b${first + 1} : grant) -> (happened (code_issued x1)))
`;
    assert.equal(source.split(before).length, 2);
    assert.equal(mutate(source, swap), source.replace(before, () => after));
  }
});

test("a drop removes the named declarations and nothing else", () => {
  const dropped = mutate(readback(1), { kind: "drop", declarations: ["gen_initial", "same_initial"] });
  const source = readback(1);
  const start = source.indexOf("let {pub} gen_initial");
  assert.equal(dropped, source.slice(0, start) + source.slice(source.indexOf("let {pub} gen_issue_at_once")));
  const last = mutate(source, { kind: "drop", declarations: ["same_issue_at"] });
  assert.equal(last, source.slice(0, source.indexOf("let {pub} same_issue_at")));
});

test("a declaration that is missing or found twice fails", () => {
  const source = readback(1);
  for (const mutation of [swap, { kind: "drop", declarations: ["gen_issue_at"] }] satisfies Mutation[]) {
    assert.throws(() => mutate(source.replace("gen_issue_at :", "gen_issue_as :"), mutation), /found 0 times/);
    assert.throws(() => mutate(source + source, mutation), /"gen_issue_at" is found 2 times/);
  }
});

test("an expression that is missing or found twice in the declaration fails", () => {
  const source = readback(1);
  assert.throws(() => mutate(source, { ...swap, from: "(happened (code_issued x2))" }), /found 0 times/);
  assert.throws(() => mutate(source, { ...swap, from: "-> no_event)" }), /found 2 times/);
  // Another declaration has the expression, which must not be changed instead.
  assert.throws(() => mutate(source, { ...swap, declaration: "gen_initial" }), /found 0 times/);
});

test("a name in braces stands for one variable and must be in the expression", () => {
  const source = readback(1);
  const twice = { ...swap, from: "({b} : grant) -> no_event)\n      (| ({b} : spent)", to: "x" };
  assert.throws(() => mutate(source, twice), /found 0 times/);
  assert.equal(mutate(source, { ...twice, from: twice.from.replace("({b} : spent)", "({c} : spent)") }) === source, false);
  assert.throws(() => mutate(source, { ...swap, to: "{c}" }), /"\{c\}" is not in the expression/);
});

test("a mutation that changes nothing or has another form fails", () => {
  assert.throws(() => mutate(readback(1), { ...swap, to: swap.from }), /changes nothing/);
  for (const json of ["{}", '{"kind":"drop","declarations":[]}', '{"kind":"replace","declaration":"a","from":"b"}']) {
    assert.throws(() => parseMutation(json), /unknown form/);
  }
});

test("the command changes the file, also when the repository is opened through a symbolic link", (t) => {
  const work = mkdtempSync(join(tmpdir(), "mutate-readback-"));
  t.after(() => rmSync(work, { recursive: true }));
  const linked = join(work, "repository");
  symlinkSync(fileURLToPath(new URL("..", import.meta.url)), linked);
  const file = join(work, "readback.lyr");
  for (const root of [fileURLToPath(new URL("..", import.meta.url)), linked]) {
    writeFileSync(file, readback(1));
    const mutation = join(root, "mutations/readback/swap-branches.json");
    execFileSync(process.execPath, [join(root, "codegen/mutate-readback.ts"), mutation, file]);
    assert.equal(readFileSync(file, "utf8"), mutate(readback(1), swap));
  }
});
