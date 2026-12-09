import {
  IconAlertTriangle,
  IconCheck,
  IconCopy,
  IconDeviceDesktop,
  IconDeviceMobile,
  IconDeviceTablet,
  IconExternalLink,
  IconGitCompare,
  IconPlus,
  IconRefresh,
  IconWorld,
  IconX,
} from "@tabler/icons-react";
import {
  QueryClientContext,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { structuredPatch } from "diff";
import { useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { ComputerViewPanel } from "@/components/computer/computer-panel";
import { ComputerTerminal } from "@/components/computer/computer-terminal";
import { computerStatusQueryOptions } from "@/lib/computers/queries";
import { cn } from "@/lib/utils";
import { queryClient as defaultQueryClient } from "@/query-client";
import { BrowserDock } from "./browser-dock";
import { GameTweakPanel } from "./game-tweak-panel";
import { StudioAssets } from "./studio-assets";
import { StudioBrowserPane } from "./studio-browser-pane";
import { StudioFilesPane } from "./studio-files-pane";
import {
  STUDIO_VIEWS,
  StudioLauncher,
  type StudioTab,
} from "./studio-launcher";
import { StudioSideChat } from "./studio-side-chat";

export type { StudioTab } from "./studio-launcher";
export type ViewportMode = "desktop" | "tablet" | "mobile";
export type DiffViewMode = "unified" | "split";

// Illustrative sample files for the Example Diff preview tab (not live working-tree diffs).
const EXAMPLE_DIFF_FILES = [
  {
    id: "studio-stage",
    filename: "app/src/components/studio/studio-stage.tsx",
    oldHeader: "studio-stage.tsx (example before)",
    newHeader: "studio-stage.tsx (example after)",
    oldContent: `// Single pane view
export function StudioStage() {
  return (
    <div className="p-4">
      <p>Single pane view</p>
    </div>
  );
}`,
    newContent: `// Dual-Pane Interactive Studio Stage
import { useState } from "react";
import type { StudioTab } from "./studio-stage";

export function StudioStage() {
  const [activeTab, setActiveTab] = useState<StudioTab>("preview");
  return (
    <div className="flex h-full flex-col bg-background">
      <StudioTabs active={activeTab} onChange={setActiveTab} />
      <StudioTabContent tab={activeTab} />
    </div>
  );
}`,
  },
  {
    id: "studio-canvas",
    filename: "app/src/components/studio/studio-canvas.tsx",
    oldHeader: "studio-canvas.tsx (example before)",
    newHeader: "studio-canvas.tsx (example after)",
    oldContent: `// Placeholder canvas
export function StudioCanvas() {
  return <div>Empty Canvas</div>;
}`,
    newContent: `// Governed Dual-Pane Studio Canvas
import { StudioStage } from "./studio-stage";
import { ChannelChat } from "@/components/channels/channel-chat";

export function StudioCanvas() {
  return (
    <div className="flex h-full overflow-hidden bg-background">
      <ChannelChat />
      <StudioStage />
    </div>
  );
}`,
  },
];

function defaultPreviewUrl(): string {
  if (
    typeof window !== "undefined" &&
    /^https?:\/\//i.test(window.location.origin)
  ) {
    return window.location.origin;
  }
  return "http://localhost:3010";
}

function sanitizePreviewUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.toLowerCase() === "about:blank") return "about:blank";
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith("/")) {
    return trimmed;
  }
  if (/^[a-z][a-z0-9+.-]*:(?!\d+(?:\/|$))/i.test(trimmed)) return null;
  return `http://${trimmed}`;
}

/* =========================================================================
 * TAB 1: WEB PREVIEW COMPONENT
 * ========================================================================= */
