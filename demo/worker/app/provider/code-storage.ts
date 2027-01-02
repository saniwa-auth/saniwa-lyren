import { Cause } from "../../../../plugins/typescript/contract/brand.ts";
import { Found } from "../../../../plugins/typescript/contract/storage.ts";
import { authorizationCodePlugin, type Codec } from "../../plugins/authorization-code.ts";
import { err, ok } from "../result.ts";
import { Code, type UnusedCode, type UsedCode } from "./domain/code.ts";
import { Token } from "./domain/token.ts";

const codec: Codec<UnusedCode, UsedCode> = {
  restore: (key, row) => {
    const restored = Code.restore(key, row);
    if (restored.kind === "err") return err(Cause(restored.error));
    const code = restored.value;
    if (code === null) return ok(Found.absent());
    return ok(Code.isUsed(code) ? Found.used(code) : Found.unused(code));
  },

  unusedRow: (code) => {
    const row = Code.row(code);
    return { value: row, expiresAt: row.expires_at };
  },

  usedRow: (code) => ({ value: Code.row(code), expiresAt: code.tokenExpiresAt }),

  tokenRow: (code) => {
    const token = Token.of(code);
    return { value: Token.row(token), expiresAt: token.expiresAt };
  },

  revokedRow: (key, code) => {
    const token = Token.revoked(key, code.tokenExpiresAt);
    return { value: Token.row(token), expiresAt: token.expiresAt };
  },

  tokenOf: (code) => code.held.value.token,
};

export const codeStorage = authorizationCodePlugin(codec);
