import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ConversationApprovals } from "@/components/approvals/inline-approval";
import { ChannelChat } from "@/components/channels/channel-chat";
import {
  Composer,
  type ComposerDraft,
  toAgentOptions,
} from "@/components/channels/composer";
import { stashFirstMessage } from "@/components/channels/transcript-messages";
import { BrandLockup } from "@/components/edition/gangniaga-brand";
import { SidebarToggle } from "@/components/layout/sidebar-toggle";
import { StarterSuggestions } from "@/components/starter-tour/starter-suggestions";
import { defaultAgentProfile } from "@/lib/agents/default-agent";
import { agentListQueryOptions } from "@/lib/agents/queries";
import { createChannelMutationOptions } from "@/lib/channels/mutations";
import {
  channelKeys,
  channelListQueryOptions,
  channelQueryOptions,
} from "@/lib/channels/queries";
import { routeMessage } from "@/lib/channels/route";
import { pluginsPageQueryOptions } from "@/lib/plugins/queries";
import { useSkillCommands } from "@/lib/plugins/skill-commands";
import { cn } from "@/lib/utils";
import { StudioStage, type StudioTab } from "./studio-stage";

export type StudioCanvasProps = {
  agentId?: string;
  channelId?: string;
  tab?: StudioTab;
  onSearchChange?: (patch: {
    agent?: string;
    channel?: string;
    tab?: StudioTab;
  }) => void;
};

const MIN_SPLIT_PCT = 25;
const MAX_SPLIT_PCT = 65;

