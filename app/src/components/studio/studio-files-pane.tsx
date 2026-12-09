import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import {
  IconDownload,
  IconFile,
  IconFolder,
  IconFolderUp,
} from "@/components/edition/niaga-icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { client } from "@/lib/client";

const listingEntry = z.object({
  path: z.string(),
  kind: z.enum(["file", "folder"]),
  bytes: z.number().optional(),
});
const listing = z.object({
  entries: z.array(listingEntry),
  truncated: z.boolean(),
});
const extract = z.object({
  text: z.string(),
  truncated: z.boolean(),
  bytes: z.number().optional(),
});

type WorkspaceEntry = z.infer<typeof listingEntry>;

function formatBytes(bytes: number | undefined): string | null {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function parentFolderOf(dir: string | undefined): string | undefined {
  if (!dir) return undefined;
  const slash = dir.lastIndexOf("/");
  return slash > 0 ? dir.slice(0, slash) : undefined;
}

function visibleEntries(
  allEntries: readonly WorkspaceEntry[],
  dir: string | undefined,
  filter: string,
): WorkspaceEntry[] {
  const needle = filter.trim().toLowerCase();
  if (needle) {
    return allEntries.filter((entry) =>
      entry.path.toLowerCase().includes(needle),
    );
  }
  const prefix = dir ? `${dir}/` : "";
  const folderSet = new Set(
    allEntries.filter((e) => e.kind === "folder").map((e) => e.path),
  );
  const direct = allEntries.filter((entry) => {
    if (prefix && !entry.path.startsWith(prefix)) return false;
    const rest = prefix ? entry.path.slice(prefix.length) : entry.path;
    if (!rest) return false;
    const slash = rest.indexOf("/");
    if (slash === -1) return true;
    // If the parent folder isn't listed explicitly, keep nested files reachable.
    const directFolder = `${prefix}${rest.slice(0, slash)}`;
    return !folderSet.has(directFolder);
  });
  return [...direct].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
    return a.path.localeCompare(b.path);
  });
}

export function StudioFilesPane({
  agentId,
  initialSearch = "",
}: {
  agentId?: string;
  initialSearch?: string;
}) {
  if (!agentId) return <p className="p-4">Select a Bot to see its files.</p>;
  return (
    <Files
      key={JSON.stringify([agentId, initialSearch])}
      agentId={agentId}
      initialSearch={initialSearch}
    />
  );
}

function Files({
  agentId,
  initialSearch,
}: {
  agentId: string;
  initialSearch: string;
}) {
  const [filter, setFilter] = useState(initialSearch);
  const [dir, setDir] = useState<string>();
  const [path, setPath] = useState<string>();
  const action = path === undefined ? "list" : "read";
  const query = useQuery({
    queryKey: ["studio-files", agentId, action, dir ?? "", path ?? ""],
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: async ({ signal }) => {
      const body =
        path !== undefined ? { path } : dir !== undefined ? { path: dir } : {};
      const response = await client(
        `/api/computers/${encodeURIComponent(agentId)}/files/${action}`,
        {
          method: "POST",
          body,
          signal,
          fallback: "Couldn't open this Bot's files.",
        },
      );
      const result: unknown = await response.json();
      return path === undefined ? listing.parse(result) : extract.parse(result);
    },
  });
  const entries =
    query.data && "entries" in query.data
      ? visibleEntries(query.data.entries, dir, filter)
      : undefined;
  const downloadHref =
    path !== undefined
      ? `/api/computers/${encodeURIComponent(agentId)}/files/download?path=${encodeURIComponent(path)}`
      : undefined;
  const readSize =
    query.data && "text" in query.data ? formatBytes(query.data.bytes) : null;

  return (
    <section
      aria-label="Bot files"
      className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto p-4"
    >
      {path === undefined ? (
        <div className="flex flex-col gap-2">
          <Input
            aria-label="Search Bot files"
            placeholder="Search Bot files…"
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
          {dir !== undefined && (
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setDir(parentFolderOf(dir))}
              >
                <IconFolderUp aria-hidden className="size-3.5" />
                Up
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setDir(undefined)}
              >
                Root
              </Button>
              <span className="break-all font-mono">{dir}</span>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPath(undefined)}
            >
              Back to files
            </Button>
            <span className="break-all text-sm">{path}</span>
            {readSize && (
              <span className="shrink-0 text-xs text-muted-foreground">
                {readSize}
              </span>
            )}
          </div>
          {downloadHref && (
            <a
              href={downloadHref}
              download
              className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs hover:bg-muted"
            >
              <IconDownload aria-hidden className="size-3.5" />
              Download
            </a>
          )}
        </div>
      )}
      {query.isPending && <p role="status">Loading…</p>}
      {query.isError && (
        <div className="space-y-2">
          <p role="alert">
            {query.error instanceof z.ZodError
              ? "The computer returned an unreadable response."
              : query.error.message}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void query.refetch()}
          >
            Retry
          </Button>
        </div>
      )}
      {entries &&
        (entries.length ? (
          <ul className="space-y-0.5">
            {entries.map((entry) => {
              const sizeLabel = formatBytes(entry.bytes);
              const prefix = dir && !filter.trim() ? `${dir}/` : "";
              const display =
                prefix && entry.path.startsWith(prefix)
                  ? entry.path.slice(prefix.length)
                  : entry.path;
              return (
                <li
                  key={`${entry.kind}:${entry.path}`}
                  className="flex items-center justify-between gap-2"
                >
                  <Button
                    className="h-auto max-w-full justify-start whitespace-normal break-all text-left"
                    variant="link"
                    onClick={() => {
                      if (entry.kind === "folder") {
                        setFilter("");
                        setDir(entry.path);
                      } else {
                        setPath(entry.path);
                      }
                    }}
                  >
                    {entry.kind === "folder" ? (
                      <IconFolder
                        aria-hidden
                        className="size-3.5 shrink-0 text-muted-foreground"
                      />
                    ) : (
                      <IconFile
                        aria-hidden
                        className="size-3.5 shrink-0 text-muted-foreground"
                      />
                    )}
                    {display}
                  </Button>
                  {sizeLabel && (
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                      {sizeLabel}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p>No matching files.</p>
        ))}
      {query.data && "text" in query.data && (
        <pre className="whitespace-pre-wrap break-all text-xs">
          {query.data.text}
        </pre>
      )}
      {query.data?.truncated && (
        <p role="status" className="text-sm text-muted-foreground">
          {path === undefined
            ? "Only part of the workspace is listed."
            : "Showing the first part of this file."}
        </p>
      )}
    </section>
  );
}
