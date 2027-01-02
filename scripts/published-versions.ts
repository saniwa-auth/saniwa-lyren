import type { Published } from "./release-plan.ts";

export type Get = (url: string) => Promise<Response>;

const CRATE = "https://index.crates.io/sa/ni/saniwa-oauth";
const PACKAGE = "https://registry.npmjs.org/@saniwa-auth%2foauth";

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const crateVersions = (body: string): readonly string[] =>
  body
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => {
      const entry: unknown = JSON.parse(line);
      if (!isRecord(entry) || entry["name"] !== "saniwa-oauth" || typeof entry["vers"] !== "string") {
        throw new Error(`unexpected entry from ${CRATE}`);
      }
      return entry["vers"];
    });

const packageVersions = (body: string): readonly string[] => {
  const document: unknown = JSON.parse(body);
  if (
    !isRecord(document) ||
    document["name"] !== "@saniwa-auth/oauth" ||
    !isRecord(document["versions"])
  ) {
    throw new Error(`unexpected document from ${PACKAGE}`);
  }
  return Object.keys(document["versions"]);
};

const read = async (
  get: Get,
  url: string,
  versionsIn: (body: string) => readonly string[],
): Promise<readonly string[]> => {
  const response = await get(url);
  if (response.status === 404) return [];
  if (response.status !== 200) throw new Error(`${url} answered ${response.status}`);
  const versions = versionsIn(await response.text());
  if (versions.length === 0) throw new Error(`${url} lists no version`);
  return versions;
};

export const readPublished = async (get: Get): Promise<Published> => {
  const [crate, npm] = await Promise.all([
    read(get, CRATE, crateVersions),
    read(get, PACKAGE, packageVersions),
  ]);
  return { "crates-io": crate, npm };
};
