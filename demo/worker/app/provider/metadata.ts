import type {
  ClaimName,
  MetadataReply,
  PublishedChallengeMethod,
  PublishedGrantType,
  PublishedMethods,
  PublishedParameter,
  PublishedResponseMode,
  PublishedResponseType,
  PublishedScope,
  PublishedSignature,
  PublishedSubjectType,
} from "./domain/rules.ts";

const authenticationMethods: Readonly<Record<PublishedMethods, readonly string[]>> = {
  basic_method_only: ["client_secret_basic"],
  none_method_only: ["none"],
  basic_and_none_methods: ["client_secret_basic", "none"],
};
const scopes: Readonly<Record<PublishedScope, string>> = { openid_scope: "openid" };
const responseTypes: Readonly<Record<PublishedResponseType, string>> = { code_response_type: "code" };
const responseModes: Readonly<Record<PublishedResponseMode, string>> = { query_response_mode: "query" };
const grantTypes: Readonly<Record<PublishedGrantType, string>> = {
  authorization_code_grant_type: "authorization_code",
};
const subjectTypes: Readonly<Record<PublishedSubjectType, string>> = { public_subject_type: "public" };
const signatures: Readonly<Record<PublishedSignature, string>> = { rs256_signature: "RS256" };
const challengeMethods: Readonly<Record<PublishedChallengeMethod, string>> = { s256_challenge_method: "S256" };
const parameterSupport: Readonly<Record<PublishedParameter, boolean>> = { parameter_unsupported: false };
const claimNames: Readonly<Record<ClaimName, string>> = {
  claim_iss: "iss",
  claim_sub: "sub",
  claim_aud: "aud",
  claim_exp: "exp",
  claim_iat: "iat",
  claim_auth_time: "auth_time",
  claim_nonce: "nonce",
  claim_sid: "sid",
};

export const metadataDocument = (reply: MetadataReply) => {
  switch (reply.kind) {
    case "metadata_rejected":
      throw new Error(
        "the provider cannot start: it accepts neither Basic authentication nor public clients, so no client can authenticate",
      );
    case "metadata_published": {
      const document = reply.value;
      return {
        scopes_supported: [scopes[document.offeredScope]],
        response_types_supported: [responseTypes[document.offeredResponseType]],
        response_modes_supported: [responseModes[document.offeredResponseMode]],
        grant_types_supported: [grantTypes[document.offeredGrantType]],
        subject_types_supported: [subjectTypes[document.offeredSubjectType]],
        id_token_signing_alg_values_supported: [signatures[document.offeredSignature]],
        token_endpoint_auth_methods_supported: authenticationMethods[document.authenticationMethods],
        code_challenge_methods_supported: [challengeMethods[document.offeredChallenge]],
        claims_supported: Object.values(document.listedClaims).map((claim) => claimNames[claim]),
        request_parameter_supported: parameterSupport[document.requestParameter],
        request_uri_parameter_supported: parameterSupport[document.requestUriParameter],
        claims_parameter_supported: parameterSupport[document.claimsParameter],
      };
    }
    default:
      return reply satisfies never;
  }
};
