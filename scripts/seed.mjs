// Fake patients, the safe view and two limited logins. Writes passwords to .env.local.
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { MongoClient } from "mongodb";

const env = existsSync(".env.local") ? readFileSync(".env.local", "utf8") : "";
const saved = (k) => env.match(new RegExp(`^${k}=(.*)$`, "m"))?.[1];
const adminPass = saved("MONGO_ADMIN_PASSWORD") ?? randomBytes(18).toString("hex");
const readerPass = randomBytes(18).toString("hex");
const appPass = randomBytes(18).toString("hex");
const url = (u, p, db) => `mongodb://${u}:${p}@127.0.0.1:27117/${db}?authSource=admin&directConnection=true`;

// First run only: MongoDB lets a local connection create the first user.
if (!saved("MONGO_ADMIN_PASSWORD")) {
  writeFileSync(".env.local", `MONGO_ADMIN_PASSWORD=${adminPass}\n`, { mode: 0o600 });
  const first = await MongoClient.connect("mongodb://127.0.0.1:27117/?directConnection=true");
  await first.db("admin").command({ createUser: "admin", pwd: adminPass, roles: ["root"] });
  await first.close();
}

const client = await MongoClient.connect(url("admin", adminPass, "admin"));
const clinic = client.db("clinic");
await clinic.dropDatabase();

let seed = 42; // fixed seed, so the data is the same every time
const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
const pick = (list) => list[rand(list.length)];
const today = Date.UTC(2026, 11, 29);
const patients = Array.from({ length: 300 }, (_, i) => ({
  patientId: `FAKE-${1000 + i}`,
  name: `Test Patient ${i + 1}`,
  phone: `000-000-${String(i).padStart(4, "0")}`,
  address: `${1 + rand(200)} Sample Street`,
  age: 1 + rand(90),
  gender: pick(["female", "male"]),
  city: pick(["Hyderabad", "Vijayawada", "Guntur", "Vizag"]),
  department: pick(["General", "Cardiology", "Dental", "Orthopedics"]),
  visitDate: new Date(today - rand(180) * 86400000),
  billAmount: 200 + rand(4800),
}));
await clinic.collection("patients").insertMany(patients);

// Lock 1: an allow list of fields. Anything not listed never leaves the database.
const safe = ["age", "gender", "city", "department", "visitDate", "billAmount"];
await clinic.createCollection("patients_safe", {
  viewOn: "patients",
  pipeline: [{ $project: { _id: 0, ...Object.fromEntries(safe.map((f) => [f, 1])) } }],
});

const admin = client.db("admin");
for (const cmd of [{ dropUser: "agent_reader" }, { dropUser: "app_writer" }, { dropRole: "safeReader" }]) {
  await admin.command(cmd).catch((e) => { if (![11, 31].includes(e.code)) throw e; });
}
await admin.command({
  createRole: "safeReader",
  privileges: [{ resource: { db: "clinic", collection: "patients_safe" }, actions: ["find"] }],
  roles: [],
});
await admin.command({ createUser: "agent_reader", pwd: readerPass, roles: ["safeReader"] });
await admin.command({ createUser: "app_writer", pwd: appPass, roles: [{ role: "readWrite", db: "clinic_app" }] });

writeFileSync(".env.local", [
  `MONGO_ADMIN_PASSWORD=${adminPass}`,
  `AGENT_MONGO_URI=${url("agent_reader", readerPass, "clinic")}`,
  `APP_MONGO_URI=${url("app_writer", appPass, "clinic_app")}`,
  `OLLAMA_MODEL=qwen3.5:9b-q4_K_M`,
  "",
].join("\n"), { mode: 0o600 });
console.log(`Seeded ${patients.length} fake patients, view patients_safe, 2 limited users.`);
await client.close();
