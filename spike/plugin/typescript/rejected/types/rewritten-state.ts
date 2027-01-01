import type { State } from "../../src/domain/plugins/conditional-update.ts";

export const rewrite = (state: State) => {
  state.kind = "claiming";
};