export function StudioCanvas({
  agentId: urlAgentId,
  channelId: urlChannelId,
  tab,
  onSearchChange,
}: StudioCanvasProps = {}) {
  const queryClient = useQueryClient();
  const [selectedAgentId, setSelectedAgentId] = useState<string | undefined>(
    urlAgentId,
  );
  const [selectedChannelId, setSelectedChannelId] = useState<
    string | undefined
  >(urlChannelId);
  const [startError, setStartError] = useState<string | null>(null);
  const [leftWidthPct, setLeftWidthPct] = useState<number>(40);
  const [chatCollapsed, setChatCollapsed] = useState(false);
  const [draggingSplit, setDraggingSplit] = useState(false);

  useEffect(() => {
    setSelectedAgentId(urlAgentId);
  }, [urlAgentId]);

  useEffect(() => {
    setSelectedChannelId(urlChannelId);
  }, [urlChannelId]);

  useEffect(() => {
    if (!draggingSplit) return;
    const handleMove = (e: MouseEvent) => {
      const vw = window.innerWidth || 1280;
      const pct = Math.min(
        MAX_SPLIT_PCT,
        Math.max(MIN_SPLIT_PCT, Math.round((e.clientX / vw) * 100)),
      );
      setLeftWidthPct(pct);
    };
    const handleUp = () => setDraggingSplit(false);
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
    return () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
    };
  }, [draggingSplit]);

  const agentsQuery = useQuery(agentListQueryOptions());
  const channelsQuery = useInfiniteQuery(channelListQueryOptions());
  const pluginsQuery = useQuery(pluginsPageQueryOptions());
  const channelDetail = useQuery({
    ...channelQueryOptions(selectedChannelId ?? ""),
    enabled: Boolean(selectedChannelId),
  });
  const createChannel = useMutation(createChannelMutationOptions(queryClient));

  const agents = agentsQuery.data ?? [];
  const defaultAgent = defaultAgentProfile(
    agents,
    agents.find((agent) => agent.visibility === "public"),
  );
  const effectiveAgentId =
    channelDetail.data?.agentIds.length === 1
      ? channelDetail.data.agentIds[0]
      : (selectedAgentId ?? defaultAgent?.id);
  const activeAgent = agents.find((agent) => agent.id === effectiveAgentId);
  const skillCommands = useSkillCommands(effectiveAgentId ?? "");

  const singleBotChannels = useMemo(
    () =>
      (channelsQuery.data ?? []).filter(
        (channel) => channel.agentIds.length === 1,
      ),
    [channelsQuery.data],
  );

  const visibleChannels = useMemo(() => {
    if (!effectiveAgentId) return singleBotChannels;
    return singleBotChannels.filter(
      (channel) => channel.agentIds[0] === effectiveAgentId,
    );
  }, [effectiveAgentId, singleBotChannels]);

  let liveBadge = "Loading…";
  let badgeHealthy = false;
  let badgeUnavailable = false;
  if (pluginsQuery.isPending || agentsQuery.isPending) {
    liveBadge = "Loading…";
  } else if (pluginsQuery.isError && agentsQuery.isError) {
    liveBadge = "Unavailable";
    badgeUnavailable = true;
  } else {
    const servers = pluginsQuery.data?.servers.length ?? 0;
    const tools = (pluginsQuery.data?.servers ?? []).reduce(
      (acc, srv) => acc + srv.tools.length,
      0,
    );
    const bots = agents.length;
    const parts: string[] = [];
    parts.push(
      pluginsQuery.isError
        ? "Plugins unavailable"
        : `${servers} MCP • ${tools} Tools`,
    );
    parts.push(agentsQuery.isError ? "Bots unavailable" : `${bots} Bots`);
    liveBadge = parts.join(" • ");
    badgeHealthy = !pluginsQuery.isError && !agentsQuery.isError;
  }

  const updateSelection = (next: { agent?: string; channel?: string }) => {
    setSelectedAgentId(next.agent);
    setSelectedChannelId(next.channel);
    setStartError(null);
    onSearchChange?.(next);
  };

  const startConversation = async (draft: ComposerDraft) => {
    const targetAgentId = draft.agentId ?? effectiveAgentId;
    if (!targetAgentId) {
      setStartError("Select a Bot before sending a message.");
      return;
    }
    setStartError(null);
    try {
      void routeMessage(draft.text, targetAgentId).catch(() => undefined);
      const created = await createChannel.mutateAsync([targetAgentId]);
      queryClient.setQueryData(channelKeys.detail(created.id), created);
      stashFirstMessage(created.id, draft.text);
      updateSelection({ agent: targetAgentId, channel: created.id });
    } catch (caught) {
      setStartError(
        caught instanceof Error
          ? caught.message
          : "Couldn't start this Studio conversation. Try again.",
      );
      throw caught;
    }
  };

  return (
    <div className="flex h-full w-full flex-col md:flex-row overflow-hidden bg-background text-foreground">
      {/* ===================================================================
       * LEFT PANE (Resizable 25%-65%): Real Bot Chat & Approvals
       * =================================================================== */}
      {!chatCollapsed && (
        <div
          style={{ width: `${leftWidthPct}%` }}
          className="flex max-md:!w-full h-[46%] md:h-full md:min-w-[300px] md:max-w-[680px] shrink-0 flex-col border-b md:border-b-0 md:border-r border-border bg-sidebar/30"
        >
          {/* Left Pane Header */}
          <div className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-sidebar/70 px-3 py-2 backdrop-blur-sm">
            <div className="flex items-center gap-2 min-w-0">
              <SidebarToggle className="shrink-0 md:hidden" />
              <BrandLockup compact className="scale-75 shrink-0" />
              <span className="flex size-2 shrink-0 items-center justify-center">
                <span
                  className={cn(
                    "size-2 rounded-full",
                    badgeUnavailable
                      ? "bg-destructive"
                      : badgeHealthy
                        ? "bg-emerald-500"
                        : "bg-muted-foreground/60",
                  )}
                />
              </span>
              <div className="min-w-0">
                <h2 className="truncate text-xs font-semibold tracking-wide text-foreground uppercase">
                  Studio Workspace
                </h2>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="truncate font-mono">{liveBadge}</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setLeftWidthPct(40)}
                aria-label="Layout 40:60"
                className={cn(
                  "hidden md:inline-flex rounded px-1.5 py-0.5 font-mono text-xs transition",
                  leftWidthPct === 40
                    ? "bg-primary/20 text-primary"
                    : "bg-muted text-muted-foreground hover:text-foreground",
                )}
              >
                40:60
              </button>
              <button
                type="button"
                onClick={() => setLeftWidthPct(50)}
                aria-label="Layout 50:50"
                className={cn(
                  "hidden md:inline-flex rounded px-1.5 py-0.5 font-mono text-xs transition",
                  leftWidthPct === 50
                    ? "bg-primary/20 text-primary"
                    : "bg-muted text-muted-foreground hover:text-foreground",
                )}
              >
                50:50
              </button>
              <button
                type="button"
                onClick={() => setChatCollapsed(true)}
                aria-label="Expand Stage"
                className="min-h-7 rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground transition hover:text-foreground"
              >
                Stage Full
              </button>
            </div>
          </div>

          {/* Bot & Channel Selectors */}
          <div className="flex flex-wrap items-center gap-2 border-b border-border/80 bg-card/40 px-3 py-2">
            <select
              aria-label="Select Studio Bot"
              id="studio-bot"
              name="studio-bot"
              className="min-h-9 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-[16px] text-foreground outline-none focus:border-ring md:h-7 md:min-h-7 md:text-xs"
              disabled={agentsQuery.isPending || agentsQuery.isError}
              onChange={(e) => {
                const nextAgent = e.target.value || undefined;
                updateSelection({ agent: nextAgent, channel: undefined });
              }}
              value={effectiveAgentId ?? ""}
            >
              {agentsQuery.isPending ? (
                <option value="">Loading Bots…</option>
              ) : agentsQuery.isError ? (
                <option value="">Bots unavailable</option>
              ) : agents.length === 0 ? (
                <option value="">No Bots available</option>
              ) : (
                agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))
              )}
            </select>

            <select
              aria-label="Select Studio Conversation"
              id="studio-conversation"
              name="studio-conversation"
              className="min-h-9 min-w-0 flex-1 rounded-md border border-border bg-background px-2 text-[16px] text-foreground outline-none focus:border-ring md:h-7 md:min-h-7 md:text-xs"
              disabled={channelsQuery.isPending || channelsQuery.isError}
              onChange={(e) => {
                const nextChannelId = e.target.value || undefined;
                const matched = singleBotChannels.find(
                  (c) => c.id === nextChannelId,
                );
                updateSelection({
                  agent: matched?.agentIds[0] ?? effectiveAgentId,
                  channel: nextChannelId,
                });
              }}
              value={selectedChannelId ?? ""}
            >
              <option value="">New conversation</option>
              {visibleChannels.map((channel) => (
                <option key={channel.id} value={channel.id}>
                  {channel.summary || channel.name}
                </option>
              ))}
            </select>
          </div>

          {/* Real Conversation Stream / Composer */}
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            {selectedChannelId ? (
              channelDetail.isPending ? (
                <div className="flex flex-1 items-center justify-center p-6 text-xs text-muted-foreground">
                  Loading conversation…
                </div>
              ) : channelDetail.isError || !channelDetail.data ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
                  <p className="text-xs text-destructive" role="alert">
                    Couldn't load this conversation.
                  </p>
                  <button
                    type="button"
                    onClick={() => void channelDetail.refetch()}
                    className="rounded border border-border bg-muted px-2.5 py-1 text-xs text-foreground hover:bg-accent"
                  >
                    Retry
                  </button>
                </div>
              ) : channelDetail.data.agentIds.length !== 1 ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted-foreground">
                  <p>This conversation includes multiple Bots.</p>
                  <Link
                    className="font-medium text-primary underline underline-offset-4"
                    params={{ channelId: channelDetail.data.id }}
                    to="/group/$channelId"
                  >
                    Open group conversation
                  </Link>
                </div>
              ) : (
                <div className="flex min-h-0 flex-1 flex-col">
                  <ConversationApprovals
                    threadId={channelDetail.data.threadId}
                  />
                  <div className="min-h-0 flex-1">
                    <ChannelChat
                      channel={channelDetail.data}
                      key={channelDetail.data.id}
                      runtimeAgentId={channelDetail.data.agentIds[0]}
                    />
                  </div>
                </div>
              )
            ) : agentsQuery.isError && agentsQuery.data === undefined ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
                <p className="text-xs text-destructive" role="alert">
                  Couldn't load your Bots. Reload or retry.
                </p>
                <button
                  type="button"
                  onClick={() => void agentsQuery.refetch()}
                  className="rounded border border-border bg-muted px-2.5 py-1 text-xs text-foreground hover:bg-accent"
                >
                  Retry
                </button>
              </div>
            ) : !activeAgent ? (
              <div className="flex flex-1 items-center justify-center p-6 text-center text-xs text-muted-foreground">
                {agentsQuery.isPending
                  ? "Loading Bots…"
                  : "Create or select a Bot to start a Studio conversation."}
              </div>
            ) : (
              <div className="flex min-h-0 flex-1 flex-col justify-end gap-3 p-3.5">
                <div className="rounded-lg border border-border/80 bg-card/80 p-3 text-xs text-muted-foreground">
                  <p className="font-medium text-foreground">
                    {activeAgent.name}
                  </p>
                  <p className="mt-1 leading-relaxed">
                    {activeAgent.roleDescription ||
                      "Send a message to start a real conversation in Studio."}
                  </p>
                </div>
                <StarterSuggestions
                  agentId={activeAgent.id}
                  disabled={createChannel.isPending}
                  onSelect={(text) =>
                    void startConversation({
                      text,
                      agentId: activeAgent.id,
                      commandIds: [],
                      isEmpty: false,
                      attachments: [],
                    })
                  }
                />
                {startError ? (
                  <p className="text-xs text-destructive" role="alert">
                    {startError}
                  </p>
                ) : null}
                <Composer
                  agents={toAgentOptions([activeAgent])}
                  className="w-full"
                  commands={skillCommands}
                  disabled={createChannel.isPending}
                  onSubmit={startConversation}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {!chatCollapsed && (
        <hr
          tabIndex={0}
          aria-orientation="vertical"
          aria-label="Resize Studio Split Pane"
          aria-valuemin={MIN_SPLIT_PCT}
          aria-valuemax={MAX_SPLIT_PCT}
          aria-valuenow={leftWidthPct}
          onMouseDown={() => setDraggingSplit(true)}
          onDoubleClick={() => setLeftWidthPct(42)}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft")
              setLeftWidthPct((v) => Math.max(MIN_SPLIT_PCT, v - 2));
            if (e.key === "ArrowRight")
              setLeftWidthPct((v) => Math.min(MAX_SPLIT_PCT, v + 2));
            if (e.key === "Home") {
              e.preventDefault();
              setLeftWidthPct(MIN_SPLIT_PCT);
            }
            if (e.key === "End") {
              e.preventDefault();
              setLeftWidthPct(MAX_SPLIT_PCT);
            }
          }}
          className="hidden md:block w-1 shrink-0 cursor-col-resize bg-border/60 transition-colors hover:bg-primary/70 focus:bg-primary focus:outline-none"
        />
      )}

      {/* ===================================================================
       * RIGHT PANE (Flexible): Studio Stage Component
       * =================================================================== */}
      <div className="relative flex flex-1 min-w-0 min-h-0 flex-col overflow-hidden bg-background">
        {chatCollapsed && (
          <button
            type="button"
            onClick={() => setChatCollapsed(false)}
            className="absolute left-3 top-2.5 z-30 rounded border border-border bg-card/95 px-2 py-1 font-mono text-xs text-primary shadow-sm hover:bg-muted"
          >
            Show Coordinator
          </button>
        )}
        <StudioStage
          activeTab={tab}
          agentId={effectiveAgentId}
          agentName={activeAgent?.name}
          parentChannelId={selectedChannelId}
          onTabChange={(nextTab) =>
            onSearchChange?.({
              agent: effectiveAgentId,
              channel: selectedChannelId,
              tab: nextTab,
            })
          }
        />
      </div>
    </div>
  );
}
