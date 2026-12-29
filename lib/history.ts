// Audit log: one row per thing that happened, written by the server. Rows are only ever added.
import { MongoClient } from "mongodb";

export type AuditEvent = {
  questionId: string;
  at: Date;
  type: "asked" | "ran" | "failed" | "denied" | "sent-back" | "answer";
  text?: string;
  tool?: string;
  input?: unknown;
  output?: unknown;
};

const store = globalThis as unknown as { auditClient?: MongoClient };

function auditLog() {
  store.auditClient ??= new MongoClient(process.env.APP_MONGO_URI!);
  return store.auditClient.db("clinic_app").collection<AuditEvent>("audit_log");
}

// A failed log write is reported in the server output and does not stop the chat.
export async function record(event: Omit<AuditEvent, "at">) {
  try {
    await auditLog().insertOne({ ...event, at: new Date() });
  } catch (error) {
    console.error("Could not write history", error);
  }
}

export async function recentQuestions(limit = 50) {
  const asked = await auditLog().find({ type: "asked" }).sort({ at: -1 }).limit(limit).toArray();
  const events = await auditLog()
    .find({ questionId: { $in: asked.map((q) => q.questionId) }, type: { $ne: "asked" } })
    .sort({ at: 1 })
    .toArray();
  return asked.map((question) => ({ question, events: events.filter((e) => e.questionId === question.questionId) }));
}
