import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { emitBlood } from "./blood.ts";
import type { Declaration } from "./ir.ts";
import { BASE, FIELDS } from "./modules.ts";
import {
  argument,
  clocks,
  enumeration,
  identity,
  onHolder,
  record,
} from "./testdata/programs.ts";

const root = mkdtempSync(join(tmpdir(), "codegen-blood-"));
after(() => rmSync(root, { recursive: true, force: true }));

const file = (path: string): string => fileURLToPath(new URL(path, import.meta.url));

const emit = (...declarations: readonly Declaration[]): string =>
  emitBlood({ declarations, tables: [] }, "source.lyr");

const rejects = (message: RegExp, ...declarations: readonly Declaration[]): void => {
  assert.throws(() => emit(...declarations), message);
};

const update: Declaration = {
  kind: "primitive",
  name: "put",
  operation: { kind: "table_update" },
  result: null,
};

test("rejects names that become keywords", () => {
  rejects(/type "self" becomes "Self", which is reserved/, enumeration("self"));
  rejects(/type "string" becomes "String", which is reserved/, enumeration("string"));
  for (const keyword of ["match", "test", "from", "needs", "scope", "with_timeout"]) {
    rejects(
      new RegExp(`value "${keyword}" becomes "${keyword}", which is reserved`),
      enumeration("side"),
      identity(keyword, "side"),
    );
  }
  rejects(/field of "pair" "view" becomes "view"/, record("pair", "view", "other"));
  rejects(
    /parameter of "pick" with type "linear" becomes "linear"/,
    enumeration("linear"),
    identity("pick", "linear"),
  );
});

test("rejects names that the prelude or the language already uses", () => {
  rejects(/type "option" becomes "Option", which is reserved/, enumeration("option"));
  rejects(/type "map" becomes "Map", which is reserved/, enumeration("map"));
  rejects(/variant of "kind" "result" becomes "Result"/, enumeration("kind", "result"));
  rejects(/value "dbg" becomes "dbg"/, enumeration("side"), identity("dbg", "side"));
});

test("rejects names that collide after conversion", () => {
  rejects(
    /types "client_match" and "client__match" both become "ClientMatch"/,
    enumeration("client_match"),
    enumeration("client__match"),
  );
  rejects(
    /variant of "side"s "a_b" and "a__b" both become "AB"/,
    enumeration("side", "a_b", "a__b"),
  );
  rejects(
    /parameter of "pick" with types "a" and "a1" both become "a1"/,
    enumeration("a"),
    enumeration("a1"),
    identity("pick", "a", "a", "a1"),
  );
  rejects(/types "key" and "Key" both become "Key"/, enumeration("key"), update);
  assert.throws(
    () =>
      emitBlood(
        {
          declarations: [...clocks.declarations, onHolder("next_time", argument(0))],
          tables: [],
        },
        "source.lyr",
      ),
    /values "next_time" and "next_time" both become "next_time"/,
  );
});

test("marks the functions that add to a time directly or through a call", () => {
  const output = emitBlood(clocks, "source.lyr");
  for (const name of ["tick", "relay", "twice"]) {
    assert.ok(
      output.includes(`\npub fn ${name}(holder: Holder) -> Holder fails { TimeOverflow } {\n`),
      name,
    );
  }
  assert.ok(output.includes("\npub fn kept(holder: Holder) -> Holder {\n"));
  assert.ok(output.includes("at: next_time(holder.at)?"));
  assert.ok(output.includes("\n    tick(holder)?\n"));
  assert.ok(output.includes("\n    tick(relay(holder)?)?\n"));
});

test("writes a match without an arm that takes any value", () => {
  const output = emit(enumeration("side"), identity("pick", "side", "side"));
  assert.ok(output.includes("match side2 {\n        .SideValue => side1,\n    }\n"), output);
  assert.equal(output.includes("_ =>"), false);
});

test("omits the helpers that nothing uses", () => {
  const output = emit(enumeration("side"), identity("pick", "side"));
  assert.doesNotMatch(output, /Map|Time|EmptyIdentifier|next_time/);
});

test("generates the committed Blood from the exchange export", () => {
  copyFileSync(file("testdata/exchange.exp"), join(root, `${FIELDS}.exp`));
  copyFileSync(file("testdata/standard.exp"), join(root, `${BASE}.exp`));
  const result = spawnSync(
    process.execPath,
    [file("main.ts"), "blood", file("../spec"), root],
    { encoding: "utf8" },
  );
  assert.equal(result.status, 0, result.stderr);
  const committed = readFileSync(file("../generated/blood/exchange.blood"), "utf8");
  assert.equal(result.stdout, committed);
  assert.equal(committed.includes("_ =>"), false);
});
