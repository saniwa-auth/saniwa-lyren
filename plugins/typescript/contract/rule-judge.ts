import { Judgement } from "./flow.ts";
import type { ExchangeJudge, IssueJudge } from "./host.ts";
import {
  rule,
  type AuthorizationCode,
  type CodeState,
  type Grant,
  type Issuance,
  type Presentation,
  type Reply,
  type Spent as RuleSpent,
  type State,
  type Time,
  type TokenId,
  type TokenSlot,
} from "./rules.ts";
import { ExchangeWrite, RevocationWrite, type Found } from "./storage.ts";

export type Refusal = Exclude<Reply, "accepted">;

export type Binding<Granted, Spent> = Readonly<{
  granted: (issuance: Issuance) => Granted;
  spent: (code: AuthorizationCode, granted: Granted, token: TokenId) => Spent;
  grantOf: (granted: Granted) => Grant;
  spentOf: (spent: Spent) => RuleSpent;
}>;

const Ruled = {
  codeState: <Granted, Spent>(found: Found<Granted, Spent>, binding: Binding<Granted, Spent>): CodeState => {
    switch (found.kind) {
      case "absent":
        return { kind: "absent" };
      case "unused":
        return { kind: "unused", value: binding.grantOf(found.value) };
      case "used":
        return { kind: "used", value: binding.spentOf(found.value) };
      default:
        return found satisfies never;
    }
  },

  // The rule reads only whether the slot of a taken token is occupied.
  state: (now: Time, code: AuthorizationCode, codeState: CodeState, taken: Presentation | undefined): State => ({
    clock: now,
    codes: new Map([[code, codeState]]),
    tokens: new Map<TokenId, TokenSlot>(
      taken === undefined
        ? []
        : [
            [
              taken.token,
              { kind: "token_of", value: { code: taken.code, client: taken.client, status: "active" } },
            ],
          ],
    ),
  }),
} as const;

const refusalOf = (reply: Reply): Refusal | undefined => (reply === "accepted" ? undefined : reply);

export const judgeIssue =
  <Granted, Spent>(now: Time, binding: Binding<Granted, Spent>): IssueJudge<Issuance, Granted, Spent, Refusal> =>
  (issuance, found) => {
    const state = Ruled.state(now, issuance.code, Ruled.codeState(found, binding), undefined);
    const { reply, outcome } = rule(state, { kind: "issue_code", value: issuance });
    const refusal = refusalOf(reply);
    if (outcome.kind === "no_event") {
      return refusal === undefined ? Judgement.unexpected() : Judgement.refuse(refusal);
    }
    const event = outcome.value;
    if (event.kind !== "code_issued" || refusal !== undefined) return Judgement.unexpected();
    return Judgement.write(binding.granted(event.value));
  };

export const judgeExchange =
  <Granted, Spent>(now: Time, binding: Binding<Granted, Spent>): ExchangeJudge<Presentation, Granted, Spent, Refusal> =>
  (presentation, found, mark) => {
    const taken = mark === "taken" ? presentation : undefined;
    const state = Ruled.state(now, presentation.code, Ruled.codeState(found, binding), taken);
    const { reply, outcome } = rule(state, { kind: "exchange_code", value: presentation });
    const refusal = refusalOf(reply);
    if (outcome.kind === "no_event") {
      return refusal === undefined ? Judgement.unexpected() : Judgement.refuse(refusal);
    }
    const event = outcome.value;
    if (event.kind === "code_exchanged" && refusal === undefined && found.kind === "unused") {
      const { code, token } = event.value;
      return Judgement.write(ExchangeWrite.of(token, binding.spent(code, found.value, token)));
    }
    if (event.kind === "replay_detected" && refusal !== undefined) {
      return Judgement.revoke(RevocationWrite.of(event.value.token), refusal);
    }
    return Judgement.unexpected();
  };
