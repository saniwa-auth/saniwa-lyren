import assert from "node:assert/strict";
import { test } from "node:test";
import { splitBloodFiles } from "./blood-files.ts";

const HEADER = "namespace observer";

const whole = (blocks: readonly string[]): string => `${[HEADER, ...blocks].join("\n\n")}\n`;

const bytes = (text: string): number => Buffer.byteLength(text);

const joined = (files: readonly { readonly text: string }[]): string =>
  `${HEADER}${files.map(({ text }) => text.slice(HEADER.length, -1)).join("")}\n`;

const block = (number: number): string => `fn f_${number}() {\n${"x".repeat(number % 7)}\n}`;

test("every file is within the limit and the files keep the blocks in order", () => {
  const blocks = Array.from({ length: 100 }, (_, number) => block(number));
  const files = splitBloodFiles(HEADER, blocks, 200);
  assert.ok(files.length > 2);
  assert.deepEqual(
    files.map(({ name }) => name),
    ["main.blood", ...files.slice(1).map((_, index) => `part_${index + 2}.blood`)],
  );
  for (const { text } of files) {
    assert.ok(text.startsWith(`${HEADER}\n\n`));
    assert.ok(bytes(text) <= 200);
  }
  assert.equal(joined(files), whole(blocks));
});

test("blocks that make a file of exactly the limit stay in one file", () => {
  const blocks = [block(1), block(2)];
  const files = splitBloodFiles(HEADER, blocks, bytes(whole(blocks)));
  assert.deepEqual(files, [{ name: "main.blood", text: whole(blocks) }]);
});

test("blocks that are one byte over the limit are split", () => {
  const blocks = [block(1), block(2)];
  const files = splitBloodFiles(HEADER, blocks, bytes(whole(blocks)) - 1);
  assert.deepEqual(files, [
    { name: "main.blood", text: whole([block(1)]) },
    { name: "part_2.blood", text: whole([block(2)]) },
  ]);
});

test("a block that does not fit in a file is rejected", () => {
  const large = block(6);
  const limit = bytes(whole([large])) - 1;
  assert.throws(() => splitBloodFiles(HEADER, [large], limit), /does not fit/);
  assert.throws(() => splitBloodFiles(HEADER, [block(0), large], limit), /does not fit/);
});

test("no blocks give one file with only the header", () => {
  assert.deepEqual(splitBloodFiles(HEADER, [], 100), [{ name: "main.blood", text: `${HEADER}\n` }]);
});

test("the limit counts bytes, not characters", () => {
  const blocks = ["// ああああ", "// いいいい"];
  const limit = bytes(whole(blocks)) - 1;
  assert.ok(whole(blocks).length < limit);
  const files = splitBloodFiles(HEADER, blocks, limit);
  assert.equal(files.length, 2);
  assert.ok(files.every(({ text }) => bytes(text) <= limit));
  assert.equal(joined(files), whole(blocks));
});