function WebPreviewPanel({
  initialPreviewUrl,
}: {
  initialPreviewUrl?: string;
}) {
  const initialUrl = useMemo(
    () =>
      initialPreviewUrl !== undefined
        ? (sanitizePreviewUrl(initialPreviewUrl) ?? "about:blank")
        : defaultPreviewUrl(),
    [initialPreviewUrl],
  );
  const [url, setUrl] = useState(initialUrl);
  const [activeUrl, setActiveUrl] = useState(initialUrl);
  const [viewport, setViewport] = useState<ViewportMode>("desktop");
  const [isReloading, setIsReloading] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const reloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current);
    };
  }, []);

  const handleRefresh = () => {
    setIsReloading(true);
    setReloadKey((k) => k + 1);
    if (reloadTimerRef.current) clearTimeout(reloadTimerRef.current);
    reloadTimerRef.current = setTimeout(() => setIsReloading(false), 500);
  };

  const handleNavigate = (e: React.FormEvent) => {
    e.preventDefault();
    const target = sanitizePreviewUrl(url);
    if (!target) {
      setUrl(activeUrl);
      return;
    }
    setUrl(target);
    setActiveUrl(target);
  };

  const getViewportDimensions = () => {
    switch (viewport) {
      case "mobile":
        return { width: "375px", height: "667px", label: "Mobile • 375 × 667" };
      case "tablet":
        return {
          width: "768px",
          height: "1024px",
          label: "Tablet • 768 × 1024",
        };
      default:
        return {
          width: "100%",
          height: "100%",
          label: "Desktop • Responsive 100%",
        };
    }
  };

  const dims = getViewportDimensions();
  const isRecursiveStudioTarget = useMemo(() => {
    try {
      const parsed = new URL(
        activeUrl,
        typeof window !== "undefined"
          ? window.location.origin
          : "http://localhost:3010",
      );
      return parsed.pathname.startsWith("/studio");
    } catch {
      return activeUrl.includes("/studio");
    }
  }, [activeUrl]);

  const applyPresetUrl = (nextUrl: string) => {
    setUrl(nextUrl);
    setActiveUrl(nextUrl);
  };

  return (
    <div className="flex h-full w-full flex-col bg-background text-foreground">
      {/* Browser Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card/80 px-3 py-2 backdrop-blur-sm">
        <form
          onSubmit={handleNavigate}
          className="flex min-w-[200px] flex-1 items-center gap-2"
        >
          <button
            type="button"
            onClick={handleRefresh}
            title="Reload preview"
            aria-label="Reload preview"
            className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border bg-muted/60 text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <IconRefresh
              className={cn(
                "size-3.5",
                isReloading && "motion-safe:animate-spin text-emerald-500",
              )}
            />
          </button>

          <div className="relative flex min-w-0 flex-1 items-center">
            <span className="pointer-events-none absolute left-2.5 text-xs text-muted-foreground font-mono">
              <IconWorld className="size-3.5" />
            </span>
            <input
              type="text"
              aria-label="Preview URL"
              id="studio-preview-url"
              name="studio-preview-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="Enter preview URL (e.g. http://localhost:3010)..."
              className="min-h-9 w-full rounded-md border border-border bg-background pl-8 pr-12 font-mono text-[16px] text-foreground placeholder:text-muted-foreground outline-none transition focus:border-ring focus:ring-1 focus:ring-ring md:h-7 md:min-h-7 md:text-xs"
            />
            <button
              type="submit"
              className="absolute right-1.5 rounded bg-muted px-1.5 py-0.5 text-xs font-medium text-foreground transition hover:bg-accent"
            >
              Go
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="hidden xl:flex items-center gap-1">
            {[
              { label: "Home", path: defaultPreviewUrl() },
              { label: "Admin", path: `${defaultPreviewUrl()}/admin` },
              {
                label: "Plugins",
                path: `${defaultPreviewUrl()}/admin/plugins`,
              },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPresetUrl(preset.path)}
                className={cn(
                  "rounded-md border px-2 py-1 font-mono text-xs transition",
                  activeUrl === preset.path
                    ? "border-primary/50 bg-primary/10 text-primary"
                    : "border-border bg-muted/40 text-muted-foreground hover:text-foreground",
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setViewport("desktop")}
              title="Desktop View"
              aria-label="Desktop View"
              aria-pressed={viewport === "desktop"}
              className={cn(
                "flex size-6.5 items-center justify-center rounded-md text-xs transition",
                viewport === "desktop"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <IconDeviceDesktop className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewport("tablet")}
              title="Tablet View (768px)"
              aria-label="Tablet View (768px)"
              aria-pressed={viewport === "tablet"}
              className={cn(
                "flex size-6.5 items-center justify-center rounded-md text-xs transition",
                viewport === "tablet"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <IconDeviceTablet className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewport("mobile")}
              title="Mobile View (375px)"
              aria-label="Mobile View (375px)"
              aria-pressed={viewport === "mobile"}
              className={cn(
                "flex size-6.5 items-center justify-center rounded-md text-xs transition",
                viewport === "mobile"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <IconDeviceMobile className="size-3.5" />
            </button>
          </div>

          <a
            href={activeUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Open in new window"
            aria-label="Open preview URL in new window"
            className="flex size-7 items-center justify-center rounded-md border border-border bg-muted/60 text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            <IconExternalLink className="size-3.5" />
          </a>
        </div>
      </div>

      {/* Frame Canvas Area */}
      <div className="relative flex flex-1 items-center justify-center overflow-auto bg-muted/25 p-3">
        {isRecursiveStudioTarget ? (
          <div className="flex max-w-md flex-col items-center gap-3 rounded-xl border border-amber-500/40 bg-card p-5 text-center shadow-sm">
            <IconAlertTriangle className="size-6 text-amber-500" />
            <div className="space-y-1">
              <p className="font-medium text-sm">
                Studio recursion guard active
              </p>
              <p className="text-muted-foreground text-xs leading-relaxed">
                Loading <span className="font-mono">/studio</span> inside the
                Studio Stage iframe would nest split-panes recursively.
              </p>
            </div>
            <button
              type="button"
              onClick={() => applyPresetUrl(initialUrl)}
              className="rounded-md bg-primary px-3 py-1.5 font-medium text-xs text-primary-foreground transition hover:opacity-90"
            >
              Load Home Command Deck (/)
            </button>
          </div>
        ) : viewport !== "desktop" ? (
          <div
            className="flex flex-col items-center justify-start transition-all duration-300"
            style={{ width: dims.width, maxWidth: "100%" }}
          >
            <div className="flex w-full items-center justify-between rounded-t-xl border-x border-t border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
              <span className="font-mono">{dims.label}</span>
              <span>Preview frame</span>
            </div>
            <div
              className="relative w-full overflow-hidden rounded-b-xl border-x border-b border-border bg-background shadow-lg"
              style={{ height: dims.height }}
            >
              <iframe
                key={`device-${reloadKey}`}
                ref={iframeRef}
                src={activeUrl}
                title="Stage Web Preview"
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"
                className="h-full w-full border-none bg-background"
              />
            </div>
          </div>
        ) : (
          <div className="relative h-full w-full overflow-hidden rounded-lg border border-border bg-background shadow-xs">
            <iframe
              key={`full-${reloadKey}`}
              ref={iframeRef}
              src={activeUrl}
              title="Stage Web Preview Full"
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"
              className="h-full w-full border-none bg-background"
            />
          </div>
        )}
      </div>
    </div>
  );
}

