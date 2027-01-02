import { Count } from "./brand.ts";
import { err, ok, type Result } from "./result.ts";
import type { Revocation, StorageError, TransactionError } from "./storage.ts";

export type Budget = Readonly<{ rounds: Count; retries: Count }>;

export const Budget = {
  of: (rounds: Count, retries: Count): Budget => ({ rounds, retries }),

  retry: (budget: Budget): Budget | undefined => {
    const retries = Count.less(budget.retries);
    return retries === undefined ? undefined : Budget.of(budget.rounds, retries);
  },

  nextRound: (budget: Budget): Budget | undefined => {
    const rounds = Count.less(budget.rounds);
    return rounds === undefined ? undefined : Budget.of(rounds, budget.retries);
  },

  afterFailedWrite: (budget: Budget, error: StorageError): Budget | undefined => {
    switch (error.kind) {
      case "serialization":
        return Budget.retry(budget);
      case "failed":
      case "connection_lost":
        return undefined;
      default:
        return error satisfies never;
    }
  },

  afterFailedLookupOrRevocation: (budget: Budget, error: StorageError): Budget | undefined => {
    switch (error.kind) {
      case "serialization":
      case "connection_lost":
        return Budget.retry(budget);
      case "failed":
        return undefined;
      default:
        return error satisfies never;
    }
  },
} as const;

export const LIMITS: Budget = Budget.of(Count.of(3), Count.of(5));

export type TokenMark = "unseen" | "taken";

export type Stage = "find" | "write" | "revoke";

export type Wrote = "applied" | "record_lost" | "token_lost";

export type HostError =
  | Readonly<{ kind: "storage"; stage: Stage; error: StorageError }>
  | Readonly<{ kind: "contention" }>
  | Readonly<{ kind: "revocation_not_recorded" }>
  | Readonly<{ kind: "rule_outside_contract" }>;

export const HostError = {
  storage: (stage: Stage, error: StorageError): HostError => ({ kind: "storage", stage, error }),
  contention: (): HostError => ({ kind: "contention" }),
  revocationNotRecorded: (): HostError => ({ kind: "revocation_not_recorded" }),
  ruleOutsideContract: (): HostError => ({ kind: "rule_outside_contract" }),
} as const;

export type Judgement<Write, Revoke, Refusal> =
  | Readonly<{ kind: "write"; record: Write }>
  | Readonly<{ kind: "revoke"; record: Revoke; refusal: Refusal }>
  | Readonly<{ kind: "refuse"; refusal: Refusal }>
  | Readonly<{ kind: "unexpected" }>;

export const Judgement = {
  write: <Write>(record: Write): Judgement<Write, never, never> => ({ kind: "write", record }),
  revoke: <Revoke, Refusal>(record: Revoke, refusal: Refusal): Judgement<never, Revoke, Refusal> => ({
    kind: "revoke",
    record,
    refusal,
  }),
  refuse: <Refusal>(refusal: Refusal): Judgement<never, never, Refusal> => ({ kind: "refuse", refusal }),
  unexpected: (): Judgement<never, never, never> => ({ kind: "unexpected" }),

  map: <Write, Revoke, Refusal, Written, Revoked>(
    judgement: Judgement<Write, Revoke, Refusal>,
    write: (record: Write) => Written,
    revoke: (record: Revoke) => Revoked,
  ): Judgement<Written, Revoked, Refusal> => {
    switch (judgement.kind) {
      case "write":
        return Judgement.write(write(judgement.record));
      case "revoke":
        return Judgement.revoke(revoke(judgement.record), judgement.refusal);
      case "refuse":
      case "unexpected":
        return judgement;
      default:
        return judgement satisfies never;
    }
  },
} as const;

export type Unrevoked<Write, Refusal> =
  | Readonly<{ kind: "granted"; record: Write }>
  | Readonly<{ kind: "refused"; refusal: Refusal }>;

export type Settled<Write, Revoke, Refusal> =
  | Unrevoked<Write, Refusal>
  | Readonly<{ kind: "revoked"; record: Revoke; refusal: Refusal }>;

export const Settled = {
  granted: <Write>(record: Write): Unrevoked<Write, never> => ({ kind: "granted", record }),
  refused: <Refusal>(refusal: Refusal): Unrevoked<never, Refusal> => ({ kind: "refused", refusal }),
  revoked: <Revoke, Refusal>(record: Revoke, refusal: Refusal): Settled<never, Revoke, Refusal> => ({
    kind: "revoked",
    record,
    refusal,
  }),
} as const;

/** The revocation is written but not committed. The caller must commit the transaction before it returns the refusal. */
export type RevocationToCommit<Revoke, Refusal> = Readonly<{
  kind: "revocation_to_commit";
  record: Revoke;
  refusalAfterCommit: Refusal;
}>;

