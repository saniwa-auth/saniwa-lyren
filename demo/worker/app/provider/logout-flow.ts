import { readRow, type Sql } from "../../plugins/store.ts";
import type { Result } from "../result.ts";
import { Issuer, KeyId, timeOf } from "./domain/brand.ts";
import {
  AnswerFacts,
  AnswerKeys,
  Current,
  Logout,
  LogoutFacts,
  RefusalFacts,
  RequestKeys,
  type LogoutFailure,
  type LogoutOutcome,
  type Ruled,
} from "./domain/logout.ts";
import { Session } from "./domain/session.ts";

const ruled = (outcome: Result<LogoutOutcome, LogoutFailure>): Ruled => {
  if (outcome.kind === "err") throw new Error(`the logout is not answered: ${outcome.error}`);
  return Logout.ruled(outcome.value);
};

export const logoutFlow = (
  sql: Sql,
  facts: unknown,
  drawn: Parameters<typeof RequestKeys.parse>,
  provider: Readonly<{ signed: unknown; kid: unknown; issuer: unknown }>,
  now: unknown,
): Ruled => {
  const ownKey = KeyId(provider.kid);
  const at = Issuer(provider.issuer);
  const time = timeOf(now);
  if (ownKey === undefined || at === undefined || time === undefined) throw new Error("the logout cannot be read");
  const read = LogoutFacts.parse(facts, provider.signed, ownKey, at);
  const keys = RequestKeys.parse(...drawn);
  if (read.kind === "err" || keys.kind === "err") throw new Error("the logout cannot be read");
  const { hint, wanted, language, cookie } = read.value;
  const { session, presented, logout, browser } = keys.value;
  const current = Current.of(session, Session.restore(session, readRow(sql, "session", session)), cookie, presented);
  const row = readRow(sql, "logout", logout);
  return ruled(Logout.request({ now: time, hint, wanted, language, current, logout, browser, row }));
};

export const logoutAnswerFlow = (
  sql: Sql,
  facts: unknown,
  drawn: Parameters<typeof AnswerKeys.parse>,
  now: unknown,
): Ruled => {
  const read = AnswerFacts.parse(facts);
  const keys = AnswerKeys.parse(...drawn);
  const time = timeOf(now);
  if (read.kind === "err" || keys.kind === "err" || time === undefined) {
    throw new Error("the answer to the logout cannot be read");
  }
  const { decision, shown, cookie } = read.value;
  const { logout, browser, session, presented } = keys.value;
  const row = readRow(sql, "logout", logout);
  const held = Logout.restore(logout, row);
  const current = Current.of(session, Session.restore(session, readRow(sql, "session", session)), cookie, presented);
  const target =
    held === null ? null : Session.restore(held.record.target, readRow(sql, "session", held.record.target));
  return ruled(Logout.answer({ now: time, logout, row, browser, shown, decision, current, target }));
};

export const logoutRefusalFlow = (
  sql: Sql,
  facts: unknown,
  drawn: Parameters<typeof AnswerKeys.parse>,
  now: unknown,
): Ruled => {
  const read = RefusalFacts.parse(facts);
  const keys = AnswerKeys.parse(...drawn);
  const time = timeOf(now);
  if (read.kind === "err" || keys.kind === "err" || time === undefined) {
    throw new Error("the refused answer to the logout cannot be read");
  }
  const { session, presented } = keys.value;
  const held = Session.restore(session, readRow(sql, "session", session));
  return Logout.ruled(Logout.refusal(Current.of(session, held, read.value.cookie, presented), time));
};
