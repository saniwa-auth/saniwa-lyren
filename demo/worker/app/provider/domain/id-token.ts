import type { Nonce } from "./brand.ts";
import type { ClientId, IdentityClaims, NonceSlot, SessionId, Time, UserId } from "./rules.ts";

export type IdTokenClaims = Readonly<{
  sub: UserId;
  aud: ClientId;
  exp: Time;
  iat: Time;
  auth_time: Time;
  nonce: Nonce | null;
  sid: SessionId;
}>;

export const RecordedNonce = {
  slot: (nonce: Nonce | null): NonceSlot => (nonce === null ? { kind: "no_nonce" } : { kind: "nonce_of", value: nonce }),

  of: (slot: NonceSlot): Nonce | null => (slot.kind === "nonce_of" ? slot.value : null),
} as const;

export const IdTokenClaims = {
  of: (claims: IdentityClaims): IdTokenClaims => ({
    sub: claims.subject,
    aud: claims.audience,
    exp: claims.expiresAt,
    iat: claims.issuedAt,
    auth_time: claims.authenticatedAt,
    nonce: RecordedNonce.of(claims.nonce),
    sid: claims.session,
  }),
} as const;
