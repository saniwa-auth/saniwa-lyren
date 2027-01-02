import { err, ok, type Result } from "../../result.ts";
import { clientOf, ParameterValue, RedirectUri, type Issuer } from "./brand.ts";
import { demoClient } from "./registration.ts";
import {
  checkRequest,
  type RequestCheck,
  type RequestedClient,
  type RequestedRedirect,
  type UriComparison,
  type UriHost,
  type UriScheme,
} from "./rules.ts";

export type Parameter =
  | Readonly<{ kind: "missing" }>
  | Readonly<{ kind: "repeated" }>
  | Readonly<{ kind: "sent"; value: ParameterValue }>;

export type AuthorizationFacts = Readonly<{ client: Parameter; redirect: Parameter }>;

type StoredParameter = Readonly<Record<"kind" | "value", unknown>>;
type StoredFacts = Readonly<Record<"client_id" | "redirect_uri", unknown>>;

export const Parameter = {
  parse: (fact: unknown): Parameter | undefined => {
    if (typeof fact !== "object" || fact === null) return undefined;
    const { kind, value } = fact as StoredParameter;
    if (kind === "missing") return { kind: "missing" };
    if (kind === "repeated") return { kind: "repeated" };
    const sent = kind === "sent" ? ParameterValue(value) : undefined;
    return sent === undefined ? undefined : { kind: "sent", value: sent };
  },
} as const;

const schemeOf = (uri: URL): UriScheme => {
  if (uri.protocol === "https:") return "https_scheme";
  if (uri.protocol === "http:") return "http_scheme";
  return uri.protocol.includes(".") ? "scheme_with_period" : "scheme_without_period";
};

const hostOf = (uri: URL): UriHost => {
  if (uri.hostname === "localhost") return "localhost_name";
  const loopback = uri.hostname === "[::1]" || /^127(\.\d{1,3}){3}$/.test(uri.hostname);
  return loopback ? "loopback_address" : "other_host";
};

// only_port_differs is never passed, since the rules refuse it for a web application such as the demo client.
const compared = (sent: ParameterValue, registered: RedirectUri): UriComparison => {
  const uri = new URL(registered);
  return {
    difference: RedirectUri(sent) === registered ? "same_uri" : "uri_differs",
    scheme: schemeOf(uri),
    host: hostOf(uri),
  };
};

const requestedClient = (sent: Parameter): RequestedClient => {
  switch (sent.kind) {
    case "missing":
      return { kind: "no_client_id" };
    case "repeated":
      return { kind: "repeated_client_id" };
    case "sent":
      return clientOf(sent.value) === demoClient.id
        ? { kind: "known_client_id", value: demoClient.application }
        : { kind: "unknown_client_id" };
    default:
      return sent satisfies never;
  }
};

const requestedRedirect = (sent: Parameter, registered: RedirectUri): RequestedRedirect => {
  switch (sent.kind) {
    case "missing":
      return { kind: "redirect_uri_absent" };
    case "repeated":
      return { kind: "redirect_uri_repeated" };
    case "sent":
      return { kind: "redirect_uri_sent", value: compared(sent.value, registered) };
    default:
      return sent satisfies never;
  }
};

export const AuthorizationFacts = {
  parse: (value: unknown): Result<AuthorizationFacts, "unreadable_facts"> => {
    if (typeof value !== "object" || value === null) return err("unreadable_facts");
    const fields = value as StoredFacts;
    const client = Parameter.parse(fields.client_id);
    const redirect = Parameter.parse(fields.redirect_uri);
    if (client === undefined || redirect === undefined) return err("unreadable_facts");
    return ok({ client, redirect });
  },

  check: (facts: AuthorizationFacts, issuer: Issuer): RequestCheck =>
    checkRequest({
      client: requestedClient(facts.client),
      redirect: requestedRedirect(facts.redirect, demoClient.redirectUri(issuer)),
    }),
} as const;
