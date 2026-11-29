import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { ConversationApprovals } from "@/components/approvals/inline-approval";
import { ChannelChat } from "@/components/channels/channel-chat";
import { stashFirstMessage } from "@/components/channels/transcript-messages";
import { Button } from "@/components/ui/button";
import { currentUserQueryOptions } from "@/lib/auth/queries";
import { createChannelMutationOptions } from "@/lib/channels/mutations";
import { channelKeys, channelQueryOptions } from "@/lib/channels/queries";
import { ActiveBotProvider } from "@/lib/copilot/active-bot";
import { readThreadMessages } from "@/lib/copilot/thread-messages";
import { messageText } from "@/lib/voice/agent-bridge";
import {
  sideChatKey,
  sideChatOpening,
  validSideChannel,
} from "./side-chat-state";

type SideChatProps = {
  agentId?: string;
  parentChannelId?: string;
  instanceId?: string;
};

export function StudioSideChat({
  agentId,
  parentChannelId,
  instanceId = "primary",
}: SideChatProps) {
  const user = useQuery(currentUserQueryOptions());
  const parent = useQuery({
    ...channelQueryOptions(parentChannelId ?? ""),
    enabled: Boolean(parentChannelId),
  });

  if (user.isError || (parentChannelId && parent.isError)) {
    return (
      <div className="p-4" role="alert">
        Couldn't open the side chat.{" "}
        <Button
          variant="link"
          onClick={() =>
            void (user.isError ? user.refetch() : parent.refetch())
          }
        >
          Retry
        </Button>
      </div>
    );
  }
  if (user.isPending || (parentChannelId && parent.isPending)) {
    return (
      <p role="status" className="p-4">
        Loading side chat…
      </p>
    );
  }
  if (
    !user.data ||
    !agentId ||
    (parentChannelId &&
      (parent.data?.agentIds.length !== 1 ||
        parent.data.agentIds[0] !== agentId))
  ) {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        Select a Bot and a matching conversation to open a side chat.
      </p>
    );
  }

  const scope = sideChatKey(user.data.id, agentId, parentChannelId, instanceId);
  return (
    <SideConversation
      key={scope}
      scope={scope}
      agentId={agentId}
      parentId={parentChannelId}
      parentThreadId={parent.data?.threadId}
    />
  );
}

