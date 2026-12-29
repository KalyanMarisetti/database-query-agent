"use client";

import { AssistantRuntimeProvider, type ToolCallMessagePartComponent } from "@assistant-ui/react";
import { useChatRuntime } from "@assistant-ui/react-ai-sdk";
import type { PropsWithChildren } from "react";
import { lastAssistantMessageIsCompleteWithApprovalResponses } from "ai";
import Link from "next/link";
import { readable } from "@/lib/readable";
import { ToolFallback } from "@/components/assistant-ui/elements/tool-fallback.aui";
import { Thread } from "@/components/assistant-ui/elements/thread.aui";

// Tool calls are never folded away: the query and the database reply stay visible.
function OpenToolGroup({ children }: PropsWithChildren) {
  return <div className="flex flex-col gap-2">{children}</div>;
}

const QueryCard: ToolCallMessagePartComponent = (props) => <ToolFallback {...props} result={readable(props.result)} />;

export default function Home() {
  const runtime = useChatRuntime({
    // Continue the answer as soon as the user has pressed Approve or Deny.
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
  return (
    <AssistantRuntimeProvider runtime={runtime}>
      <main className="relative h-dvh">
        <Link href="/history" className="bg-background absolute top-3 right-4 z-10 rounded-md border px-3 py-1.5 text-sm">
          History
        </Link>
        <Thread components={{ ToolGroup: OpenToolGroup, ToolFallback: QueryCard }} />
      </main>
    </AssistantRuntimeProvider>
  );
}
