// One question through: model -> MongoDB MCP server -> safe view.
import { createMCPClient } from "@ai-sdk/mcp";
import { StdioMCPTransport } from "@ai-sdk/mcp/mcp-stdio";
import { generateText, stepCountIs } from "ai";
import { MongoClient } from "mongodb";
import { createOllama } from "ollama-ai-provider-v2";

const db = await MongoClient.connect(process.env.AGENT_MONGO_URI);
const expected = await db.db("clinic").collection("patients_safe").countDocuments({ department: "Dental" });
await db.close();

const mcp = await createMCPClient({
  transport: new StdioMCPTransport({
    command: "node_modules/.bin/mongodb-mcp-server",
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      MDB_MCP_CONNECTION_STRING: process.env.AGENT_MONGO_URI,
      MDB_MCP_READ_ONLY: "true",
      MDB_MCP_TELEMETRY: "disabled",
      MDB_MCP_LOGGERS: "stderr",
    },
    stderr: "ignore",
  }),
});
try {
  const all = await mcp.tools();
  const tools = Object.fromEntries(["find", "aggregate", "count", "collection-schema"].map((n) => [n, all[n]]));
  const ollama = createOllama({ baseURL: "http://127.0.0.1:11434/api" });
  const started = Date.now();
  const result = await generateText({
    model: ollama(process.env.OLLAMA_MODEL),
    instructions: "You answer questions using the database. Database: clinic. Collection: patients_safe. Fields: age, gender, city, department, visitDate, billAmount. Use a tool to get real numbers.",
    prompt: "How many patient records are in the Dental department?",
    tools,
    stopWhen: stepCountIs(5),
    providerOptions: { ollama: { think: false, options: { num_ctx: 16384 } } },
  });
  const calls = result.steps.flatMap((s) => s.toolCalls.map((c) => `${c.toolName} ${JSON.stringify(c.input)}`));
  console.log("tools available:", Object.keys(all).length, "| tools given:", Object.keys(tools).length);
  console.log("calls:", calls);
  console.log("answer:", result.text.trim());
  console.log("expected:", expected, "| seconds:", Math.round((Date.now() - started) / 1000));
  const ok = calls.length > 0 && new RegExp(`\\b${expected}\\b`).test(result.text);
  console.log(ok ? "PASS" : "FAIL", "model used a tool and gave the correct count");
  process.exitCode = ok ? 0 : 1;
} finally {
  await mcp.close();
}
