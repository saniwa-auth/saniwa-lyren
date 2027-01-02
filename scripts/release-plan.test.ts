import assert from "node:assert/strict";
import { test } from "node:test";
import { readPublished } from "./published-versions.ts";
import { latest, planRelease, type Action } from "./release-plan.ts";

const release = (crates: Action, npm: Action) => ({
  kind: "release",
  actions: { "crates-io": crates, npm },
});

const plan = (version: string, crates: readonly string[], npm: readonly string[]) =>
  planRelease(version, { "crates-io": crates, npm });

const refused = (actual: ReturnType<typeof plan>, reason: RegExp) => {
  assert.equal(actual.kind, "refused");
  if (actual.kind === "refused") assert.match(actual.reason, reason);
};

test("the first release goes to both registries", () => {
  assert.deepEqual(plan("0.1.0", [], []), release("publish", "publish"));
  assert.deepEqual(plan("0.1.0", [], ["0.0.0-stage"]), release("publish", "publish"));
});

test("a higher version goes to both registries", () => {
  assert.deepEqual(plan("0.10.0", ["0.9.0", "0.2.0"], ["0.9.0"]), release("publish", "publish"));
  assert.deepEqual(plan("1.0.0", ["0.9.9"], ["0.9.9"]), release("publish", "publish"));
});

test("a retry skips the registry that has the version", () => {
  assert.deepEqual(plan("0.2.0", ["0.1.0", "0.2.0"], ["0.1.0"]), release("skip", "publish"));
  assert.deepEqual(plan("0.2.0", ["0.1.0"], ["0.1.0", "0.2.0"]), release("publish", "skip"));
  assert.deepEqual(plan("0.1.0", ["0.1.0"], []), release("skip", "publish"));
});

test("a version below the latest of either registry is refused", () => {
  refused(plan("0.1.1", ["0.1.0", "0.2.0"], ["0.1.0"]), /lower than 0\.2\.0.*crates-io/);
  refused(plan("0.1.1", ["0.1.0"], ["0.2.0", "0.1.0"]), /lower than 0\.2\.0.*npm/);
  refused(plan("0.1.0", ["0.1.0"], ["0.1.0", "0.2.0"]), /lower than 0\.2\.0.*npm/);
  refused(plan("0.9.0", ["0.10.0"], []), /lower than 0\.10\.0/);
});

test("a version that both registries have is refused", () => {
  refused(plan("0.1.0", ["0.1.0"], ["0.1.0"]), /already have/);
});

test("a version that is not a release is refused", () => {
  for (const version of ["", "v0.1.0", "0.1", "0.1.0-rc.1", "0.01.0"]) {
    refused(plan(version, [], []), /not a release version/);
  }
});

test("the latest version is the highest one", () => {
  assert.equal(latest(["0.9.0", "0.10.0", "0.2.0", "1.0.0-rc.1"]), "0.10.0");
  assert.equal(latest([]), undefined);
});

const answering = (crates: Response | Error, npm: Response | Error) => (url: string) => {
  const answer = new URL(url).hostname === "index.crates.io" ? crates : npm;
  return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
};
const missing = () => new Response("", { status: 404 });

test("the published versions include yanked ones", async () => {
  const crates = ["0.1.0", "0.2.0"]
    .map((vers) => `${JSON.stringify({ name: "saniwa-oauth", vers, yanked: true })}\n`)
    .join("");
  const npm = JSON.stringify({ name: "@saniwa-auth/oauth", versions: { "0.1.0": {} } });
  assert.deepEqual(await readPublished(answering(new Response(crates), new Response(npm))), {
    "crates-io": ["0.1.0", "0.2.0"],
    npm: ["0.1.0"],
  });
});

test("only the answer 404 means that a registry has no version", async () => {
  assert.deepEqual(await readPublished(answering(missing(), missing())), {
    "crates-io": [],
    npm: [],
  });
  for (const bad of [
    () => new Response("", { status: 503 }),
    () => new Response("", { status: 403 }),
    () => new Response(""),
    () => new Response("<html>"),
    () => new Response("{}"),
    () => new Error("no connection"),
  ]) {
    await assert.rejects(readPublished(answering(bad(), missing())));
    await assert.rejects(readPublished(answering(missing(), bad())));
  }
});
