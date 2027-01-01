// Generated from spec/redemption.lyr by codegen/main.ts. Do not edit.

export type ReplayByOtherClient = "reject_only" | "revoke_tokens";

export type Settings = { readonly kind: "settings_of"; readonly value: ReplayByOtherClient };

export const defaultSettings: Settings = { kind: "settings_of", value: "reject_only" };

const unexpected = (value: never): never => {
  throw new TypeError(`unexpected value: ${JSON.stringify(value)}`);
};

export const onOtherClientReplay = (
  settings: Settings,
): ReplayByOtherClient => {
  switch (settings.kind) {
    case "settings_of": {
      const replayByOtherClient = settings.value;
      return replayByOtherClient;
    }
    default:
      return unexpected(settings.kind);
  }
};

export type ClientAuthentication = "authenticated" | "unauthenticated";

export type ClientMatch = "same_client" | "different_client";

export type CodeStatus = "code_unused" | "code_redeemed";

export type RedirectMatch = "same_redirect_uri" | "different_redirect_uri";

export type VerifierMatch = "verifier_matches" | "verifier_differs";

export type Timeliness = "in_time" | "expired";

export type Redemption = "redeem" | "report_replay" | "reject_client" | "reject_grant";

export const decide = (
  settings: Settings,
  clientAuthentication: ClientAuthentication,
  clientMatch: ClientMatch,
  codeStatus: CodeStatus,
  redirectMatch: RedirectMatch,
  verifierMatch: VerifierMatch,
  timeliness: Timeliness,
): Redemption => {
  switch (clientAuthentication) {
    case "authenticated":
      switch (clientMatch) {
        case "same_client":
          switch (redirectMatch) {
            case "same_redirect_uri":
              switch (verifierMatch) {
                case "verifier_matches":
                  switch (codeStatus) {
                    case "code_unused":
                      switch (timeliness) {
                        case "in_time":
                          return "redeem";
                        case "expired":
                          return "reject_grant";
                        default:
                          return unexpected(timeliness);
                      }
                    case "code_redeemed":
                      return "report_replay";
                    default:
                      return unexpected(codeStatus);
                  }
                case "verifier_differs":
                  return "reject_grant";
                default:
                  return unexpected(verifierMatch);
              }
            case "different_redirect_uri":
              return "reject_grant";
            default:
              return unexpected(redirectMatch);
          }
        case "different_client":
          switch (codeStatus) {
            case "code_unused":
              return "reject_grant";
            case "code_redeemed": {
              const replayByOtherClient = ((): ReplayByOtherClient => {
                switch (settings.kind) {
                  case "settings_of": {
                    const replayByOtherClient2 = settings.value;
                    return replayByOtherClient2;
                  }
                  default:
                    return unexpected(settings.kind);
                }
              })();
              switch (replayByOtherClient) {
                case "reject_only":
                  return "reject_grant";
                case "revoke_tokens":
                  return "report_replay";
                default:
                  return unexpected(replayByOtherClient);
              }
            }
            default:
              return unexpected(codeStatus);
          }
        default:
          return unexpected(clientMatch);
      }
    case "unauthenticated":
      return "reject_client";
    default:
      return unexpected(clientAuthentication);
  }
};
