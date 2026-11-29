import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { BotBrowserBar } from "@/components/computer/bot-browser";
import { ComputerControlButton } from "@/components/computer/computer-controls";
import {
  LiveScreen,
  type LiveScreenHandle,
} from "@/components/computer/live-screen";
import { Button } from "@/components/ui/button";
import { botBrowserTabsMutationOptions } from "@/lib/bot-browser/mutations";
import { botBrowserStateQueryOptions } from "@/lib/bot-browser/queries";
import { useComputerControl } from "@/lib/computers/use-control";

type BrowserPaneProps = {
  agentId?: string;
  agentName?: string;
  initialUrl?: string;
  onInitialUrlConsumed?: () => void;
};

/** Studio uses the chosen Bot's actual browser and control lease, including for the first URL. */
export function StudioBrowserPane({ agentId, ...props }: BrowserPaneProps) {
  if (!agentId) {
    return (
      <p className="p-4 text-muted-foreground text-sm">
        Select a Bot to open its browser.
      </p>
    );
  }
  return <BotBrowserPane key={agentId} agentId={agentId} {...props} />;
}

function BotBrowserPane({
  agentId,
  agentName,
  initialUrl,
  onInitialUrlConsumed,
}: BrowserPaneProps & { agentId: string }) {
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
  const [submitted, setSubmitted] = useState<string>();
  const state = browser.data;
  const driving =
    !!state?.mine &&
    !browser.isError &&
    ownership.control?.holder === "human" &&
    !ownership.control.transitioning &&
    !ownership.someoneElse &&
    !ownership.busy;
  const pending =
    initialUrl && initialUrl !== submitted ? initialUrl : undefined;

  function openTab() {
    if (!driving || tabs.isPending) return;
    if (pending) {
      // A failed navigation may already have created a tab; reopening Studio must never replay it.
      setSubmitted(pending);
      onInitialUrlConsumed?.();
    }
    tabs.mutate(pending ? { action: "new", url: pending } : { action: "new" });
  }

  return (
    <section
      aria-label="Bot browser"
      className="flex h-full min-h-0 flex-col overflow-auto bg-background"
    >
      <header className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
        <span className="min-w-0 truncate font-medium text-sm">
          {agentName ?? "Bot"} · Browser
        </span>
        <ComputerControlButton
          computerId={agentId}
          onTakeControl={() => void browser.refetch()}
        />
      </header>
      {ownership.someoneElse && (
        <p className="px-3 py-2 text-muted-foreground text-sm" role="status">
          Someone else has control.
        </p>
      )}
      {browser.isError && (
        <div className="flex flex-wrap items-center gap-2 p-3" role="alert">
          <span>{browser.error.message}</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void browser.refetch()}
          >
            Retry connection
          </Button>
        </div>
      )}
      {browser.isPending && (
        <p className="p-3 text-muted-foreground text-sm" role="status">
          Connecting to the Bot’s browser…
        </p>
      )}
      {!browser.isPending &&
        !browser.isError &&
        !driving &&
        !ownership.someoneElse &&
        (pending || (state && !state.open)) && (
          <p
            className="border-b bg-muted/40 px-3 py-1.5 text-muted-foreground text-xs"
            role="status"
          >
            {pending
              ? "Take control above to open and browse this address in the Bot’s browser."
              : "Take control above to start and drive the Bot’s browser."}
          </p>
        )}
      {(pending || (state && !state.open)) && (
        <div className="flex flex-wrap items-center gap-2 border-b p-3">
          <span className="min-w-0 flex-1 break-all text-sm">
            {pending ?? "The Bot’s browser is closed."}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={!driving || tabs.isPending}
            onClick={openTab}
          >
            {pending ? "Open in new tab" : "Open browser"}
          </Button>
        </div>
      )}
      {tabs.error && (
        <p className="px-3 py-2 text-sm text-destructive" role="alert">
          {tabs.error.message}
        </p>
      )}
      {state?.open && (
        <BotBrowserBar
          botId={agentId}
          state={driving === state.mine ? state : { ...state, mine: driving }}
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
          />
        </BotBrowserBar>
      )}
    </section>
  );
}
