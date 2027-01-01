import * as oauth from "oauth4webapi";
import type { Language } from "../language.ts";
import type { CodeReceived, Exchanged } from "./domain/attempt.ts";
import type {
  AccessToken,
  AuthorizationState,
  CodeVerifier,
  IdToken,
  LogoutState,
  Nonce,
  Prompt,
} from "./domain/brand.ts";

export type Provider = {
  readonly issuer: string;
  readonly secret: () => Promise<string>;
  readonly idp: (request: Request) => Promise<Response>;
};

export const client: oauth.Client = { client_id: "demo-client" };

export const redirectUri = (issuer: string): string => `${issuer}/client/callback`;

export const signedOutUri = (issuer: string): string => `${issuer}/client/signed-out`;

const transport = (provider: Provider) => ({
  [oauth.customFetch]: <Method, Body>(url: string, options: oauth.CustomFetchOptions<Method, Body>) =>
    provider.idp(
      new Request(url, {
        method: String(options.method),
        headers: options.headers,
        body: (options.body ?? null) as BodyInit | null,
        redirect: "manual",
      }),
    ),
  // Only wrangler dev has a plain HTTP issuer, which is then a loopback address.
  [oauth.allowInsecureRequests]: new URL(provider.issuer).protocol === "http:",
});

export const discover = async (provider: Provider): Promise<oauth.AuthorizationServer> => {
  const issuer = new URL(provider.issuer);
  return oauth.processDiscoveryResponse(issuer, await oauth.discoveryRequest(issuer, transport(provider)));
};

export const authorizationUrl = async (
  provider: Provider,
  language: Language,
  state: AuthorizationState,
  nonce: Nonce,
  verifier: CodeVerifier,
  prompt: Prompt | undefined,
): Promise<string> => {
  const server = await discover(provider);
  const url = new URL(server.authorization_endpoint ?? "");
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: client.client_id,
    redirect_uri: redirectUri(provider.issuer),
    scope: "openid",
    state,
    nonce,
    code_challenge: await oauth.calculatePKCECodeChallenge(verifier),
    code_challenge_method: "S256",
    ui_locales: language,
    ...(prompt === undefined ? {} : { prompt }),
  }).toString();
  return url.href;
};

export const logoutEndpoint = async (provider: Provider): Promise<URL> =>
  new URL((await discover(provider)).end_session_endpoint ?? "");

export const logoutUrl = (
  endpoint: URL,
  issuer: string,
  language: Language,
  returning: Readonly<{ hint: IdToken; state: LogoutState }> | undefined,
): string => {
  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    ...(returning === undefined
      ? {}
      : {
          id_token_hint: returning.hint,
          post_logout_redirect_uri: signedOutUri(issuer),
          state: returning.state,
        }),
    ui_locales: language,
  }).toString();
  return url.href;
};

export type Refusal = Readonly<{ error: string; status: number }>;

export type UserInfo =
  | Readonly<{ subject: string }>
  | Readonly<{ refused: Refusal }>
  | Readonly<{ unavailable: true }>;

export type Tokens = Readonly<{
  accessToken: string;
  expiresIn: number | undefined;
  scope: string | undefined;
  idToken: string;
  claims: oauth.IDToken;
  signatureVerified: boolean;
}>;

export type TokenAnswer =
  | Readonly<{ tokens: Tokens }>
  | Readonly<{ refused: Refusal }>
  | Readonly<{ unreadable: true }>;

export const exchange = async (
  provider: Provider,
  server: oauth.AuthorizationServer,
  attempt: CodeReceived | Exchanged,
  verifier: string,
): Promise<TokenAnswer> => {
  const returned = new URLSearchParams({ code: attempt.code, state: attempt.state, iss: server.issuer });
  const parameters = oauth.validateAuthResponse(server, client, returned, attempt.state);
  const response = await oauth.authorizationCodeGrantRequest(
    server,
    client,
    oauth.ClientSecretBasic(await provider.secret()),
    parameters,
    redirectUri(provider.issuer),
    verifier,
    transport(provider),
  );
  let result: oauth.TokenEndpointResponse;
  try {
    result = await oauth.processAuthorizationCodeResponse(server, client, response, {
      expectedNonce: attempt.nonce,
      requireIdToken: true,
    });
  } catch (error) {
    if (error instanceof oauth.ResponseBodyError) return { refused: { error: error.error, status: error.status } };
    // A 200 means that the provider has used the code, whatever is wrong with the answer.
    if (response.status === 200) return { unreadable: true };
    throw error;
  }
  const claims = oauth.getValidatedIdTokenClaims(result);
  if (claims === undefined || result.id_token === undefined) return { unreadable: true };
  const signatureVerified = await oauth.validateApplicationLevelSignature(server, response, transport(provider)).then(
    () => true,
    () => false,
  );
  return {
    tokens: {
      accessToken: result.access_token,
      expiresIn: result.expires_in,
      scope: result.scope,
      idToken: result.id_token,
      claims,
      signatureVerified,
    },
  };
};

// The caller still has to set the cookie of an exchange that succeeded, so this never throws.
export const userInfo = async (
  provider: Provider,
  server: oauth.AuthorizationServer,
  accessToken: AccessToken,
  subject: string | typeof oauth.skipSubjectCheck,
): Promise<UserInfo> => {
  try {
    const response = await oauth.userInfoRequest(server, client, accessToken, transport(provider));
    const answered = await oauth.processUserInfoResponse(server, client, subject, response);
    return { subject: answered.sub };
  } catch (error) {
    if (error instanceof oauth.WWWAuthenticateChallengeError) {
      return { refused: { error: error.cause[0]?.parameters.error ?? "", status: error.status } };
    }
    return { unavailable: true };
  }
};
