declare const brand: unique symbol;
type Brand<Value, Name extends string> = Value & { readonly [brand]: Name };

/** A description of a failure, which must not contain stored values. */
export type Cause = Brand<string, "Cause">;

export const Cause = (description: string): Cause => description as Cause;

export type Count = Brand<number, "Count">;

export const Count = {
  of: (value: number): Count => (Number.isSafeInteger(value) && value > 0 ? value : 0) as Count,
  less: (count: Count): Count | undefined => (count > 0 ? ((count - 1) as Count) : undefined),
  parse: (value: unknown): Count | undefined =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? (value as Count) : undefined,
} as const;

export const Fields = {
  of: (value: unknown): Readonly<Record<string, unknown>> | undefined =>
    typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Readonly<Record<string, unknown>>)
      : undefined,
} as const;

const textual = <Value>(pattern: RegExp) =>
  ({
    of: (text: string): Value => text as Value,
    parse: (value: unknown): Value | undefined =>
      typeof value === "string" && pattern.test(value) ? (value as Value) : undefined,
  }) as const;

const filled = /^[\s\S]+$/;

export type PluginName = Brand<string, "PluginName">;
export const PluginName = textual<PluginName>(filled);

export type RuntimeName = Brand<string, "RuntimeName">;
export const RuntimeName = textual<RuntimeName>(filled);

export type WorkerdVersion = Brand<string, "WorkerdVersion">;
export const WorkerdVersion = textual<WorkerdVersion>(filled);

export type CompatibilityDate = Brand<string, "CompatibilityDate">;
export const CompatibilityDate = textual<CompatibilityDate>(/^\d{4}-\d{2}-\d{2}$/);

export type CompatibilityFlag = Brand<string, "CompatibilityFlag">;
export const CompatibilityFlag = textual<CompatibilityFlag>(filled);

export type StorageKind = Brand<string, "StorageKind">;
export const StorageKind = textual<StorageKind>(filled);

export type Digest = Brand<string, "Digest">;
export const Digest = textual<Digest>(/^sha256:[0-9a-f]{64}$/);

export type FormatVersion = Brand<number, "FormatVersion">;
export const FormatVersion = (version: number): FormatVersion => version as FormatVersion;
