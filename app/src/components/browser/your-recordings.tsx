import type { LauncherState } from "@openbot/shared/openbot-browser";
import type { RecordingRow } from "@openbot/shared/recorder-api";
import { IconVideo } from "@tabler/icons-react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import React, { type ReactNode, useState } from "react";
import {
  PageEmpty,
  PageRows,
  PageSection,
} from "@/components/layout/page-shell";
import { Button } from "@/components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { Separator } from "@/components/ui/separator";
import {
  recordingDetailQueryOptions,
  recordingsQueryOptions,
} from "@/lib/recorder/queries";

const STOP_REASONS: Record<string, string> = {
  disconnected: "disconnected",
  "signed-out": "signed out",
  interrupted: "browser closed",
};

/**
 * How a recording ended, in words; null when it needs no badge (it arrived). An `unknown` one, whose outcome never
 * arrived, is badged too, so it never reads as a success.
 */
function endedLabel(row: RecordingRow): string | null {
  if (row.ended === "sending") return "Still sending";
  if (row.ended === "missing") return "Not in the backend";
  if (row.ended === "unknown") return "No result";
  if (row.ended !== "stopped") return null;
  const reason = row.reason ? STOP_REASONS[row.reason] : undefined;
  return reason ? `Stopped early: ${reason}` : "Stopped early";
}

/**
 * Whether the recording Stop ended last has not reached the back end yet: still on its way, or kept in the browser and
 * sent again later. Until it lands it has no row, so the list asks again meanwhile (`waiting`).
 */
export function recordingOnItsWay(
  lastStopped: LauncherState["lastStopped"] | undefined,
): boolean {
  return (
    !!lastStopped &&
    !lastStopped.discarded &&
    (lastStopped.sending === true || lastStopped.kept !== undefined)
  );
}

const EMPTY = "No recordings yet. Each task you record shows up here.";

function readSelectedRecordingId(): string | null {
  if (typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get("recording");
  return value?.trim() ? value.trim() : null;
}

function writeSelectedRecordingId(id: string | null): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (id) {
    url.searchParams.set("recording", id);
  } else {
    url.searchParams.delete("recording");
  }
  window.history.replaceState(null, "", url.toString());
}

/**
 * The browser section's list of the person's own recordings, with how each one ended.
 *
 * `variant="pane"` sets it under the browser, in the browser's column: capped, scrolling, and drawn
 * only once there is something to show, so no empty strip appears while the list loads. `waiting` while a stopped
 * recording has not reached the back end yet (`recordingOnItsWay`): the list asks again until it lands. `action` sits
 * on the title's line (Teach a Bot's way to what the recordings taught).
 */
