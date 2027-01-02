import { err, ok, type Result } from "../../result.ts";
import { clientOf, codeOf, sessionOf, timeOf } from "./brand.ts";
import {
  initial,
  initialAccess,
  judgeAccess,
  put,
  type AccessReply,
  type AccessState,
  type AuthorizationCode,
  type ClientId,
  type SessionId,
  type SessionStatus,
  type State,
  type TermsSlot,
  type Time,
  type TokenId,
} from "./rules.ts";
import { Token } from "./token.ts";

type Stored = Readonly<Record<"expires_at" | "session", unknown>>;
type StoredSession = Readonly<Record<"status", unknown>>;

export type AccessRows = Readonly<{ token: unknown; session: unknown }>;

// A token row records no code, and a revoked row no client. judgeAccess reads neither.
const unrecorded = (): Readonly<{ code: AuthorizationCode; client: ClientId }> => {
  const code = codeOf("unrecorded");
  const client = clientOf("unrecorded");
  if (code === undefined || client === undefined) throw new Error("a placeholder is not an identifier");
  return { code, client };
};

const statusOf = (row: unknown): SessionStatus => {
  if (typeof row !== "object" || row === null) return "unknown_session";
  const { status } = row as StoredSession;
  if (status === "ongoing") return "session_ongoing";
  return status === "ended" ? "session_ended" : "unknown_session";
};

const termsOf = (key: TokenId, row: unknown): TermsSlot => {
  if (typeof row !== "object" || row === null) return { kind: "no_terms" };
  const fields = row as Stored;
  const expiresAt = timeOf(fields.expires_at);
  const session = sessionOf(fields.session);
  if (expiresAt === undefined || session === undefined) return { kind: "no_terms" };
  return { kind: "terms_of", value: { token: key, session, expiresAt } };
};

const sessionsOf = (session: SessionId, row: unknown): AccessState["sessions"] =>
  put(initialAccess.sessions, session, statusOf(row));

const accessOf = (key: TokenId, rows: AccessRows): AccessState => {
  const terms = termsOf(key, rows.token);
  if (terms.kind === "no_terms") return initialAccess;
  return { terms: put(initialAccess.terms, key, terms), sessions: sessionsOf(terms.value.session, rows.session) };
};

export const acceptToken = (key: TokenId, rows: AccessRows, now: Time): Result<AccessReply, "unreadable_row"> => {
  const occupant = Token.restore(rows.token);
  if (occupant.kind === "err") return err(occupant.error);
  const { code, client } = unrecorded();
  const state: State = {
    clock: now,
    codes: initial.codes,
    tokens: Token.held(initial.tokens, key, occupant.value, code, client),
  };
  return ok(judgeAccess(state, accessOf(key, rows), key));
};
