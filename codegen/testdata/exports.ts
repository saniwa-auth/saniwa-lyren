import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export const redemption = readFileSync(new URL("redemption.exp", import.meta.url), "utf8");

export const replaceLine = (source: string, line: number, from: string, to: string): string => {
  const lines = source.split("\n");
  assert.equal(lines[line - 1], from);
  lines[line - 1] = to;
  return lines.join("\n");
};

export const exportText = (declarations: number, nodes: readonly string[]): string =>
  ["lyren export 1", ...nodes, `end ${nodes.length} ${declarations}`, ""].join("\n");

const sideNodes = [
  "lconst 0",
  "univ 1",
  "sum 0 2 side",
  "ctor 3 3 left",
  "ctor 3 3 right",
  "sumgroup 1 3 2 4 5",
];

export const constructorWithArgument = exportText(3, [
  ...sideNodes,
  "lconst 0",
  "univ 7",
  "sum 0 8 wrapped",
  "key 0",
  "pi 10 3 9",
  "ctor 9 11 wrap",
  "sumgroup 1 9 1 12",
  "key 0",
  "pi 14 9 3",
  "key 2",
  "lam 16 9 4",
  "def 15 17 unwrap",
]);

export const computedMatch = exportText(3, [
  ...sideNodes,
  "key 0",
  "pi 7 3 3",
  "key 0",
  "var 9",
  "key 2",
  "lam 11 3 3",
  "elim_sum 10 1 3 12 2 5 4",
  "lam 9 3 13",
  "def 8 14 flip",
  "key 0",
  "pi 16 3 3",
  "key 0",
  "var 18",
  "elim_sum 19 1 3 12 2 5 4",
  "elim_sum 20 1 3 12 2 5 4",
  "lam 18 3 21",
  "def 17 22 twice",
]);