export type TransactionSettled<Write, Revoke, Refusal> =
  | Unrevoked<Write, Refusal>
  | RevocationToCommit<Revoke, Refusal>;

export const TransactionSettled = {
  revocationToCommit: <Revoke, Refusal>(record: Revoke, refusal: Refusal): RevocationToCommit<Revoke, Refusal> => ({
    kind: "revocation_to_commit",
    record,
    refusalAfterCommit: refusal,
  }),

  of: <Write, Revoke, Refusal>(
    settled: Settled<Write, Revoke, Refusal>,
  ): TransactionSettled<Write, Revoke, Refusal> => {
    switch (settled.kind) {
      case "granted":
      case "refused":
        return settled;
      case "revoked":
        return TransactionSettled.revocationToCommit(settled.record, settled.refusal);
      default:
        return settled satisfies never;
    }
  },
} as const;

export type Finding = Readonly<{ kind: "find"; budget: Budget; token: TokenMark }>;

export type Writing<Write> = Readonly<{ kind: "write"; budget: Budget; record: Write }>;

export type Revoking<Revoke, Refusal> = Readonly<{
  kind: "revoke";
  budget: Budget;
  record: Revoke;
  refusal: Refusal;
}>;

export type Done<Write, Revoke, Refusal> = Readonly<{
  kind: "done";
  result: Result<Settled<Write, Revoke, Refusal>, HostError>;
}>;

export type Pending<Write, Revoke, Refusal> = Finding | Writing<Write> | Revoking<Revoke, Refusal>;

export type Step<Write, Revoke, Refusal> = Pending<Write, Revoke, Refusal> | Done<Write, Revoke, Refusal>;

export const Done = {
  granted: <Write>(record: Write): Done<Write, never, never> => ({
    kind: "done",
    result: ok(Settled.granted(record)),
  }),
  refused: <Refusal>(refusal: Refusal): Done<never, never, Refusal> => ({
    kind: "done",
    result: ok(Settled.refused(refusal)),
  }),
  revoked: <Revoke, Refusal>(record: Revoke, refusal: Refusal): Done<never, Revoke, Refusal> => ({
    kind: "done",
    result: ok(Settled.revoked(record, refusal)),
  }),
  failed: (error: HostError): Done<never, never, never> => ({ kind: "done", result: err(error) }),
} as const;

export const Finding = {
  of: (budget: Budget, token: TokenMark): Finding => ({ kind: "find", budget, token }),

  start: (budget: Budget): Finding => Finding.of(budget, "unseen"),

  judged: <Write, Revoke, Refusal>(
    finding: Finding,
    judgement: Judgement<Write, Revoke, Refusal>,
  ): Writing<Write> | Revoking<Revoke, Refusal> | Done<never, never, Refusal> => {
    switch (judgement.kind) {
      case "write":
        return Writing.of(finding.budget, judgement.record);
      case "revoke":
        return Revoking.of(finding.budget, judgement.record, judgement.refusal);
      case "refuse":
        return Done.refused(judgement.refusal);
      case "unexpected":
        return Done.failed(HostError.ruleOutsideContract());
      default:
        return judgement satisfies never;
    }
  },

  failed: (finding: Finding, error: StorageError): Finding | Done<never, never, never> => {
    const budget = Budget.afterFailedLookupOrRevocation(finding.budget, error);
    return budget === undefined ? Done.failed(HostError.storage("find", error)) : Finding.of(budget, finding.token);
  },
} as const;

export const Writing = {
  of: <Write>(budget: Budget, record: Write): Writing<Write> => ({ kind: "write", budget, record }),

  applied: <Write>(writing: Writing<Write>): Done<Write, never, never> => Done.granted(writing.record),

  lost: <Write>(writing: Writing<Write>, token: TokenMark): Finding | Done<never, never, never> => {
    const budget = Budget.nextRound(writing.budget);
    return budget === undefined ? Done.failed(HostError.contention()) : Finding.of(budget, token);
  },

  failed: <Write>(writing: Writing<Write>, error: StorageError): Writing<Write> | Done<never, never, never> => {
    const budget = Budget.afterFailedWrite(writing.budget, error);
    return budget === undefined ? Done.failed(HostError.storage("write", error)) : Writing.of(budget, writing.record);
  },
} as const;

