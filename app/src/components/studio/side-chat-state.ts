import type { AgentChannel } from "@/lib/channels/queries";

export function sideChatKey(
  user: string,
  agent: string,
  parent: string | undefined,
  instance: string,
): string {
  return (
    "gangniaga.studio.side:" +
    JSON.stringify([user, agent, parent ?? null, instance])
  );
}

export function validSideChannel(
  channel: Pick<AgentChannel, "id" | "threadId" | "agentIds">,
  agent: string,
  parentId?: string,
  parentThreadId?: string,
): boolean {
  return (
    channel.id !== parentId &&
    channel.threadId !== parentThreadId &&
    channel.agentIds.length === 1 &&
    channel.agentIds[0] === agent
  );
}

export function sideChatOpening(question: string, excerpt: string): string {
  return excerpt.trim()
    ? `From the main chat:\n\n${excerpt.trim()}\n\nSide question:\n${question.trim()}`
    : question.trim();
}
