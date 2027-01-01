import { Buffer } from "node:buffer";
import { scryptSync } from "node:crypto";

export type Derivation = {
  readonly password: string;
  readonly salt: string;
  readonly n: number;
  readonly r: number;
  readonly p: number;
  readonly length: number;
};

// It holds the thread until it is done, so one object computes one hash at a time.
export const derive = ({ password, salt, n, r, p, length }: Derivation): Uint8Array =>
  new Uint8Array(scryptSync(password, Buffer.from(salt, "base64url"), length, { N: n, r, p }));
