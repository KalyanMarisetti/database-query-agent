// A query the database tool rejects must raise an error, not look like a normal result.
import { dbTools } from "../lib/db-tools.ts";

const tools = await dbTools();
let ok = false;
try {
  await tools.aggregate.execute({ connectionId: "preconfigured", database: "clinic", collection: "patients_safe", pipeline: "not an array" }, { toolCallId: "t", messages: [] });
} catch (e) {
  ok = /expected array/.test(e.message);
}
console.log(ok ? "PASS" : "FAIL", "a bad query raises an error");
process.exit(ok ? 0 : 1);
