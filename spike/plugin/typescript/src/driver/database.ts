import pg from "pg";
import { clientId, time, tokenId, type AuthorizationCode, type TokenId } from "../../../../../generated/typescript/exchange.ts";
import type { Admitted } from "../domain/admission.ts";
import {
  LooseResponse,
  Response,
  Row,
  type Answer,
  type LooseAnswer,
  type LoosePlugin,
  type Operation,
  type Plugin,
  type Request,
} from "../domain/contract.ts";
import type { Storage, StoredColumns } from "../domain/storage.ts";
import { issueReceipt, settleReceipt, type ClaimReceipt } from "./receipt.ts";

const stepLimit = 8;

export class CorruptRow extends Error {}

export class UnearnedSuccess extends Error {}

export class Driver {
  // The connection stays private so that no caller can wrap a claim in a transaction and roll it back.
  readonly #client: pg.Client;

  private constructor(client: pg.Client) {
    this.#client = client;
  }

  static async connect(config: pg.ClientConfig): Promise<Driver> {
    const client = new pg.Client(config);
    await client.connect();
    return new Driver(client);
  }

  async close(): Promise<void> {
    await this.#client.end();
  }

  async createTable(): Promise<void> {
    await this.#client.query(
      "CREATE TABLE authorization_codes (code TEXT PRIMARY KEY, client_id TEXT NOT NULL, expires_at BIGINT, used_by TEXT)",
    );
  }

  async issue(code: AuthorizationCode, columns: StoredColumns): Promise<void> {
    await this.#client.query("INSERT INTO authorization_codes (code, client_id, expires_at) VALUES ($1, $2, $3)", [
      code,
      columns.client,
      columns.deadline,
    ]);
  }

  async exchange<Record, State>(
    admitted: Admitted<Plugin<Record, State>>,
    code: AuthorizationCode,
    request: Request,
  ): Promise<Answer> {
    const plugin = admitted.plugin;
    let state = plugin.begin(request);
    for (let step = 0; step < stepLimit; step += 1) {
      const operation = plugin.next(state);
      if (operation.kind === "rest") return settled(plugin.answer(state), code, request.token);
      state = plugin.resume(state, await this.#perform(operation, plugin.storage, code, request.token));
    }
    throw new Error("the plugin took too many steps");
  }

  async exchangeLoose<Record, State>(
    plugin: LoosePlugin<Record, State>,
    code: AuthorizationCode,
    request: Request,
  ): Promise<LooseAnswer> {
    let state = plugin.begin(request);
    for (let step = 0; step < stepLimit; step += 1) {
      const operation = plugin.next(state);
      if (operation.kind === "rest") return plugin.answer(state);
      const response = await this.#perform(operation, plugin.storage, code, request.token);
      state = plugin.resume(state, response.kind === "claimed" ? LooseResponse.claimed() : response);
    }
    throw new Error("the plugin took too many steps");
  }

  async #perform<Record>(
    operation: Exclude<Operation<Record>, { readonly kind: "rest" }>,
    storage: Storage<Record>,
    code: AuthorizationCode,
    token: TokenId,
  ): Promise<Response<Record>> {
    switch (operation.kind) {
      case "read": {
        const row = await this.#read(storage, code);
        return row === undefined ? Response.missed() : Response.saw(row);
      }
      case "write":
        return (await this.#write(storage, code, operation.row)) ? Response.wrote() : Response.missed();
      case "claim": {
        const receipt = await this.#claim(code, token);
        return receipt === undefined ? Response.missed() : Response.claimed(receipt);
      }
      default: {
        const missing: never = operation;
        return missing;
      }
    }
  }

  async #read<Record>(storage: Storage<Record>, code: AuthorizationCode): Promise<Row<Record> | undefined> {
    const result = await this.#client.query(
      "SELECT client_id, expires_at, used_by FROM authorization_codes WHERE code = $1",
      [code],
    );
    const rows: readonly unknown[] = result.rows;
    const found = rows[0];
    return found === undefined ? undefined : parseRow(storage, found);
  }

  async #write<Record>(storage: Storage<Record>, code: AuthorizationCode, row: Row<Record>): Promise<boolean> {
    const columns = storage.columns(row.record);
    const result = await this.#client.query(
      "UPDATE authorization_codes SET client_id = $2, expires_at = $3, used_by = $4 WHERE code = $1",
      [code, columns.client, columns.deadline, row.kind === "used" ? row.by : null],
    );
    return result.rowCount === 1;
  }

  async #claim(code: AuthorizationCode, token: TokenId): Promise<ClaimReceipt | undefined> {
    const result = await this.#client.query(
      "UPDATE authorization_codes SET used_by = $2 WHERE code = $1 AND used_by IS NULL",
      [code, token],
    );
    return issueReceipt(result.rowCount, code, token);
  }
}

const settled = (answer: Answer, code: AuthorizationCode, token: TokenId): Answer => {
  switch (answer.kind) {
    case "granted": {
      const settlement = settleReceipt(answer.receipt, code, token);
      if (settlement !== "settled") throw new UnearnedSuccess(settlement);
      return answer;
    }
    case "refused":
      return answer;
    case "pending":
      throw new Error("the plugin rested while pending");
    default: {
      const missing: never = answer;
      return missing;
    }
  }
};

const parseDeadline = (value: unknown) => {
  if (value === null) return null;
  if (typeof value !== "string" || !/^(0|[1-9][0-9]*)$/.test(value)) throw new CorruptRow("expires_at");
  const parsed = time(Number(value));
  if (parsed.kind !== "ok") throw new CorruptRow("expires_at");
  return parsed.value;
};

const parseRow = <Record>(storage: Storage<Record>, row: unknown): Row<Record> => {
  if (typeof row !== "object" || row === null || !("client_id" in row && "expires_at" in row && "used_by" in row)) {
    throw new CorruptRow("columns");
  }
  if (typeof row.client_id !== "string") throw new CorruptRow("client_id");
  const client = clientId(row.client_id);
  if (client.kind !== "ok") throw new CorruptRow("client_id");
  const decoded = storage.fromColumns({ client: client.value, deadline: parseDeadline(row.expires_at) });
  if (decoded.kind !== "ok") throw new CorruptRow("expires_at");
  if (row.used_by === null) return Row.unused(decoded.record);
  if (typeof row.used_by !== "string") throw new CorruptRow("used_by");
  const by = tokenId(row.used_by);
  if (by.kind !== "ok") throw new CorruptRow("used_by");
  return Row.used(decoded.record, by.value);
};
