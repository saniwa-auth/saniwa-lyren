import {
  CompatibilityDate,
  CompatibilityFlag,
  Fields,
  RuntimeName,
  StorageKind,
  WorkerdVersion,
} from "./brand.ts";
import { err, ok, type Result } from "./result.ts";

export type Configuration = Readonly<{
  runtime: RuntimeName;
  workerdVersion: WorkerdVersion;
  compatibilityDate: CompatibilityDate;
  compatibilityFlags: readonly CompatibilityFlag[];
  storage: StorageKind;
}>;

export const SUPPORTED: Configuration = {
  runtime: RuntimeName.of("workerd"),
  workerdVersion: WorkerdVersion.of("1.20261217.1"),
  compatibilityDate: CompatibilityDate.of("2026-12-01"),
  compatibilityFlags: [CompatibilityFlag.of("nodejs_compat")],
  storage: StorageKind.of("durable_object_sqlite"),
};

export type OutOfScope =
  | Readonly<{ kind: "runtime"; observed: RuntimeName }>
  | Readonly<{ kind: "workerd_version"; observed: WorkerdVersion }>
  | Readonly<{ kind: "compatibility_date"; observed: CompatibilityDate }>
  | Readonly<{ kind: "compatibility_flags"; observed: readonly CompatibilityFlag[] }>
  | Readonly<{ kind: "storage"; observed: StorageKind }>;

export const OutOfScope = {
  runtime: (observed: RuntimeName): OutOfScope => ({ kind: "runtime", observed }),
  workerdVersion: (observed: WorkerdVersion): OutOfScope => ({ kind: "workerd_version", observed }),
  compatibilityDate: (observed: CompatibilityDate): OutOfScope => ({ kind: "compatibility_date", observed }),
  compatibilityFlags: (observed: readonly CompatibilityFlag[]): OutOfScope => ({
    kind: "compatibility_flags",
    observed,
  }),
  storage: (observed: StorageKind): OutOfScope => ({ kind: "storage", observed }),
} as const;

const sameFlags = (one: readonly CompatibilityFlag[], other: readonly CompatibilityFlag[]) =>
  one.length === other.length && one.every((flag) => other.includes(flag));

const difference = (observed: Configuration, expected: Configuration): OutOfScope | undefined => {
  if (observed.runtime !== expected.runtime) return OutOfScope.runtime(observed.runtime);
  if (observed.workerdVersion !== expected.workerdVersion) return OutOfScope.workerdVersion(observed.workerdVersion);
  if (observed.compatibilityDate !== expected.compatibilityDate) {
    return OutOfScope.compatibilityDate(observed.compatibilityDate);
  }
  if (!sameFlags(observed.compatibilityFlags, expected.compatibilityFlags)) {
    return OutOfScope.compatibilityFlags(observed.compatibilityFlags);
  }
  if (observed.storage !== expected.storage) return OutOfScope.storage(observed.storage);
  return undefined;
};

export const Configuration = {
  difference,

  parse: (value: unknown): Configuration | undefined => {
    const fields = Fields.of(value);
    if (fields === undefined || !Array.isArray(fields["compatibilityFlags"])) return undefined;
    const runtime = RuntimeName.parse(fields["runtime"]);
    const workerdVersion = WorkerdVersion.parse(fields["workerdVersion"]);
    const compatibilityDate = CompatibilityDate.parse(fields["compatibilityDate"]);
    const storage = StorageKind.parse(fields["storage"]);
    const flags = fields["compatibilityFlags"].map((flag: unknown) => CompatibilityFlag.parse(flag));
    const compatibilityFlags = flags.filter((flag) => flag !== undefined);
    if (runtime === undefined || workerdVersion === undefined || compatibilityDate === undefined) return undefined;
    if (storage === undefined || compatibilityFlags.length !== flags.length) return undefined;
    return { runtime, workerdVersion, compatibilityDate, compatibilityFlags, storage };
  },
} as const;

const established: unique symbol = Symbol("established");

export type InScope = Readonly<{ [established]: Configuration }>;

export const InScope = {
  establish: (observed: Configuration): Result<InScope, OutOfScope> => {
    const outside = difference(observed, SUPPORTED);
    return outside === undefined ? ok({ [established]: observed }) : err(outside);
  },

  configuration: (inScope: InScope): Configuration => inScope[established],
} as const;
