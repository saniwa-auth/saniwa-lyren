import type { Subject } from "../conformance.ts";
import type { Grant, Spent } from "../rules.ts";
import type { Storage } from "../storage.ts";
import { memoryStorage, memorySubject, memoryToken, type Tables } from "./memory.ts";

const TOKEN_LIFETIME = 3600;

// Microseconds are the largest unit that FUTURE has to stay ahead of.
const clock = (): number => Date.now() * 1000;

const sweep = ({ codes, tokens }: Tables): void => {
  const now = clock();
  for (const [code, found] of codes) {
    if (found.kind === "absent") continue;
    const expiry = found.kind === "unused" ? found.value.expiresAt : found.value.granted.expiresAt + TOKEN_LIFETIME;
    if (now < expiry) continue;
    for (const [token, issued] of tokens) if (issued.code === code) tokens.delete(token);
    codes.delete(code);
  }
};

const sweepingStorage = (tables: Tables): Storage<Grant, Spent> => {
  const storage = memoryStorage(tables);
  return {
    issue: (record) => {
      sweep(tables);
      return storage.issue(record);
    },
    find: (code) => {
      sweep(tables);
      return storage.find(code);
    },
    exchange: (record) => {
      sweep(tables);
      return storage.exchange(record);
    },
    revoke: (record) => {
      sweep(tables);
      return storage.revoke(record);
    },
  };
};

export const sweepingSubject = (): Subject<Grant, Spent> =>
  memorySubject(sweepingStorage, (tables) => {
    const read = memoryToken(tables);
    return (id) => {
      sweep(tables);
      return read(id);
    };
  });