export const Revoking = {
  of: <Revoke, Refusal>(budget: Budget, record: Revoke, refusal: Refusal): Revoking<Revoke, Refusal> => ({
    kind: "revoke",
    budget,
    record,
    refusal,
  }),

  revoked: <Revoke, Refusal>(revoking: Revoking<Revoke, Refusal>): Done<never, Revoke, Refusal> =>
    Done.revoked(revoking.record, revoking.refusal),

  notRecorded: <Revoke, Refusal>(_revoking: Revoking<Revoke, Refusal>): Done<never, never, never> =>
    Done.failed(HostError.revocationNotRecorded()),

  failed: <Revoke, Refusal>(
    revoking: Revoking<Revoke, Refusal>,
    error: StorageError,
  ): Revoking<Revoke, Refusal> | Done<never, never, never> => {
    const budget = Budget.afterFailedLookupOrRevocation(revoking.budget, error);
    return budget === undefined
      ? Done.failed(HostError.storage("revoke", error))
      : Revoking.of(budget, revoking.record, revoking.refusal);
  },
} as const;

export type Port<Write, Revoke, Refusal> = Readonly<{
  judge: (token: TokenMark) => Promise<Result<Judgement<Write, Revoke, Refusal>, StorageError>>;
  write: (record: Write) => Promise<Result<Wrote, StorageError>>;
  revoke: (record: Revoke) => Promise<Result<Revocation, StorageError>>;
}>;

export type TransactionPort<Write, Revoke, Refusal> = Readonly<{
  judge: (token: TokenMark) => Result<Judgement<Write, Revoke, Refusal>, TransactionError>;
  write: (record: Write) => Result<Wrote, TransactionError>;
  revoke: (record: Revoke) => Result<Revocation, TransactionError>;
}>;

const afterJudge = <Write, Revoke, Refusal>(
  finding: Finding,
  judged: Result<Judgement<Write, Revoke, Refusal>, StorageError>,
): Step<Write, Revoke, Refusal> =>
  judged.kind === "ok" ? Finding.judged(finding, judged.value) : Finding.failed(finding, judged.error);

const afterWrite = <Write, Revoke, Refusal>(
  writing: Writing<Write>,
  wrote: Result<Wrote, StorageError>,
): Step<Write, Revoke, Refusal> => {
  if (wrote.kind === "err") return Writing.failed(writing, wrote.error);
  switch (wrote.value) {
    case "applied":
      return Writing.applied(writing);
    case "record_lost":
      return Writing.lost(writing, "unseen");
    case "token_lost":
      return Writing.lost(writing, "taken");
    default:
      return wrote.value satisfies never;
  }
};

const afterRevoke = <Write, Revoke, Refusal>(
  revoking: Revoking<Revoke, Refusal>,
  revocation: Result<Revocation, StorageError>,
): Step<Write, Revoke, Refusal> => {
  if (revocation.kind === "err") return Revoking.failed(revoking, revocation.error);
  switch (revocation.value) {
    case "revoked":
      return Revoking.revoked(revoking);
    case "token_not_recorded":
      return Revoking.notRecorded(revoking);
    default:
      return revocation.value satisfies never;
  }
};

export const advance = async <Write, Revoke, Refusal>(
  port: Port<Write, Revoke, Refusal>,
  step: Pending<Write, Revoke, Refusal>,
): Promise<Step<Write, Revoke, Refusal>> => {
  switch (step.kind) {
    case "find":
      return afterJudge<Write, Revoke, Refusal>(step, await port.judge(step.token));
    case "write":
      return afterWrite<Write, Revoke, Refusal>(step, await port.write(step.record));
    case "revoke":
      return afterRevoke<Write, Revoke, Refusal>(step, await port.revoke(step.record));
    default:
      return step satisfies never;
  }
};

const advanceInTransaction = <Write, Revoke, Refusal>(
  port: TransactionPort<Write, Revoke, Refusal>,
  step: Pending<Write, Revoke, Refusal>,
): Step<Write, Revoke, Refusal> => {
  switch (step.kind) {
    case "find":
      return afterJudge<Write, Revoke, Refusal>(step, port.judge(step.token));
    case "write":
      return afterWrite<Write, Revoke, Refusal>(step, port.write(step.record));
    case "revoke":
      return afterRevoke<Write, Revoke, Refusal>(step, port.revoke(step.record));
    default:
      return step satisfies never;
  }
};

export const drive = async <Write, Revoke, Refusal>(
  port: Port<Write, Revoke, Refusal>,
): Promise<Result<Settled<Write, Revoke, Refusal>, HostError>> => {
  let step: Step<Write, Revoke, Refusal> = Finding.start(LIMITS);
  while (step.kind !== "done") step = await advance(port, step);
  return step.result;
};

export const driveInTransaction = <Write, Revoke, Refusal>(
  port: TransactionPort<Write, Revoke, Refusal>,
): Result<TransactionSettled<Write, Revoke, Refusal>, HostError> => {
  let step: Step<Write, Revoke, Refusal> = Finding.start(LIMITS);
  while (step.kind !== "done") step = advanceInTransaction(port, step);
  return step.result.kind === "ok" ? ok(TransactionSettled.of(step.result.value)) : step.result;
};
