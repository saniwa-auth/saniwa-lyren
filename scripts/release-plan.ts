export type Version = readonly [major: bigint, minor: bigint, patch: bigint];

export type Registry = "crates-io" | "npm";

export type Published = Readonly<Record<Registry, readonly string[]>>;

export type Action = "publish" | "skip";

export type Plan =
  | { readonly kind: "release"; readonly actions: Readonly<Record<Registry, Action>> }
  | { readonly kind: "refused"; readonly reason: string };

const RELEASE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

const parse = (text: string): Version | undefined => {
  const [, major, minor, patch] = RELEASE.exec(text) ?? [];
  if (major === undefined || minor === undefined || patch === undefined) return undefined;
  return [BigInt(major), BigInt(minor), BigInt(patch)];
};

const compare = (left: Version, right: Version): number => {
  for (const at of [0, 1, 2] as const) {
    if (left[at] !== right[at]) return left[at] < right[at] ? -1 : 1;
  }
  return 0;
};

/** Ignores versions such as the placeholder 0.0.0-stage that npm adds for a staged package. */
export const latest = (versions: readonly string[]): string | undefined =>
  versions
    .flatMap((text) => {
      const version = parse(text);
      return version === undefined ? [] : [{ text, version }];
    })
    .sort((left, right) => compare(left.version, right.version))
    .at(-1)?.text;

export const planRelease = (candidate: string, published: Published): Plan => {
  const version = parse(candidate);
  if (version === undefined) {
    return { kind: "refused", reason: `${candidate} is not a release version` };
  }
  const order = (registry: Registry): number => {
    const newest = parse(latest(published[registry]) ?? "");
    return newest === undefined ? 1 : compare(version, newest);
  };
  const orders = { "crates-io": order("crates-io"), npm: order("npm") };
  for (const registry of ["crates-io", "npm"] as const) {
    if (orders[registry] < 0) {
      const newest = latest(published[registry]);
      return {
        kind: "refused",
        reason: `${candidate} is lower than ${newest}, the latest version on ${registry}`,
      };
    }
  }
  if (orders["crates-io"] === 0 && orders.npm === 0) {
    return { kind: "refused", reason: `both registries already have ${candidate}` };
  }
  const action = (registry: Registry): Action => (orders[registry] === 0 ? "skip" : "publish");
  return { kind: "release", actions: { "crates-io": action("crates-io"), npm: action("npm") } };
};
