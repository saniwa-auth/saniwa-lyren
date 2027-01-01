import type { Operation, Plugin } from "../../src/domain/contract.ts";
import { resetThenClaim, type State } from "../../src/domain/plugins/reset-then-claim.ts";
import { keepsExpiry, type Columns } from "../../src/domain/storage.ts";

// A contract without the write operation, which the real contract keeps.
type ClaimOnlyPlugin<Record, PluginState> = Omit<Plugin<Record, PluginState>, "next"> & {
  readonly next: (state: PluginState) => Exclude<Operation<Record>, { readonly kind: "write" }>;
};

export const claimOnly: ClaimOnlyPlugin<Columns, State<Columns>> = resetThenClaim(keepsExpiry);
