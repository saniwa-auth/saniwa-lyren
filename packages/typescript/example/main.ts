import { strictEqual } from "node:assert/strict";
import {
  apply,
  applyGrant,
  authorizationCode,
  clientId,
  duration,
  grantAccess,
  initial,
  initialAccess,
  judgeAccess,
  rule,
  sessionId,
  time,
  tokenId,
  type AccessState,
  type Command,
  type Parsed,
  type Reply,
  type State,
} from "@saniwa-auth/oauth";

const accept = <Value>(parsed: Parsed<Value>): Value => {
  if (parsed.kind === "rejected") throw new Error("invalid value");
  return parsed.value;
};

const step = (state: State, command: Command): { state: State; reply: Reply } => {
  const { reply, outcome } = rule(state, command);
  return { state: outcome.kind === "happened" ? apply(state, outcome.value) : state, reply };
};

const code = accept(authorizationCode("code-1"));
const client = accept(clientId("client-1"));
const token = accept(tokenId("token-1"));
const session = accept(sessionId("session-1"));

const issued = step(initial, {
  kind: "issue_code",
  value: {
    code,
    client,
    expiresAt: accept(time(60)),
    version: "oauth_2_1",
    challenge: "with_challenge",
    kind: "public",
    nonce: "without_nonce",
  },
});
strictEqual(issued.reply, "accepted");

// The host compares redirect_uri and code_verifier before it calls the rules.
const exchange: Command = {
  kind: "exchange_code",
  value: {
    code,
    client,
    token,
    authentication: "no_credentials",
    redirect: "no_redirect_uri",
    verifier: "verifier_matches",
  },
};
const exchanged = step(issued.state, exchange);
strictEqual(exchanged.reply, "accepted");

// The host supplies the status of each session.
const ongoing: AccessState = {
  ...initialAccess,
  sessions: new Map([[session, "session_ongoing"]]),
};
const outcome = grantAccess(exchanged.state, ongoing, {
  token,
  session,
  expiresAt: accept(time(600)),
  longest: accept(duration(3600)),
});
const access = applyGrant(ongoing, outcome);
strictEqual(judgeAccess(exchanged.state, access, token), "access_accepted");

// A second use of the code is refused, and the issued token is revoked.
const replayed = step(exchanged.state, exchange);
strictEqual(replayed.reply, "invalid_grant");
strictEqual(judgeAccess(replayed.state, access, token), "invalid_token");