export function YourRecordings({
  variant = "page",
  waiting = false,
  action,
}: {
  variant?: "page" | "pane";
  waiting?: boolean;
  action?: ReactNode;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    readSelectedRecordingId(),
  );
  const recordings = useInfiniteQuery(recordingsQueryOptions({ waiting }));
  const detail = useQuery({
    ...recordingDetailQueryOptions(selectedId ?? ""),
    enabled: Boolean(selectedId),
  });

  function selectRecording(id: string | null) {
    setSelectedId(id);
    writeSelectedRecordingId(id);
  }

  if (recordings.isPending) return null;
  const unavailable = recordings.data?.pages.at(-1)?.unavailable;
  const rows = recordings.data?.pages.flatMap((page) => page.recordings) ?? [];

  // A failed "Show more" or refresh keeps the rows already loaded: the error goes below them, where Show more retries.
  const failure = recordings.error;
  const section = (
    <PageSection action={action} title="Your recordings">
      {failure && rows.length === 0 ? (
        <p className="mt-4 text-destructive text-sm" role="alert">
          {failure.message}
        </p>
      ) : rows.length === 0 && !recordings.hasNextPage && !unavailable ? (
        variant === "pane" ? (
          // One line under the browser, not a box: every bit of height here is taken from the page above.
          <p className="mt-1 text-muted-foreground text-sm">{EMPTY}</p>
        ) : (
          <PageEmpty>{EMPTY}</PageEmpty>
        )
      ) : (
        <>
          <PageRows>
            {rows.map((row, index) => {
              const ended = endedLabel(row);
              return (
                <React.Fragment key={row.id}>
                  {index > 0 ? <Separator /> : null}
                  <Item size="sm">
                    <ItemMedia variant="icon">
                      <IconVideo />
                    </ItemMedia>
                    <ItemContent>
                      <ItemTitle>{row.title ?? "Untitled recording"}</ItemTitle>
                      <ItemDescription>
                        {new Date(row.recordedAt).toLocaleString()}
                      </ItemDescription>
                    </ItemContent>
                    <ItemActions>
                      {ended ? (
                        <span className="text-muted-foreground text-sm">
                          {ended}
                        </span>
                      ) : null}
                      <Button
                        aria-pressed={selectedId === row.id}
                        onClick={() => selectRecording(row.id)}
                        size="sm"
                        type="button"
                        variant="outline"
                      >
                        Open
                      </Button>
                    </ItemActions>
                  </Item>
                </React.Fragment>
              );
            })}
          </PageRows>
          {selectedId ? (
            <section
              aria-label="Recording details"
              className="mt-4 space-y-2 rounded-md border border-border bg-card p-4 text-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-medium">
                  {detail.data && "recording" in detail.data
                    ? (detail.data.recording.title ?? "Untitled recording")
                    : "Recording details"}
                </h3>
                <Button
                  onClick={() => selectRecording(null)}
                  size="sm"
                  type="button"
                  variant="ghost"
                >
                  Close
                </Button>
              </div>
              {detail.isPending ? (
                <p className="text-muted-foreground">
                  Loading recording details…
                </p>
              ) : detail.error ? (
                <p className="text-destructive" role="alert">
                  {detail.error.message}
                </p>
              ) : detail.data && "unavailable" in detail.data ? (
                <p className="text-muted-foreground">
                  {detail.data.unavailable === "unreachable"
                    ? "Couldn't reach the backend for this recording. Try again in a moment."
                    : "Recording details aren't available on this deployment."}
                </p>
              ) : detail.data && "recording" in detail.data ? (
                <dl className="grid grid-cols-1 gap-1.5 text-xs sm:grid-cols-2">
                  <div>
                    <dt className="text-muted-foreground">Recording ID</dt>
                    <dd className="font-mono break-all">
                      {detail.data.recording.id}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Status</dt>
                    <dd>{endedLabel(detail.data.recording) ?? "Completed"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Recorded at</dt>
                    <dd>
                      {new Date(
                        detail.data.recording.recordedAt,
                      ).toLocaleString()}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Steps / actions</dt>
                    <dd>
                      {detail.data.recording.eventCount !== null
                        ? `${detail.data.recording.eventCount} recorded actions`
                        : "No action count available"}
                    </dd>
                  </div>
                  {detail.data.recording.firstEventAt ? (
                    <div>
                      <dt className="text-muted-foreground">First event</dt>
                      <dd>
                        {new Date(
                          detail.data.recording.firstEventAt,
                        ).toLocaleString()}
                      </dd>
                    </div>
                  ) : null}
                  {detail.data.recording.lastEventAt ? (
                    <div>
                      <dt className="text-muted-foreground">Last event</dt>
                      <dd>
                        {new Date(
                          detail.data.recording.lastEventAt,
                        ).toLocaleString()}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              ) : null}
            </section>
          ) : null}
          {unavailable ? (
            <p className="mt-4 text-muted-foreground text-sm">
              {unavailable === "unreachable"
                ? "Couldn't reach the backend to list your recordings. Try again in a moment."
                : "The backend isn't available, so your recordings can't be listed."}
            </p>
          ) : null}
          {failure ? (
            <p className="mt-4 text-destructive text-sm">
              {recordings.isFetchNextPageError
                ? "Couldn't load more recordings. Try again."
                : "Couldn't refresh your recordings."}
            </p>
          ) : null}
          {recordings.hasNextPage ? (
            <Button
              className="mt-3"
              disabled={recordings.isFetchingNextPage}
              onClick={() => recordings.fetchNextPage()}
              size="sm"
              variant="outline"
            >
              Show more
            </Button>
          ) : null}
        </>
      )}
    </PageSection>
  );
  if (variant === "page") return section;
  // Under the browser, in its column: the height left under the window (`BrowserDesk`), scrolling on its own.
  return (
    <div
      className="min-h-0 flex-1 overflow-y-auto [&>section]:mt-0"
      data-slot="recordings-strip"
    >
      {section}
    </div>
  );
}
