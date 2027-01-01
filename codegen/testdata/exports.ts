import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (name: string): string => readFileSync(new URL(name, import.meta.url), "utf8");

export const redemption = read("redemption.exp");

export const mixed = read("mixed.exp");

export const replaceLine = (source: string, line: number, from: string, to: string): string => {
  const lines = source.split("\n");
  assert.equal(lines[line - 1], from);
  lines[line - 1] = to;
  return lines.join("\n");
};

export const exportText = (declarations: number, nodes: readonly string[]): string =>
  ["lyren export 1", ...nodes, `end ${nodes.length} ${declarations}`, ""].join("\n");

export const sideNodes: readonly string[] = [
  "lconst 0",
  "univ 1",
  "sum 0 2 side",
  "ctor 3 3 left",
  "ctor 3 3 right",
  "sumgroup 1 3 2 4 5",
];

export const exchange = read("exchange.exp");

export const standard = read("standard.exp");
