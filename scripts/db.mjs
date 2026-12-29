// Project MongoDB on 127.0.0.1:27117 with login required. Data stays in .data/db.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { MongoBinary } from "mongodb-memory-server";

mkdirSync(".data/db", { recursive: true });
const bin = await MongoBinary.getPath();
const db = spawn(bin, ["--auth", "--bind_ip", "127.0.0.1", "--port", "27117", "--dbpath", ".data/db", "--quiet"], {
  stdio: ["ignore", "ignore", "inherit"],
});
console.log("MongoDB on 127.0.0.1:27117 (Ctrl+C to stop)");
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => db.kill(s));
db.on("exit", (code) => process.exit(code ?? 0));
