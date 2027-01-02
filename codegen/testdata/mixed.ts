// Generated from codegen/testdata/mixed.lyr by codegen/lyren/main_typescript.lyr. Do not edit.

export type Side = "left" | "right";

export type Box = { readonly kind: "boxed"; readonly value: Side };

export type Choice =
  | { readonly kind: "nothing" }
  | { readonly kind: "some_side"; readonly value: Side };

export type Nested =
  | { readonly kind: "wrapped"; readonly value: Choice }
  | { readonly kind: "empty" };

const unexpected = (_value: never, type: string): never => {
  throw new TypeError(`unexpected ${type}`);
};

export const defaultBox: Box = { kind: "boxed", value: "left" };

export const unbox = (
  box: Box,
): Side => {
  switch (box.kind) {
    case "boxed": {
      const side = box.value;
      return side;
    }
    default:
      return unexpected(box.kind, "Box");
  }
};

export const fallback: Nested = { kind: "wrapped", value: { kind: "some_side", value: "right" } };

export const flip = (
  side: Side,
): Side => {
  switch (side) {
    case "left":
      return "right";
    case "right":
      return "left";
    default:
      return unexpected(side, "Side");
  }
};

export const pick = (
  choice: Choice,
  side: Side,
): Side => {
  switch (choice.kind) {
    case "nothing":
      return side;
    case "some_side": {
      const side2 = choice.value;
      return side2;
    }
    default:
      return unexpected(choice, "Choice");
  }
};

export const wrap = (
  side: Side,
): Nested => {
  return { kind: "wrapped", value: { kind: "some_side", value: flip(side) } };
};

export const openFlipped = (
  nested: Nested,
  side: Side,
): Side => {
  const side2 = ((): Side => {
    switch (nested.kind) {
      case "wrapped": {
        const choice = nested.value;
        return pick(choice, side);
      }
      case "empty":
        return side;
      default:
        return unexpected(nested, "Nested");
    }
  })();
  return flip(side2);
};
