// The read tools of the ready-made MongoDB MCP server, logged in as the limited agent user.
import { createMCPClient } from "@ai-sdk/mcp";
import { StdioMCPTransport } from "@ai-sdk/mcp/mcp-stdio";
import path from "node:path";

export const READ_TOOLS = ["find", "aggregate", "count"] as const;

async function connect() {
  const client = await createMCPClient({
    transport: new StdioMCPTransport({
      command: path.join(process.cwd(), "node_modules/.bin/mongodb-mcp-server"),
      env: {
        PATH: process.env.PATH!,
        HOME: process.env.HOME!,
        MDB_MCP_CONNECTION_STRING: process.env.AGENT_MONGO_URI!,
        MDB_MCP_READ_ONLY: "true",
        MDB_MCP_TELEMETRY: "disabled",
        MDB_MCP_LOGGERS: "stderr",
      },
      stderr: "ignore",
    }),
  });
  const all = await client.tools();
  return Object.fromEntries(READ_TOOLS.map((name) => [name, failLoudly(all[name])]));
}

// MCP reports a failed query as a normal result. Throw instead, so the screen shows "failed".
function failLoudly<T extends { execute: (...args: never[]) => unknown }>(tool: T): T {
  const run = tool.execute;
  const execute = async (...args: Parameters<T["execute"]>) => {
    const output = (await run(...args)) as { isError?: boolean; content?: { text?: string }[] };
    if (output?.isError) throw new Error(output.content?.map((part) => part.text).join("\n") || "Query failed");
    return output;
  };
  return { ...tool, execute };
}

// One MCP server process for the whole app, kept across dev reloads.
const store = globalThis as unknown as { dbTools?: ReturnType<typeof connect> };

export function dbTools() {
  store.dbTools ??= connect().catch((error) => {
    store.dbTools = undefined;
    throw error;
  });
  return store.dbTools;
}
