// Runs the conformance suite over node:sqlite, which stands in for the storage of a Durable Object.
import { conform } from "../../plugins/typescript/contract/conformance.ts";
import { database } from "../test/database.ts";
import { subjectOn } from "../verification/subject.ts";
import { createSchema } from "../worker/plugins/store.ts";

const sql = database();
createSchema(sql);
const report = await conform(subjectOn(sql));
for (const item of report.items) console.log(`${item.name} ${item.violated}/${item.runs}`);
