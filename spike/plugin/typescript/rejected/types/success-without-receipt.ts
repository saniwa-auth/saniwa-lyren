import { State, type Claiming } from "../../src/domain/plugins/conditional-update.ts";

export const grant = (claiming: Claiming) => State.claimed(claiming);