/* =========================================================================
 * TAB 3: EXAMPLE DIFF PREVIEW (Illustrative sample only)
 * ========================================================================= */
function DiffInspectorPanel() {
  const [selectedFileId, setSelectedFileId] = useState(
    EXAMPLE_DIFF_FILES[0].id,
  );
  const [viewMode, setViewMode] = useState<DiffViewMode>("unified");
  const [copied, setCopied] = useState(false);

  const currentFile = useMemo(() => {
    return (
      EXAMPLE_DIFF_FILES.find((f) => f.id === selectedFileId) ??
      EXAMPLE_DIFF_FILES[0]
    );
  }, [selectedFileId]);

  const diffHunks = useMemo(() => {
    const patch = structuredPatch(
      currentFile.oldHeader,
      currentFile.newHeader,
      currentFile.oldContent,
      currentFile.newContent,
      undefined,
      undefined,
      { context: 3 },
    );
    return patch.hunks;
  }, [currentFile]);

  const stats = useMemo(() => {
    let additions = 0;
    let deletions = 0;
    for (const hunk of diffHunks) {
      for (const line of hunk.lines) {
        if (line.startsWith("+")) additions++;
        if (line.startsWith("-")) deletions++;
      }
    }
    return { additions, deletions };
  }, [diffHunks]);

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    const patchText = diffHunks
      .map(
        (hunk) =>
          `@@ -${hunk.oldStart},${hunk.oldLines} +${hunk.newStart},${hunk.newLines} @@\n${hunk.lines.join("\n")}`,
      )
      .join("\n\n");
    try {
      await navigator.clipboard?.writeText(patchText);
      setCopied(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <div className="flex h-full w-full flex-col bg-background text-foreground">
      {/* Diff Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card/80 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <IconGitCompare className="size-4 shrink-0 text-primary" />
          <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-amber-800 dark:text-amber-300">
            Example diff
          </span>
          <span className="rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-amber-900 dark:text-amber-200">
            Sample Preview
          </span>
          <select
            aria-label="Select example diff file"
            value={selectedFileId}
            onChange={(e) => setSelectedFileId(e.target.value)}
            className="h-7 max-w-[240px] truncate rounded-md border border-border bg-background px-2 font-mono text-xs text-foreground outline-none transition focus:border-ring"
          >
            {EXAMPLE_DIFF_FILES.map((file) => (
              <option key={file.id} value={file.id}>
                {file.filename}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1.5 font-mono text-xs tabular-nums">
            <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              +{stats.additions}
            </span>
            <span className="rounded bg-red-500/10 px-1.5 py-0.5 text-xs font-semibold text-red-700 dark:text-red-400">
              -{stats.deletions}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-border bg-muted/40 p-0.5 font-mono text-xs">
            <button
              type="button"
              onClick={() => setViewMode("unified")}
              aria-pressed={viewMode === "unified"}
              className={cn(
                "rounded px-2 py-0.5 text-xs font-medium transition",
                viewMode === "unified"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Unified
            </button>
            <button
              type="button"
              onClick={() => setViewMode("split")}
              aria-pressed={viewMode === "split"}
              className={cn(
                "rounded px-2 py-0.5 text-xs font-medium transition",
                viewMode === "split"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Side-by-Side
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleCopy()}
            title="Copy Example Diff Patch"
            className="flex h-7 items-center gap-1 rounded-md border border-border bg-muted/60 px-2 text-xs text-foreground transition hover:bg-muted"
          >
            {copied ? (
              <>
                <IconCheck className="size-3.5 text-emerald-500" />
                <span className="text-xs text-emerald-600 dark:text-emerald-400">
                  Copied
                </span>
              </>
            ) : (
              <>
                <IconCopy className="size-3.5" />
                <span className="text-xs">Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div
        role="note"
        className="border-b border-border/60 bg-amber-500/5 px-3 py-1.5 text-xs text-muted-foreground"
      >
        <strong className="font-medium text-foreground">
          Example Diff (Sample Preview)
        </strong>{" "}
        — static illustration for layout inspection only, not a live
        working-tree git diff.
      </div>

      {/* Diff Contents Viewer */}
      <div className="flex-1 overflow-auto bg-muted/20 p-3 font-mono text-xs">
        {diffHunks.length === 0 ? (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            No changes in sample diff.
          </div>
        ) : viewMode === "unified" ? (
          <div className="space-y-4">
            {diffHunks.map((hunk) => {
              let oldLineNum = hunk.oldStart;
              let newLineNum = hunk.newStart;
              const hunkKey = `${hunk.oldStart}:${hunk.oldLines}->${hunk.newStart}:${hunk.newLines}`;

              return (
                <div
                  key={hunkKey}
                  className="overflow-hidden rounded-lg border border-border bg-card"
                >
                  <div className="border-b border-border bg-muted/50 px-3 py-1 font-mono text-xs text-muted-foreground tabular-nums">
                    @@ -{hunk.oldStart},{hunk.oldLines} +{hunk.newStart},
                    {hunk.newLines} @@
                  </div>
                  <div className="divide-y divide-border/40">
                    {hunk.lines.map((line) => {
                      const isAdd = line.startsWith("+");
                      const isDel = line.startsWith("-");
                      const curOld = isAdd ? "" : oldLineNum++;
                      const curNew = isDel ? "" : newLineNum++;
                      const lineKey = `${hunkKey}:${curOld}:${curNew}:${line.slice(0, 1)}`;

                      return (
                        <div
                          key={lineKey}
                          className={cn(
                            "flex items-stretch font-mono leading-5 transition-colors",
                            isAdd &&
                              "bg-emerald-500/10 text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200",
                            isDel &&
                              "bg-red-500/10 text-red-800 dark:bg-red-950/30 dark:text-red-300",
                            !isAdd &&
                              !isDel &&
                              "text-muted-foreground hover:bg-muted/30",
                          )}
                        >
                          <span className="w-10 shrink-0 select-none border-r border-border/50 pr-2 text-right text-xs text-muted-foreground/70 tabular-nums">
                            {curOld}
                          </span>
                          <span className="w-10 shrink-0 select-none border-r border-border/50 pr-2 text-right text-xs text-muted-foreground/70 tabular-nums">
                            {curNew}
                          </span>
                          <span className="w-6 shrink-0 select-none text-center font-bold">
                            {isAdd ? "+" : isDel ? "-" : " "}
                          </span>
                          <span className="flex-1 overflow-x-auto whitespace-pre px-1">
                            {line.slice(1)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <div className="border-b border-border bg-muted/50 px-3 py-1 text-xs font-semibold text-muted-foreground">
                Example Before
              </div>
              <pre className="overflow-x-auto p-3 text-xs text-foreground/80 leading-5">
                {currentFile.oldContent}
              </pre>
            </div>
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <div className="border-b border-border bg-muted/50 px-3 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                Example After
              </div>
              <pre className="overflow-x-auto p-3 text-xs text-foreground leading-5">
                {currentFile.newContent}
              </pre>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ComputerUnavailableCard({
  title,
  message,
  onRetry,
  retrying,
}: {
  title: string;
  message: string;
  onRetry?: () => void;
  retrying?: boolean;
}) {
  return (
    <section className="mx-auto flex max-w-md flex-col items-start gap-2 p-5">
      <h3 className="flex items-center gap-2 font-medium">
        <IconAlertTriangle aria-hidden className="size-4" />
        {title}
      </h3>
      <p className="text-sm text-muted-foreground">{message}</p>
      {onRetry && (
        <button
          type="button"
          disabled={retrying}
          onClick={onRetry}
          className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted"
        >
          {retrying ? "Retrying…" : "Retry"}
        </button>
      )}
    </section>
  );
}
export type StudioStageProps = {
  initialPreviewUrl?: string;
  agentId?: string;
  agentName?: string;
  parentChannelId?: string;
  activeTab?: StudioTab;
  onTabChange?: (tab: StudioTab) => void;
};

function StudioStageInner({
  initialPreviewUrl,
  agentId,
  agentName,
  parentChannelId,
  activeTab: controlledTab,
  onTabChange,
}: StudioStageProps) {
  const [internalTab, setInternalTab] = useState<StudioTab>(
    initialPreviewUrl ? "preview" : "new",
  );
  const activeTab = controlledTab ?? internalTab;
  const [opened, setOpened] = useState<StudioTab[]>([activeTab]);
  const [pendingUrl, setPendingUrl] = useState<string>();
  const [fileSearch, setFileSearch] = useState("");
  const id = useId();
  const tabRefs = useRef<Partial<Record<StudioTab, HTMLButtonElement | null>>>(
    {},
  );
  const tabs = opened.includes(activeTab) ? opened : [...opened, activeTab];
  const select = (next: StudioTab) => {
    setInternalTab(next);
    onTabChange?.(next);
  };
  const openView = (next: StudioTab) => {
    const remaining =
      next === "new" ? tabs : tabs.filter((tab) => tab !== "new");
    setOpened(remaining.includes(next) ? remaining : [...remaining, next]);
    select(next);
  };
  const closeActive = () => {
    const remaining = tabs.filter((tab) => tab !== activeTab);
    const next =
      remaining.at(Math.max(0, tabs.indexOf(activeTab) - 1)) ??
      remaining.at(-1) ??
      "new";
    setOpened(remaining.length ? remaining : ["new"]);
    select(next);
    requestAnimationFrame(() => tabRefs.current[next]?.focus());
  };

  const computerStatus = useQuery({
    ...computerStatusQueryOptions(agentId ?? ""),
    enabled: Boolean(agentId),
    retry: false,
  });

  const computerState = computerStatus.data?.state;
  const computerConnected =
    Boolean(agentId) &&
    !computerStatus.isError &&
    (computerState === "ready" || computerState === "starting");

  let statusLabel = "No Bot selected";
  let statusDotClass = "bg-muted-foreground/50";
  if (agentId) {
    if (computerStatus.isPending) {
      statusLabel = "Checking computer…";
      statusDotClass = "bg-muted-foreground/60";
    } else if (computerStatus.isError || computerState === "unreachable") {
      statusLabel = "Computer unreachable";
      statusDotClass = "bg-destructive";
    } else if (computerState === "absent") {
      statusLabel = "Computer offline";
      statusDotClass = "bg-muted-foreground/60";
    } else if (computerState === "starting") {
      statusLabel = "Computer starting…";
      statusDotClass = "bg-amber-500";
    } else if (computerState === "ready") {
      statusLabel = "Computer ready";
      statusDotClass = "bg-emerald-500";
    }
  }

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
  ) => {
    const nextIndex =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? tabs.length - 1
          : e.key === "ArrowRight"
            ? (idx + 1) % tabs.length
            : e.key === "ArrowLeft"
              ? (idx + tabs.length - 1) % tabs.length
              : undefined;
    if (nextIndex === undefined) return;
    e.preventDefault();
    select(tabs[nextIndex]);
    tabRefs.current[tabs[nextIndex]]?.focus();
  };

  const renderComputerUnavailable = (surfaceLabel: string) => {
    if (!agentId) {
      return (
        <ComputerUnavailableCard
          message={`Select a Bot or conversation in the left pane to connect ${surfaceLabel}.`}
          title="No Bot computer selected"
        />
      );
    }
    if (computerStatus.isPending) {
      return (
        <ComputerUnavailableCard
          message="Checking whether this Bot's computer is running…"
          title="Checking computer status"
        />
      );
    }
    if (computerStatus.isError || computerState === "unreachable") {
      return (
        <ComputerUnavailableCard
          message={
            computerStatus.error?.message ||
            "This Bot's computer cannot be reached right now. No terminal or screen session is active."
          }
          onRetry={() => void computerStatus.refetch()}
          retrying={computerStatus.isFetching}
          title="Computer unreachable"
        />
      );
    }
    return (
      <ComputerUnavailableCard
        message="This Bot's computer is currently off. It starts automatically on the Bot's next computer action."
        onRetry={() => void computerStatus.refetch()}
        retrying={computerStatus.isFetching}
        title="Computer offline"
      />
    );
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-background">
      <div className="flex min-h-11 shrink-0 items-center gap-1 border-b border-border px-2">
        <div
          role="tablist"
          aria-label="Studio Stage views"
          className="flex min-w-0 flex-1 gap-1 overflow-x-auto py-1"
        >
          {tabs.map((tab, idx) => {
            const { label, icon: Icon } = STUDIO_VIEWS[tab];
            return (
              <button
                key={tab}
                ref={(el) => {
                  tabRefs.current[tab] = el;
                }}
                type="button"
                role="tab"
                id={`${id}-${tab}`}
                aria-controls={`${id}-panel`}
                aria-selected={activeTab === tab}
                tabIndex={activeTab === tab ? 0 : -1}
                onClick={() => select(tab)}
                onKeyDown={(event) => handleTabKeyDown(event, idx)}
                className={cn(
                  "flex min-h-8 shrink-0 items-center gap-2 rounded-lg border px-3 text-xs focus-visible:ring-2 focus-visible:ring-ring",
                  activeTab === tab
                    ? "border-border bg-background shadow-sm"
                    : "border-transparent text-muted-foreground hover:bg-muted",
                )}
              >
                <Icon aria-hidden className="size-3.5" />
                {label}
              </button>
            );
          })}
        </div>
        {activeTab !== "new" && (
          <button
            type="button"
            aria-label={`Close ${STUDIO_VIEWS[activeTab].label}`}
            title="Close current tab"
            onClick={closeActive}
            className="rounded-md p-2 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            <IconX aria-hidden className="size-4" />
          </button>
        )}
        <button
          type="button"
          aria-label="New tab"
          title="New tab"
          onClick={() => openView("new")}
          className="rounded-md p-2 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          <IconPlus aria-hidden className="size-4" />
        </button>
      </div>
      <div
        id={`${id}-panel`}
        aria-labelledby={`${id}-${activeTab}`}
        className="flex-1 min-h-0 overflow-auto"
        role="tabpanel"
      >
        {activeTab === "new" && (
          <StudioLauncher
            openView={openView}
            openAddress={(url) => {
              setPendingUrl(url);
              openView("browser");
            }}
            searchFiles={(term) => {
              setFileSearch(term);
              openView("files");
            }}
          />
        )}
        {activeTab === "browser" && (
          <StudioBrowserPane
            agentId={agentId}
            agentName={agentName}
            initialUrl={pendingUrl}
            onInitialUrlConsumed={() => setPendingUrl(undefined)}
          />
        )}
        {activeTab === "dock" && (
          <BrowserDock agentId={agentId} agentName={agentName} />
        )}
        {activeTab === "files" && (
          <StudioFilesPane agentId={agentId} initialSearch={fileSearch} />
        )}
        {activeTab === "assets" && <StudioAssets agentId={agentId} />}
        {activeTab === "tweak" && (
          <div className="h-full">
            <GameTweakPanel agentId={agentId} />
          </div>
        )}
        {tabs.includes("side-chat") && (
          <div hidden={activeTab !== "side-chat"} className="h-full">
            <StudioSideChat
              key={parentChannelId ?? "__none__"}
              agentId={agentId}
              parentChannelId={parentChannelId}
            />
          </div>
        )}
        {(activeTab === "terminal" ||
          activeTab === "vision" ||
          activeTab === "preview") && (
          <div
            role="status"
            className="flex items-center gap-2 px-3 py-1 text-xs text-muted-foreground"
          >
            <span className={cn("size-1.5 rounded-full", statusDotClass)} />
            {statusLabel}
          </div>
        )}
        {activeTab === "preview" && (
          <WebPreviewPanel initialPreviewUrl={initialPreviewUrl} />
        )}
        {activeTab === "terminal" &&
          (computerConnected && agentId ? (
            <div className="p-4">
              <ComputerTerminal computerId={agentId} />
            </div>
          ) : (
            renderComputerUnavailable("the live Bot terminal")
          ))}
        {activeTab === "diff" && <DiffInspectorPanel />}
        {activeTab === "vision" &&
          (computerConnected && agentId ? (
            <ComputerViewPanel agentId={agentId} name={agentName} />
          ) : (
            renderComputerUnavailable("the live computer screen")
          ))}
      </div>
    </div>
  );
}

export function StudioStage(props: StudioStageProps = {}) {
  const existingClient = useContext(QueryClientContext);
  // Keep right-pane tabs open across first message creation in `/studio`; only Bot changes reset the stage.
  const stageKey = props.agentId ?? "__none__";
  if (!existingClient) {
    return (
      <QueryClientProvider client={defaultQueryClient}>
        <StudioStageInner key={stageKey} {...props} />
      </QueryClientProvider>
    );
  }
  return <StudioStageInner key={stageKey} {...props} />;
}
