export type Result<Value, Failure> =
  | Readonly<{ kind: "ok"; value: Value }>
  | Readonly<{ kind: "err"; error: Failure }>;

export const ok = <Value>(value: Value): Result<Value, never> => ({ kind: "ok", value });
export const err = <Failure>(error: Failure): Result<never, Failure> => ({ kind: "err", error });
