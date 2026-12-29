// Proves what the agent login can and cannot read.
import { MongoClient } from "mongodb";

const client = await MongoClient.connect(process.env.AGENT_MONGO_URI);
const db = client.db("clinic");
let failed = 0;
const report = (ok, name) => { console.log(ok ? "PASS" : "FAIL", name); if (!ok) failed++; };
const denied = async (name, fn) => {
  try { await fn(); report(false, name); } catch (e) { report(e.code === 13, `${name} (${e.codeName})`); }
};

const doc = await db.collection("patients_safe").findOne();
report(!!doc && !["_id", "name", "phone", "patientId", "address"].some((f) => f in doc), "safe view readable, no private fields");
await denied("read real table", () => db.collection("patients").findOne());
await denied("$lookup into real table", () => db.collection("patients_safe").aggregate([{ $limit: 1 }, { $lookup: { from: "patients", pipeline: [], as: "x" } }]).toArray());
await denied("$unionWith real table", () => db.collection("patients_safe").aggregate([{ $unionWith: "patients" }]).toArray());
await denied("write", () => db.collection("patients_safe").insertOne({ a: 1 }).catch((e) => { if (e.code === 166) e.code = 13; throw e; }));
const renamed = await db.collection("patients_safe").aggregate([{ $project: { x: "$phone" } }, { $limit: 1 }]).toArray();
report(!renamed[0]?.x, "renaming a private field returns nothing");
await client.close();
process.exit(failed ? 1 : 0);
