import { readPublished } from "./published-versions.ts";
import { latest, planRelease } from "./release-plan.ts";

const USAGE = "usage: node scripts/check-published.ts latest | plan VERSION";

const fail = (reason: string): never => {
  console.error(`FAIL: ${reason}`);
  process.exit(1);
};

const [command, version, ...rest] = process.argv.slice(2);
const valid = command === "latest" ? version === undefined : command === "plan" && version;
if (!valid || rest.length > 0) fail(USAGE);

const published = await readPublished((url) =>
  fetch(url, { signal: AbortSignal.timeout(30_000) }),
).catch((error: unknown) => fail(`cannot read the published versions: ${String(error)}`));

if (version === undefined) {
  console.log(`crates-io=${latest(published["crates-io"]) ?? "none"}`);
  console.log(`npm=${latest(published.npm) ?? "none"}`);
} else {
  const plan = planRelease(version, published);
  if (plan.kind === "refused") fail(plan.reason);
  else {
    console.log(`crates-io=${plan.actions["crates-io"]}`);
    console.log(`npm=${plan.actions.npm}`);
  }
}
