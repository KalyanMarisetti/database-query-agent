import { convertToModelMessages, createUIMessageStreamResponse, stepCountIs, streamText, toUIMessageStream, type UIMessage } from "ai";
import { randomBytes } from "node:crypto";
import { createOllama } from "ollama-ai-provider-v2";
import { dbTools } from "@/lib/db-tools";
import { record } from "@/lib/history";
import { readable } from "@/lib/readable";

const ollama = createOllama({ baseURL: "http://127.0.0.1:11434/api" });

// Signs each approval request, so the browser cannot invent or change an approved query.
const store = globalThis as unknown as { approvalSecret?: string };
const approvalSecret = (store.approvalSecret ??= randomBytes(32).toString("base64"));

const instructions = () => `You answer questions using a clinic database.
Database: clinic. Collection: patients_safe. There is no other data you can read.
Fields: age (number), gender ("female" or "male"), city ("Hyderabad", "Vijayawada", "Guntur", "Vizag"), department ("General", "Cardiology", "Dental", "Orthopedics"), visitDate (date), billAmount (number).
Today is ${new Date().toLocaleDateString("en-CA")}. In queries write dates as {"$date": "YYYY-MM-DDT00:00:00Z"}.
Names, phone numbers, ids and addresses are private and do not exist for you. If asked for them, say so without using a tool.
The "pipeline" of aggregate is a JSON array of stages, never a string. Example: [{"$match": {"city": "Guntur"}}, {"$group": {"_id": "$department", "total": {"$sum": "$billAmount"}}}, {"$sort": {"total": -1}}]. Sort order is the number -1 or 1, never text. Keep pipelines this simple.
Always use a tool to get numbers, and report only numbers that appear in a tool result. If a query failed or returned nothing, say that. Never guess a number. If a tool call is rejected for its format, correct it and try again. If the user does not approve a tool call, do not try it again. Say only that you did not run the query because the user did not approve it. Do not guess other reasons.
Answer in short, simple English.`;

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();
  const tools = await dbTools();

  // Set when the user presses Deny. The model then gets no tools, so it cannot ask again.
  let userDenied = false;

  // History: a new question, or the user's answer to an approval card.
  const question = messages.findLast((m) => m.role === "user");
  const questionId = question?.id ?? "unknown";
  const last = messages.at(-1);
  if (last?.role === "user") {
    await record({ questionId, type: "asked", text: last.parts.map((p) => (p.type === "text" ? p.text : "")).join("") });
  } else {
    for (const part of last?.parts ?? []) {
      if (part.type === "dynamic-tool" && part.state === "approval-responded" && !part.approval.approved) {
        userDenied = true;
        await record({ questionId, type: "denied", tool: part.toolName, input: part.input });
      }
    }
  }

  const result = streamText({
    model: ollama(process.env.OLLAMA_MODEL!),
    instructions: userDenied
      ? "The user did not approve the database query, so it did not run. Reply with one short, simple sentence that says this. Do not give numbers, guess reasons, or offer to run it."
      : instructions(),
    messages: await convertToModelMessages(messages, { tools }),
    tools,
    activeTools: userDenied ? [] : undefined,
    // Nothing runs until the user presses Approve.
    toolApproval: async ({ toolCall }) => {
      // A badly written query goes back to the model. The user is not asked to approve it.
      const { pipeline } = toolCall.input as { pipeline?: unknown };
      if (toolCall.toolName === "aggregate" && !Array.isArray(pipeline)) {
        await record({ questionId, type: "sent-back", tool: toolCall.toolName, input: toolCall.input });
        return { type: "denied", reason: "Wrong format: pipeline must be a JSON array, not a string. Correct it and call the tool again." };
      }
      return "user-approval";
    },
    experimental_toolApprovalSecret: approvalSecret,
    stopWhen: stepCountIs(5),
    // Called only for queries that really ran, so the history cannot be faked from the browser.
    onToolExecutionEnd: async ({ toolCall, toolOutput }) => {
      const failed = toolOutput.type === "tool-error";
      await record({
        questionId,
        type: failed ? "failed" : "ran",
        tool: toolCall.toolName,
        input: toolCall.input,
        output: failed ? String(toolOutput.error) : readable(toolOutput.output),
      });
    },
    onStepEnd: async ({ text, finishReason }) => {
      if (finishReason !== "tool-calls" && text) await record({ questionId, type: "answer", text });
    },
    providerOptions: { ollama: { think: false, options: { num_ctx: 16384 } } },
  });
  return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream, tools }) });
}
