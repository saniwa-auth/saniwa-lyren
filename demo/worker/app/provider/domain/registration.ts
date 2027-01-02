import { clientOf, durationOf, RedirectUri, Seconds, type Issuer } from "./brand.ts";
import type { ApplicationType, ClientId, ClientKind, Duration, OauthVersion } from "./rules.ts";

type Registration = Readonly<{
  id: ClientId;
  application: ApplicationType;
  redirectUri: (issuer: Issuer) => RedirectUri;
  postLogoutRedirectUri: (issuer: Issuer) => RedirectUri;
  version: OauthVersion;
  kind: ClientKind;
  codeLifetime: Seconds;
  tokenLifetime: Duration;
}>;

const identifier = (): ClientId => {
  const id = clientOf("demo-client");
  if (id === undefined) throw new Error("the demo client has no identifier");
  return id;
};

const lasting = (lifetime: Seconds): Duration => {
  const duration = durationOf(lifetime);
  if (duration === undefined) throw new Error("the token lifetime is not a duration");
  return duration;
};

const callbackOf = (issuer: Issuer): RedirectUri => {
  const uri = RedirectUri(`${issuer}/client/callback`);
  if (uri === undefined) throw new Error("the demo client has no redirect URI");
  return uri;
};

const signedOutOf = (issuer: Issuer): RedirectUri => {
  const uri = RedirectUri(`${issuer}/client/signed-out`);
  if (uri === undefined) throw new Error("the demo client has no post-logout redirect URI");
  return uri;
};

export const demoClient: Registration = {
  id: identifier(),
  application: "web_application",
  redirectUri: callbackOf,
  postLogoutRedirectUri: signedOutOf,
  version: "oauth_2_1",
  kind: "confidential",
  codeLifetime: Seconds(60),
  tokenLifetime: lasting(Seconds(600)),
};
