import { readRow, type Sql } from "../../plugins/store.ts";
import { AttemptKeys, Attempts, places, type Reservation, type TallyWrite } from "./domain/attempts.ts";
import { AuthorizeFacts } from "./domain/authorization-request.ts";
import { authorize, AuthorizeKeys, type Authorized } from "./domain/authorize.ts";
import { browserOf, Issuer, timeOf } from "./domain/brand.ts";
import { consent, ConsentFacts, ConsentKeys, type Consented } from "./domain/consent.ts";
import type { LoginWrite } from "./domain/login-rule.ts";
import { Login } from "./domain/login.ts";
import type { AttemptReturn } from "./domain/rules.ts";
import { gateSignIn, signIn, SignInFacts, SignInKeys, type SignedIn } from "./domain/sign-in.ts";

export const authorizationFlow = (
  sql: Sql,
  facts: unknown,
  drawn: Parameters<typeof AuthorizeKeys.parse>,
  issuer: unknown,
  now: unknown,
): Authorized => {
  const read = AuthorizeFacts.parse(facts);
  const keys = AuthorizeKeys.parse(...drawn);
  const at = Issuer(issuer);
  const time = timeOf(now);
  if (read.kind === "err" || keys.kind === "err" || at === undefined || time === undefined) {
    throw new Error("the authorization cannot be read");
  }
  const rows = {
    session: readRow(sql, "session", keys.value.session),
    login: readRow(sql, "login", keys.value.login),
    code: readRow(sql, "code", keys.value.code),
  };
  const authorized = authorize(read.value, keys.value, rows, at, time);
  if (authorized.kind === "err") throw new Error(`the authorization is not answered: ${authorized.error}`);
  return authorized.value;
};

export const consentFlow = (
  sql: Sql,
  facts: unknown,
  drawn: Parameters<typeof ConsentKeys.parse>,
  now: unknown,
): Consented => {
  const read = ConsentFacts.parse(facts);
  const keys = ConsentKeys.parse(...drawn);
  const time = timeOf(now);
  if (read.kind === "err" || keys.kind === "err" || time === undefined) throw new Error("the consent cannot be read");
  const login = readRow(sql, "login", keys.value.login);
  const opened = Login.openedBy(Login.readable(login));
  const rows = {
    login,
    session: readRow(sql, "session", keys.value.session),
    opened: opened === null ? null : readRow(sql, "session", opened),
    code: readRow(sql, "code", keys.value.code),
  };
  const consented = consent(read.value, keys.value, rows, time);
  if (consented.kind === "err") throw new Error(`the consent is not answered: ${consented.error}`);
  return consented.value;
};

export const signInGate = (sql: Sql, row: unknown, digest: unknown, now: unknown): "accepting" | "closed" => {
  const browser = browserOf(digest);
  const time = timeOf(now);
  if (browser === undefined || time === undefined) throw new Error("the sign-in cannot be read");
  const opened = Login.openedBy(Login.readable(row));
  const sessions = new Map(opened === null ? [] : [[opened, readRow(sql, "session", opened)] as const]);
  const gated = gateSignIn({ login: row, sessions }, browser, time);
  if (gated.kind === "err") throw new Error(`the sign-in is not judged: ${gated.error}`);
  return gated.value;
};

export const attemptFlow = (read: readonly unknown[], digests: readonly unknown[], now: unknown): Reservation => {
  const keys = AttemptKeys.parse(digests);
  const time = timeOf(now);
  if (keys.kind === "err" || time === undefined) throw new Error("the attempt cannot be read");
  const rows = { source: read[places.source.row], pair: read[places.pair.row] };
  const reserved = Attempts.reserve(keys.value, rows, time);
  if (reserved.kind === "err") throw new Error(`the attempt is not counted: ${reserved.error}`);
  return reserved.value;
};

export const returnFlow = (sql: Sql, counted: AttemptReturn, now: unknown): readonly TallyWrite[] => {
  const time = timeOf(now);
  if (time === undefined) throw new Error("the attempt cannot be read");
  return Attempts.returned(counted, readRow(sql, "throttle", counted.pair), time);
};

export const signInFlow = (
  sql: Sql,
  facts: unknown,
  drawn: Parameters<typeof SignInKeys.parse>,
  attempted: readonly unknown[],
  now: unknown,
): Omit<SignedIn, "writes"> & Readonly<{ writes: readonly (LoginWrite | TallyWrite)[] }> => {
  const read = SignInFacts.parse(facts);
  const keys = SignInKeys.parse(...drawn);
  const attempt = AttemptKeys.parse(drawn[0]);
  const time = timeOf(now);
  if (read.kind === "err" || keys.kind === "err" || attempt.kind === "err" || time === undefined) {
    throw new Error("the sign-in cannot be read");
  }
  const login = readRow(sql, "login", keys.value.login);
  const opened = Login.openedBy(Login.readable(login));
  const rows = {
    login,
    session: readRow(sql, "session", keys.value.session),
    candidate: readRow(sql, "session", keys.value.candidate),
    spare: readRow(sql, "session", keys.value.spare),
    opened: opened === null ? null : readRow(sql, "session", opened),
  };
  const signedIn = signIn(read.value, keys.value, rows, time);
  if (signedIn.kind === "err") throw new Error(`the sign-in is not answered: ${signedIn.error}`);
  const { ruled, writes, issue } = signedIn.value;
  const forgiven = Attempts.forgiven(ruled.reply, attempt.value.pair, attempted[places.pair.row], time);
  return { ruled, writes: [...writes, ...forgiven], issue };
};
