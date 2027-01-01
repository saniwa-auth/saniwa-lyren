import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export const root = resolve(import.meta.dirname, "../..");

export const diagnose = (file: string) => {
  const work = mkdtempSync(join(tmpdir(), "saniwa-types-"));
  try {
    const config = join(work, "tsconfig.json");
    writeFileSync(
      config,
      JSON.stringify({
        extends: join(root, "tsconfig.json"),
        compilerOptions: { typeRoots: [join(root, "node_modules/@types")] },
        include: [],
        files: [file],
      }),
    );
    const run = spawnSync(join(root, "node_modules/.bin/tsc"), ["-p", config, "--pretty", "false"], {
      encoding: "utf8",
      timeout: 120_000,
    });
    return {
      status: run.status,
      diagnostics: [...run.stdout.matchAll(/error TS(\d+): (.*)$/gm)].map((found) => `TS${found[1]} ${found[2]}`),
    };
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
};
