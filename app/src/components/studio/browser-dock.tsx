import type { BotBrowserApiState } from "@openbot/shared/bot-browser";
import type { BrowserTab } from "@openbot/shared/openbot-browser";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { BotBrowserBar } from "@/components/computer/bot-browser";
import {
  LiveScreen,
  type LiveScreenHandle,
} from "@/components/computer/live-screen";
import { Button } from "@/components/ui/button";
import { botBrowserTabsMutationOptions } from "@/lib/bot-browser/mutations";
import { botBrowserStateQueryOptions } from "@/lib/bot-browser/queries";
import { useComputerControl } from "@/lib/computers/use-control";

/** A docked browser session: the tabs last shown for a Bot and the tab in front. */
export type DockedSession = {
  tabs: BrowserTab[];
  activeId: string | null;
};

/**
 * Docked sessions outlive the component that shows them. Closing the dock and opening
 * it again brings back the same session (the same tabs, with the same tab in front),
 * because the session is kept here while the dock is closed.
 */
const dockedSessions = new Map<string, DockedSession>();

/** The session a dock is holding for a Bot, or none while no session is docked. */
export function dockedSession(agentId: string): DockedSession | undefined {
  return dockedSessions.get(agentId);
}

/** Forget every docked session, as tests do between cases. */
export function clearDockedSessions(): void {
  dockedSessions.clear();
}

/** The Bot's browser state a docked session restores to, before the server answers again. */
function dockState(session: DockedSession): BotBrowserApiState {
  return {
    open: true,
    tabs: session.tabs,
    mine: false,
    recordingIsMine: false,
  };
}

function BrowserDockPane({
  agentId,
  agentName,
}: {
  agentId: string;
  agentName?: string;
}) {
  const cache = useQueryClient();
  const browser = useQuery({
    ...botBrowserStateQueryOptions(agentId),
    retry: false,
  });
  const tabs = useMutation(botBrowserTabsMutationOptions(cache, agentId));
  const ownership = useComputerControl(agentId);
  const screen = useRef<LiveScreenHandle>(null);
  const [streamProblem, setStreamProblem] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  const state = browser.data;
  const driving =
    !!state?.mine &&
    !browser.isError &&
    ownership.control?.holder === "human" &&
    !ownership.control?.transitioning &&
    !ownership.someoneElse &&
    !ownership.busy;

  /** The session the dock is holding, kept so reopening restores the same session. */
  const [docked, setDocked] = useState<DockedSession | undefined>(() =>
    dockedSessions.get(agentId),
  );

  // Remember the session the server last showed, so closing and reopening brings it back.
  useEffect(() => {
    if (state?.tabs) {
      const session: DockedSession = {
        tabs: state.tabs,
        activeId: state.tabs.find((tab) => tab.active)?.id ?? null,
      };
      setDocked(session);
      dockedSessions.set(agentId, session);
    }
  }, [agentId, state, state?.tabs]);

  const shown = state ?? (docked ? dockState(docked) : undefined);

  return (
    <section
      aria-label="Docked browser"
      className="flex h-full min-h-0 flex-col overflow-auto bg-background"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
        <span className="min-w-0 truncate font-medium text-sm">
          {agentName ?? "Bot"} · Docked browser
        </span>
      </header>
      {browser.isError && (
        <div className="flex flex-wrap items-center gap-2 p-3" role="alert">
          <span>{browser.error.message}</span>
        </div>
      )}
      {browser.isPending && !docked && (
        <p className="p-3 text-muted-foreground text-sm" role="status">
          Connecting to the Bot's browser…
        </p>
      )}
      {!browser.isPending &&
        !browser.isError &&
        !driving &&
        !ownership.someoneElse && (
          <p
            className="border-b bg-muted/40 px-3 py-1.5 text-muted-foreground text-xs"
            role="status"
          >
            Take control to dock and drive this Bot's browser.
          </p>
        )}
      {tabs.error && (
        <p className="px-3 py-2 text-sm text-destructive" role="alert">
          {tabs.error.message}
        </p>
      )}
      {shown?.open && (
        <BotBrowserBar
          botId={agentId}
          state={{
            ...shown,
            mine: driving === shown.mine ? shown.mine : driving,
          }}
          onNavigated={() => screen.current?.focus()}
        >
          {streamProblem && (
            <div className="flex flex-wrap items-center gap-2 p-3" role="alert">
              <span>{streamProblem}</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setStreamProblem(null);
                  setRetry((value) => value + 1);
                }}
              >
                Retry screen
              </Button>
            </div>
          )}
          <LiveScreen
            ref={screen}
            computerId={agentId}
            driving={driving}
            retryKey={retry}
            onProblem={setStreamProblem}
            label={
              agentName
                ? `${agentName}'s docked browser. Click it to type into it, and press Escape to leave it.`
                : "The docked browser. Click it to type into it, and press Escape to leave it."
            }
          />
        </BotBrowserBar>
      )}
      {!shown &&
        !browser.isPending &&
        !browser.isError &&
        !ownership.someoneElse && (
          <p className="p-3 text-muted-foreground text-sm" role="status">
            The Bot's browser is closed. Open it to dock a session.
          </p>
        )}
    </section>
  );
}

/**
 * THE BROWSER DOCK: a Studio view that holds a Bot's browser session open and keeps it.
 *
 * Dock a session, and reopening the dock brings back the same session (the same tabs,
 * with the same tab in front). Navigation (tabs, the address bar, back, forward and
 * reload) and the keyboard (the tab strip's arrow keys, Enter and Space, Delete) work in
 * the dock exactly as they do in the Browser page, and only the person holding the wheel
 * may drive it.
 */
export function BrowserDock({
  agentId,
  agentName,
}: {
  agentId?: string;
  agentName?: string;
}) {
  if (!agentId) {
    return (
      <p className="p-4 text-muted-foreground text-sm">
        Select a Bot to dock its browser.
      </p>
    );
  }
  return (
    <BrowserDockPane key={agentId} agentId={agentId} agentName={agentName} />
  );
}
