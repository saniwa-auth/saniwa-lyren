import { Seconds } from "./brand.ts";
import type { ClientKind, OauthVersion } from "./rules.ts";

export type Registration = Readonly<{
  version: OauthVersion;
  kind: ClientKind;
  codeLifetime: Seconds;
  tokenLifetime: Seconds;
}>;

export const demoClient: Registration = {
  version: "oauth_2_1",
  kind: "confidential",
  codeLifetime: Seconds(60),
  tokenLifetime: Seconds(600),
};
