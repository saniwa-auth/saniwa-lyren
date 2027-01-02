// Records a run of the conformance suite in workerd, or with `check` compares the record with today's sources.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { unstable_readConfig } from "wrangler";

import {
  CompatibilityDate,
  CompatibilityFlag,
  Digest,
  PluginName,
  RuntimeName,
  StorageKind,
  WorkerdVersion,
} from "../../plugins/typescript/contract/brand.ts";
import type { Report } from "../../plugins/typescript/contract/conformance.ts";
import { VerificationRecord } from "../../plugins/typescript/contract/record.ts";
import { Configuration, InScope } from "../../plugins/typescript/contract/scope.ts";

const demo = fileURLToPath(new URL("..", import.meta.url));
const repository = resolve(demo, "..");
const script = fileURLToPath(import.meta.url);
const entry = join(demo, "verification/worker.ts");
const verificationConfig = join(demo, "verification/wrangler.jsonc");
const productionConfig = join(demo, "worker/wrangler.jsonc");
const lockfile = join(demo, "pnpm-lock.yaml");
const recordFile = join(demo, "worker/generated/code-storage.verification.json");

const labelOf = (file: string): string => relative(repository, file).split(sep).join("/");

const staticImport = /^(?:import|export)\b[^'"`;=()]*?\bfrom\s*["']([^"']+)["']|^import\s*["']([^"']+)["']/;

// Every import of the sources is a static one that starts a line. Anything else stops the verification.
const importsOf = (file: string): readonly string[] => {
  const source = readFileSync(file, "utf8");
  if (/\bimport\s*\(|\brequire\s*\(/.test(source)) throw new Error(`${labelOf(file)} has an import that cannot be followed`);
  return [...source.matchAll(/^[ \t]*(?=(?:import\b|export\s+(?:type\s+)?[{*]))/gm)].map((start) => {
    const found = staticImport.exec(source.slice(start.index + start[0].length));
    const specifier = found?.[1] ?? found?.[2];
    if (specifier !== undefined) return specifier;
    // A list of exports without a source imports nothing.
    if (/^export\s+(?:type\s+)?\{[^}]*\}\s*;/.test(source.slice(start.index + start[0].length))) return "";
    throw new Error(`${labelOf(file)} has an import that cannot be followed`);
  });
};

const inputs = (): readonly string[] => {
  const found = new Set<string>();
  const follow = (file: string): void => {
    if (found.has(file)) return;
    if (!existsSync(file)) throw new Error(`${labelOf(file)} is imported and does not exist`);
    found.add(file);
    if (!file.endsWith(".ts")) return;
    for (const specifier of importsOf(file)) {
      if (specifier.startsWith("./") || specifier.startsWith("../")) follow(resolve(dirname(file), specifier));
      else if (specifier.startsWith("/") || specifier.startsWith("file:")) {
        throw new Error(`${labelOf(file)} has an import that cannot be followed`);
      }
    }
  };
  follow(entry);
  for (const file of [verificationConfig, lockfile, script]) found.add(file);
  return [...found].sort((one, other) => (labelOf(one) < labelOf(other) ? -1 : 1));
};

const digestOfInputs = (): Digest => {
  const hash = createHash("sha256");
  for (const file of inputs()) {
    const label = labelOf(file);
    const content = readFileSync(file);
    hash.update(`${Buffer.byteLength(label)}:${label}${content.length}:`);
    hash.update(content);
  }
  return Digest.of(`sha256:${hash.digest("hex")}`);
};

const installedWorkerd = (): WorkerdVersion => {
  // wrangler runs the workerd that it depends on itself.
  const ofWrangler = createRequire(createRequire(join(demo, "package.json")).resolve("wrangler/package.json"));
  const version = WorkerdVersion.parse(ofWrangler("workerd/package.json").version);
  if (version === undefined) throw new Error("the version of workerd cannot be read");
  return version;
};

const observe = (): Configuration => {
  const production = unstable_readConfig({ config: productionConfig });
  const verification = unstable_readConfig({ config: verificationConfig });
  const settings = (config: typeof production): string =>
    JSON.stringify([config.compatibility_date, [...config.compatibility_flags].sort()]);
  if (settings(production) !== settings(verification)) {
    throw new Error(
      `the compatibility settings differ: ${settings(production)} in worker/wrangler.jsonc and ${settings(verification)} in verification/wrangler.jsonc`,
    );
  }
  const date = CompatibilityDate.parse(production.compatibility_date);
  if (date === undefined) throw new Error("worker/wrangler.jsonc has no compatibility date");
  // The class of the binding PROVIDER is the one that stores the codes.
  const provider = production.durable_objects.bindings.find((binding) => binding.name === "PROVIDER")?.class_name;
  const sqlite =
    provider !== undefined && production.migrations.some((step) => step.new_sqlite_classes?.includes(provider));
  return {
    runtime: RuntimeName.of("workerd"),
    workerdVersion: installedWorkerd(),
    compatibilityDate: date,
    compatibilityFlags: production.compatibility_flags.map((flag) => CompatibilityFlag.of(flag)),
    storage: StorageKind.of(sqlite ? "durable_object_sqlite" : "durable_object_key_value"),
  };
};

const scopeOfToday = (): InScope => {
  const established = InScope.establish(observe());
  if (established.kind === "err") {
    const { kind, observed } = established.error;
    throw new Error(`the configuration is not supported: ${kind} is ${JSON.stringify(observed)}`);
  }
  return established.value;
};

type Answer = Readonly<{ plugin: unknown; report: Report }>;

const runInWorkerd = async (): Promise<Answer> => {
  const port = Number(process.env["VERIFY_PORT"] ?? 18937);
  const origin = `http://127.0.0.1:${port}`;
  const state = mkdtempSync(join(tmpdir(), "idp-verify-"));
  const server = spawn(
    join(demo, "node_modules/.bin/wrangler"),
    [
      "dev",
      "--local",
      "--config",
      verificationConfig,
      "--ip",
      "127.0.0.1",
      "--port",
      String(port),
      "--inspector-port",
      String(port + 1),
      "--persist-to",
      state,
    ],
    {
      cwd: demo,
      detached: true,
      env: { ...process.env, WRANGLER_SEND_METRICS: "false", CLOUDFLARE_CF_FETCH_ENABLED: "false" },
    },
  );
  let output = "";
  let running = true;
  server.stdout.on("data", (chunk) => (output += chunk));
  server.stderr.on("data", (chunk) => (output += chunk));
  server.on("error", (error) => (output += error.message));
  const closed = new Promise<void>((done) =>
    server.once("close", () => {
      running = false;
      done();
    }),
  );
  // The group holds workerd too, which can outlive wrangler.
  const signal = (name: NodeJS.Signals): void => {
    if (server.pid === undefined) return;
    try {
      process.kill(-server.pid, name);
    } catch {
      // No process of the group is left.
    }
  };
  const remove = (): void => rmSync(state, { recursive: true, force: true });
  const interrupted = (): void => {
    signal("SIGKILL");
    remove();
    process.exit(1);
  };
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"] as const;
  for (const name of signals) process.once(name, interrupted);
  try {
    for (let attempt = 0; !output.includes(`Ready on ${origin}`); attempt += 1) {
      if (!running || attempt > 300) throw new Error(`wrangler dev did not start\n${output}`);
      await sleep(100);
    }
    const response = await fetch(origin, { signal: AbortSignal.timeout(240_000) });
    if (!response.ok) throw new Error(`the verification Worker answered ${response.status}\n${output}`);
    return (await response.json()) as Answer;
  } finally {
    signal("SIGTERM");
    const killed = setTimeout(() => signal("SIGKILL"), 5_000);
    await closed;
    clearTimeout(killed);
    signal("SIGKILL");
    for (const name of signals) process.off(name, interrupted);
    remove();
  }
};

const verify = async (): Promise<void> => {
  rmSync(recordFile, { force: true });
  const digest = digestOfInputs();
  const inScope = scopeOfToday();
  const started = performance.now();
  const answer = await runInWorkerd();
  for (const item of answer.report.items) {
    console.log(`${item.name}: ${item.violated} violations and ${item.unsettled} unsettled in ${item.runs} runs`);
    for (const violation of item.violations) console.log(`  ${violation}`);
  }
  console.log(`workerd ran the conformance suite in ${((performance.now() - started) / 1000).toFixed(1)} seconds`);
  if (digestOfInputs() !== digest) throw new Error("the sources changed while they were verified");
  const plugin = PluginName.parse(answer.plugin);
  if (plugin === undefined) throw new Error("the verification Worker named no plugin");
  const record = VerificationRecord.compose(inScope, plugin, digest, answer.report);
  if (record.kind === "err") throw new Error(`no record: ${JSON.stringify(record.error)}`);
  mkdirSync(dirname(recordFile), { recursive: true });
  writeFileSync(`${recordFile}.tmp`, `${JSON.stringify(record.value, null, 2)}\n`);
  renameSync(`${recordFile}.tmp`, recordFile);
  console.log(`verified: ${labelOf(recordFile)}`);
};

const stored = (): unknown => {
  if (!existsSync(recordFile)) throw new Error("there is no verification record; run pnpm verify:plugin");
  try {
    return JSON.parse(readFileSync(recordFile, "utf8"));
  } catch {
    throw new Error("the verification record cannot be read; run pnpm verify:plugin");
  }
};

const check = (): void => {
  const record = VerificationRecord.parse(stored());
  if (record.kind === "err") throw new Error("the verification record cannot be read; run pnpm verify:plugin");
  const outside = Configuration.difference(InScope.configuration(scopeOfToday()), record.value.scope);
  if (outside !== undefined) {
    throw new Error(`the record is of another ${outside.kind} than today's; run pnpm verify:plugin`);
  }
  if (record.value.digest !== digestOfInputs()) {
    throw new Error("the verification record is stale: the sources changed; run pnpm verify:plugin");
  }
  console.log("the verification record matches the sources and the configuration");
};

const modes: Readonly<Record<string, () => void | Promise<void>>> = {
  verify,
  check,
  inputs: () => {
    for (const file of inputs()) console.log(labelOf(file));
  },
};

try {
  const mode = modes[process.argv[2] ?? "verify"];
  if (mode === undefined) throw new Error("usage: node scripts/verify-plugin.ts [check|inputs]");
  await mode();
} catch (error) {
  console.error(`FAIL: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
