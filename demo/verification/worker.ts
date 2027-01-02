import { conform } from "../../plugins/typescript/contract/index.ts";
import { codeStorage } from "../worker/app/provider/code-storage.ts";
import { Stored } from "../worker/plugins/durable-object.ts";
import { createSchema } from "../worker/plugins/store.ts";
import { subjectOn } from "./subject.ts";

export class Verification extends Stored {
  override async fetch(): Promise<Response> {
    createSchema(this.sql);
    const report = await conform(subjectOn(this.sql));
    if (report.kind === "err") return Response.json(report.error, { status: 500 });
    return Response.json({ plugin: codeStorage.name, report: report.value });
  }
}

type Env = {
  readonly VERIFICATION: DurableObjectNamespace;
};

export default {
  fetch: (request: Request, env: Env): Promise<Response> =>
    env.VERIFICATION.get(env.VERIFICATION.idFromName("verification")).fetch(request),
};
