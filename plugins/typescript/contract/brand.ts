declare const brand: unique symbol;
type Brand<Value, Name extends string> = Value & { readonly [brand]: Name };

/** A description of a failure, which must not contain stored values. */
export type Cause = Brand<string, "Cause">;

export const Cause = (description: string): Cause => description as Cause;

export type Count = Brand<number, "Count">;

export const Count = {
  of: (value: number): Count => (Number.isSafeInteger(value) && value > 0 ? value : 0) as Count,
  less: (count: Count): Count | undefined => (count > 0 ? ((count - 1) as Count) : undefined),
} as const;
