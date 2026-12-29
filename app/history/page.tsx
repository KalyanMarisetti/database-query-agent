import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { recentQuestions, type AuditEvent } from "@/lib/history";

export const metadata = { title: "History · Database Query Agent" };

const labels = {
  ran: ["Approved and ran", "bg-green-100 text-green-800"],
  failed: ["Approved, query failed", "bg-red-100 text-red-800"],
  denied: ["Denied by you", "bg-amber-100 text-amber-800"],
  "sent-back": ["Sent back: wrong format", "bg-zinc-100 text-zinc-700"],
} as const;

function QueryRow({ event }: { event: AuditEvent }) {
  const [label, color] = labels[event.type as keyof typeof labels];
  return (
    <div className="mt-3">
      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${color}`}>{label}</span>
      <span className="text-muted-foreground ml-2 text-xs">{event.tool}</span>
      <details className="mt-1 text-xs">
        <summary className="text-muted-foreground cursor-pointer">query{event.output === undefined ? "" : " and database reply"}</summary>
        <pre className="bg-muted mt-1 rounded-md p-2 break-words whitespace-pre-wrap">{JSON.stringify(event.input)}</pre>
        {event.output !== undefined && (
          <pre className="bg-muted mt-1 max-h-64 overflow-auto rounded-md p-2 whitespace-pre-wrap">
            {typeof event.output === "string" ? event.output : JSON.stringify(event.output, null, 2)}
          </pre>
        )}
      </details>
    </div>
  );
}

async function History() {
  await connection(); // read the database on every visit, not at build time
  const items = await recentQuestions();
  const count = (type: AuditEvent["type"]) => items.flatMap((i) => i.events).filter((e) => e.type === type).length;
  const totals = [["Questions", items.length], ["Queries run", count("ran")], ["Denied", count("denied")], ["Failed", count("failed")]];

  return (
    <>
      <div className="mb-6 grid grid-cols-4 gap-3">
        {totals.map(([name, value]) => (
          <div key={name} className="rounded-lg border p-3 text-center">
            <div className="text-2xl font-semibold">{value}</div>
            <div className="text-muted-foreground text-xs">{name}</div>
          </div>
        ))}
      </div>
      {items.length === 0 && <p className="text-muted-foreground">No questions yet.</p>}
      {items.map(({ question, events }) => {
        const queries = events.filter((e) => e.type !== "answer");
        const answer = events.findLast((e) => e.type === "answer");
        return (
          <article key={question.questionId} className="mb-4 rounded-lg border p-4">
            <time className="text-muted-foreground text-xs">{question.at.toLocaleString("en-IN")}</time>
            <h2 className="font-medium">{question.text}</h2>
            {queries.map((event, index) => (
              <QueryRow key={index} event={event} />
            ))}
            {answer && <p className="mt-3 text-sm whitespace-pre-wrap">{answer.text}</p>}
            {queries.length === 0 && <p className="text-muted-foreground mt-2 text-xs">{answer ? "No database query was used." : "No result recorded."}</p>}
            {queries.length > 0 && !answer && <p className="text-muted-foreground mt-2 text-xs">No final answer recorded.</p>}
          </article>
        );
      })}
    </>
  );
}

export default function HistoryPage() {
  return (
    <main className="mx-auto w-full max-w-3xl p-4">
      <header className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">History</h1>
        <Link href="/" className="rounded-md border px-3 py-1.5 text-sm">Back to chat</Link>
      </header>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <History />
      </Suspense>
    </main>
  );
}