function SideConversation({
  scope,
  agentId,
  parentId,
  parentThreadId,
}: {
  scope: string;
  agentId: string;
  parentId?: string;
  parentThreadId?: string;
}) {
  const client = useQueryClient();
  const mapping = ["studio-side-chat", scope];
  const { data: sideId } = useQuery<string | null>({
    queryKey: mapping,
    queryFn: () => null,
    enabled: false,
    initialData: () => {
      try {
        const id = sessionStorage.getItem(scope);
        // A corrupt browser hint must never become a URL path.
        return id && /^[\w-]{1,128}$/.test(id) && id !== parentId ? id : null;
      } catch {
        return null;
      }
    },
  });
  const side = useQuery({
    ...channelQueryOptions(sideId ?? ""),
    enabled: Boolean(sideId),
  });
  function remember(id: string | null) {
    client.setQueryData(mapping, id);
    try {
      if (id) sessionStorage.setItem(scope, id);
      else sessionStorage.removeItem(scope);
    } catch {
      // The query cache still remembers the pane until this page is closed.
    }
  }
  const mutationKey = ["create-studio-side-chat", scope];
  const create = useMutation({
    ...createChannelMutationOptions(client),
    mutationKey,
  });
  const creating = useIsMutating({ mutationKey }) > 0;
  const [question, setQuestion] = useState("");
  const [excerpt, setExcerpt] = useState("");
  const [notice, setNotice] = useState("");
  const [loadingContext, setLoadingContext] = useState(false);

  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function addContext() {
    if (!parentThreadId) return;
    setLoadingContext(true);
    setNotice("");
    try {
      const history = await readThreadMessages(parentThreadId, agentId);
      if (!mounted.current) return;
      const recent = history.messages
        .filter(
          (message) => message.role === "user" || message.role === "assistant",
        )
        .map(messageText)
        .filter((text) => text.trim())
        .at(-1);
      if (recent) setExcerpt(recent.slice(0, 4000));
      else
        setNotice(
          history.availability === "ready"
            ? "No saved text in the main chat yet."
            : "Couldn't read the main chat. You can still ask your question.",
        );
    } finally {
      if (mounted.current) setLoadingContext(false);
    }
  }
  async function submit() {
    if (client.isMutating({ mutationKey }) || !question.trim()) return;

    setNotice("");
    try {
      const created = await create.mutateAsync([agentId]);
      if (!validSideChannel(created, agentId, parentId, parentThreadId))
        throw new Error("Couldn't create a separate side conversation.");
      client.setQueryData(channelKeys.detail(created.id), created);
      stashFirstMessage(created.id, sideChatOpening(question, excerpt));
      remember(created.id);
    } catch (error) {
      if (mounted.current)
        setNotice(
          error instanceof Error
            ? error.message
            : "Couldn't start the side chat. Try again.",
        );
    }
  }

  if (sideId) {
    if (side.isPending)
      return (
        <p role="status" className="p-4">
          Opening side chat…
        </p>
      );
    if (
      side.isError ||
      !side.data ||
      !validSideChannel(side.data, agentId, parentId, parentThreadId)
    ) {
      return (
        <div className="space-y-2 p-4">
          <p role="alert">Couldn't reopen this side chat.</p>
          <Button onClick={() => void side.refetch()}>Retry</Button>{" "}
          <Button variant="outline" onClick={() => remember(null)}>
            Start another side chat
          </Button>
        </div>
      );
    }
    return (
      <div className="flex h-full min-h-0 flex-col">
        <header className="flex items-center justify-between gap-2 border-b px-3 py-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            Side chat
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setQuestion("");
              setNotice("");
              remember(null);
            }}
          >
            New side chat
          </Button>
        </header>
        <ConversationApprovals threadId={side.data.threadId} />
        <div className="min-h-0 flex-1">
          <ActiveBotProvider>
            <ChannelChat
              key={side.data.id}
              channel={side.data}
              runtimeAgentId={agentId}
            />
          </ActiveBotProvider>
        </div>
      </div>
    );
  }

  return (
    <form
      className="mx-auto flex w-full max-w-lg flex-col gap-3 p-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="flex flex-col gap-2 text-sm font-medium">
        Side question
        <textarea
          className="min-h-24 rounded-lg border border-input bg-background p-3 font-normal"
          required
          maxLength={12000}
          disabled={creating}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="Ask a follow-up without interrupting the main chat…"
        />
      </label>
      {parentThreadId && !excerpt && (
        <Button
          type="button"
          className="self-start"
          variant="outline"
          onClick={() => void addContext()}
          disabled={loadingContext || creating}
        >
          {loadingContext
            ? "Reading main chat…"
            : "Quote latest main-chat message"}
        </Button>
      )}
      {excerpt && (
        <div className="flex flex-col gap-1 text-sm">
          <label>
            Quoted context
            <textarea
              className="min-h-16 rounded-lg border border-input bg-background p-2"
              maxLength={4000}
              disabled={creating}
              value={excerpt}
              onChange={(event) => setExcerpt(event.target.value)}
            />
          </label>
          <Button
            className="self-start"
            type="button"
            variant="ghost"
            disabled={creating}
            onClick={() => setExcerpt("")}
          >
            Remove quote
          </Button>
        </div>
      )}
      {notice && (
        <p role="alert" className="text-sm">
          {notice}
        </p>
      )}
      <Button
        className="self-end"
        type="submit"
        disabled={!question.trim() || creating || loadingContext}
      >
        {creating ? "Opening…" : "Send side question"}
      </Button>
    </form>
  );
}
