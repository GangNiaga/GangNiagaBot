import {
  UseAgentUpdate,
  useAgent,
  useCopilotKit,
} from "@copilotkit/react-core/v2";
import { createFileRoute } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { DesktopPetOverlay } from "@/components/desktop/desktop-pet-overlay";
import { PageShell } from "@/components/layout/page-shell";
import { useBotThread } from "@/lib/copilot/bot-thread";
import { newId } from "@/lib/new-id";

export const Route = createFileRoute("/_authed/_app/desktop-pet")({
  component: DesktopPetRoute,
});

function DesktopPetRoute() {
  const { copilotkit } = useCopilotKit();
  const [activeAgentId, setActiveAgentId] = useState("general-assistant");
  const { threadId } = useBotThread(activeAgentId);
  const { agent } = useAgent({
    agentId: activeAgentId,
    runtimeAgentId: activeAgentId,
    threadId: threadId ?? "",
    updates: [UseAgentUpdate.OnMessagesChanged],
  });

  const agentRef = useRef(agent);
  agentRef.current = agent;
  const copilotkitRef = useRef(copilotkit);
  copilotkitRef.current = copilotkit;
  const threadIdRef = useRef(threadId);
  threadIdRef.current = threadId;
  const activeAgentIdRef = useRef(activeAgentId);
  activeAgentIdRef.current = activeAgentId;

  /**
   * Send an explicit quick-chat message to the authorized Bot through the same
   * CopilotKit send path the normal chat uses (`agent.addMessage` then
   * `copilotkit.runAgent`). The draft is only cleared on a successful send, so
   * a rejection leaves the text in the box (retryable), and the `sending` guard
   * in the overlay prevents overlapping sends.
   */
  async function onSendAuthorizedChat(
    agentId: string,
    text: string,
  ): Promise<void> {
    const a = agentRef.current;
    const c = copilotkitRef.current;
    if (
      !threadIdRef.current ||
      !a ||
      !c ||
      agentId !== activeAgentIdRef.current
    ) {
      throw new Error(
        "Bot conversation is not ready yet. Please try again in a moment.",
      );
    }
    a.addMessage({
      content: text,
      id: newId(),
      role: "user",
    });
    await c.runAgent({ agent: a });
  }

  return (
    <PageShell
      title="Desktop Pet Companion"
      description="Opt-in Desktop Pet companion (native window in Tauri; browser preview in web) bound to authorized Bot status, idle-only roaming, reduced motion, and explicit quick chat."
    >
      <DesktopPetOverlay
        onSendAuthorizedChat={onSendAuthorizedChat}
        onActiveAgentChange={(id) => {
          if (id) setActiveAgentId(id);
        }}
      />
    </PageShell>
  );
}
