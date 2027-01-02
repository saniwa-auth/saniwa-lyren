// Generated from spec/ by codegen/main.ts. Do not edit.

declare const brand: unique symbol;

export type AuthorizationCode = string & { readonly [brand]: "AuthorizationCode" };

export type ClientId = string & { readonly [brand]: "ClientId" };

export type TokenId = string & { readonly [brand]: "TokenId" };

export type Time = number & { readonly [brand]: "Time" };

export type Parsed<Value> =
  | { readonly kind: "ok"; readonly value: Value }
  | { readonly kind: "rejected" };

const isAuthorizationCode = (value: string): value is AuthorizationCode =>
  value !== "";

export const authorizationCode = (value: string): Parsed<AuthorizationCode> =>
  isAuthorizationCode(value) ? { kind: "ok", value } : { kind: "rejected" };

const isClientId = (value: string): value is ClientId =>
  value !== "";

export const clientId = (value: string): Parsed<ClientId> =>
  isClientId(value) ? { kind: "ok", value } : { kind: "rejected" };

const isTokenId = (value: string): value is TokenId =>
  value !== "";

export const tokenId = (value: string): Parsed<TokenId> =>
  isTokenId(value) ? { kind: "ok", value } : { kind: "rejected" };

const isTime = (value: number): value is Time =>
  Number.isSafeInteger(value) && value >= 0;

export const time = (value: number): Parsed<Time> =>
  isTime(value) ? { kind: "ok", value } : { kind: "rejected" };

export type Color = "red" | "green" | "blue";

export type Held =
  | { readonly kind: "vacant" }
  | { readonly kind: "occupied"; readonly value: Slot };

export type Wrapped = { readonly kind: "wrap"; readonly value: Color };

export type OwnerMatch = "same_owner" | "different_owner";

export type Timeliness = "in_time" | "expired";

export type Slot = {
  readonly owner: ClientId;
  readonly issued: TokenId;
  readonly expiresAt: Time;
  readonly color: Color;
};

export type Store = {
  readonly clock: Time;
  readonly slots: ReadonlyMap<AuthorizationCode, Held>;
};

const unexpected = (_value: never, type: string): never => {
  throw new TypeError(`unexpected ${type}`);
};

const requireTime = (value: number): Time => {
  if (!isTime(value)) throw new RangeError("not a time");
  return value;
};

const nextTime = (previous: Time): Time => requireTime(previous + 1);

export const storeSlotsAt = (
  table: ReadonlyMap<AuthorizationCode, Held>,
  key: AuthorizationCode,
): Held => table.get(key) ?? { kind: "vacant" };

export const matchOwner = (client1: ClientId, client2: ClientId): OwnerMatch =>
  client1 === client2 ? "same_owner" : "different_owner";

export const timelinessAt = (currentTime: Time, limit: Time): Timeliness =>
  currentTime < limit ? "in_time" : "expired";

export const put = <Key, Value>(
  table: ReadonlyMap<Key, Value>,
  key: NoInfer<Key>,
  value: NoInfer<Value>,
): ReadonlyMap<Key, Value> => {
  try {
    return new Map(table).set(key, value);
  } catch {
    throw new TypeError("unexpected table");
  }
};

export const paint = (
  color: Color,
): Color => {
  switch (color) {
    case "red":
      return "green";
    case "green":
      return "blue";
    case "blue":
      return "red";
    default:
      return unexpected(color, "Color");
  }
};

export const unwrapped = (
  wrapped: Wrapped,
): Color => {
  switch (wrapped.kind) {
    case "wrap": {
      const color = wrapped.value;
      return color;
    }
    default:
      return unexpected(wrapped.kind, "Wrapped");
  }
};

export const takeSlot = (
  held: Held,
  color: Color,
): Color => {
  switch (held.kind) {
    case "vacant":
      return color;
    case "occupied": {
      const slot = held.value;
      return slot.color;
    }
    default:
      return unexpected(held, "Held");
  }
};

export const lookup = (
  store: Store,
  code: AuthorizationCode,
): Held => {
  return storeSlotsAt(store.slots, code);
};

export const occupy = (
  store: Store,
  code: AuthorizationCode,
  slot: Slot,
): Store => {
  return { clock: nextTime(store.clock), slots: put(store.slots, code, { kind: "occupied", value: slot }) };
};

export const release = (
  store: Store,
  code: AuthorizationCode,
): Store => {
  return { clock: store.clock, slots: put(store.slots, code, { kind: "vacant" }) };
};

export const expire = (
  store: Store,
  code: AuthorizationCode,
): Color => {
  const held = lookup(store, code);
  switch (held.kind) {
    case "vacant":
      return "blue";
    case "occupied": {
      const slot = held.value;
      const timeliness = timelinessAt(store.clock, slot.expiresAt);
      switch (timeliness) {
        case "in_time":
          return slot.color;
        case "expired":
          return "red";
        default:
          return unexpected(timeliness, "Timeliness");
      }
    }
    default:
      return unexpected(held, "Held");
  }
};

export const repaint = (
  color: Color,
): Color => {
  const color2 = ((): Color => {
    switch (color) {
      case "red":
        return "green";
      case "green":
        return "green";
      case "blue":
        return color;
      default:
        return unexpected(color, "Color");
    }
  })();
  return paint(color2);
};

export const rematch = (
  color1: Color,
  color2: Color,
): Color => {
  const color = ((): Color => {
    switch (color1) {
      case "red":
        return color2;
      case "green":
        return "red";
      case "blue":
        return "green";
      default:
        return unexpected(color1, "Color");
    }
  })();
  switch (color) {
    case "red":
      return "blue";
    case "green":
      return color2;
    case "blue":
      return "red";
    default:
      return unexpected(color, "Color");
  }
};

export const sameClient = (
  slot: Slot,
  client: ClientId,
): OwnerMatch => {
  return matchOwner(slot.owner, client);
};

export const isHeld = (
  held: Held,
): Color => {
  switch (held.kind) {
    case "vacant":
      return "red";
    case "occupied":
      return "green";
    default:
      return unexpected(held, "Held");
  }
};

export const occupyTwice = (
  store: Store,
  code: AuthorizationCode,
  slot: Slot,
): Store => {
  return occupy(occupy(store, code, slot), code, slot);
};

export const initial: Store = { clock: requireTime(0), slots: new Map() };

export const firstColor: Color = "red";

export const secondColor: Color = ((): Color => {
  const color = "green";
  switch (color) {
    case "red":
      return "blue";
    case "green":
      return "red";
    case "blue":
      return "green";
    default:
      return unexpected(color, "Color");
  }
})();
