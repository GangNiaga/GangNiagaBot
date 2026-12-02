import {
  IconAlertTriangle,
  IconDeviceGamepad2,
  IconDownload,
  IconFileCode,
  IconFolder,
  IconRefresh,
  IconSearch,
  IconShieldCheck,
} from "@/components/edition/niaga-icons";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { client } from "@/lib/client";
import { cn } from "@/lib/utils";

const searchResponse = z.object({
  hits: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      source: z.string(),
      license: z.string(),
      readiness: z.enum(["ready", "needs_review", "unavailable"]),
      engine: z.string().optional(),
      previewUrl: z.string().optional(),
      size: z.number().optional(),
      description: z.string().optional(),
    }),
  ),
  nextCursor: z.union([z.string(), z.null()]),
});

const catalogueResponse = z.object({
  assets: z.array(searchResponse.shape.hits.element),
  engines: z.array(z.string()),
});

const importResult = z.object({
  path: z.string(),
  bytes: z.number(),
  appended: z.boolean(),
});

const scaffoldResult = z.object({
  engine: z.string(),
  path: z.string(),
  files: z.array(z.string()),
});

const commandResult = z.object({
  command: z.string(),
  targetPath: z.string(),
  exitCode: z.number(),
  stdout: z.string(),
  stderr: z.string(),
});

type GameAsset = z.infer<typeof searchResponse.shape.hits.element>;

function readinessLabel(asset: GameAsset): string {
  if (asset.readiness === "ready") return "Ready to import";
  if (asset.readiness === "needs_review") return "Needs licence review";
  return "Not licensed for import";
}

function readinessClass(asset: GameAsset): string {
  if (asset.readiness === "ready")
    return "text-emerald-700 dark:text-emerald-400";
  if (asset.readiness === "needs_review")
    return "text-amber-700 dark:text-amber-400";
  return "text-destructive";
}

function readinessIcon(asset: GameAsset) {
  if (asset.readiness === "ready") return IconShieldCheck;
  if (asset.readiness === "needs_review") return IconAlertTriangle;
  return IconAlertTriangle;
}

export function StudioAssets({ agentId }: { agentId?: string }) {
  if (!agentId) {
    return (
      <section className="flex h-full min-h-0 flex-col items-center justify-center p-4 text-center">
        <IconDeviceGamepad2
          className="mb-2 size-6 text-muted-foreground"
          aria-hidden
        />
        <p className="text-sm text-muted-foreground">
          Select a Bot to work with game assets.
        </p>
      </section>
    );
  }
  return <Assets key={agentId} agentId={agentId} />;
}

function Assets({ agentId }: { agentId: string }) {
  const [query, setQuery] = useState("");
  const [engine, setEngine] = useState<"threejs" | "godot" | "">("");
  const [targetPath, setTargetPath] = useState("");
  const [buildCommand, setBuildCommand] = useState("");
  const [exportCommand, setExportCommand] = useState("");
  const [notice, setNotice] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  const catalogue = useQuery({
    queryKey: ["studio-assets-catalogue", agentId],
    queryFn: async () => {
      const response = await client(
        `/api/computers/${encodeURIComponent(agentId)}/assets/catalogue`,
        { fallback: "Couldn't load the asset catalogue." },
      );
      return catalogueResponse.parse(await response.json());
    },
    retry: false,
  });

  const search = useQuery({
    queryKey: ["studio-assets-search", agentId, query, engine],
    queryFn: async () => {
      const response = await client(
        `/api/computers/${encodeURIComponent(agentId)}/assets/search?q=${encodeURIComponent(query)}${
          engine ? `&engine=${encodeURIComponent(engine)}` : ""
        }`,
        { fallback: "Couldn't search assets." },
      );
      return searchResponse.parse(await response.json());
    },
    enabled: Boolean(query.trim()),
    retry: false,
  });

  const assets =
    search.data ??
    (catalogue.data ? { hits: catalogue.data.assets, nextCursor: null } : null);
  const supportedEngines = catalogue.data?.engines ?? [];

  const handleImport = async (asset: GameAsset) => {
    setNotice(null);
    setLoading(true);
    try {
      const response = await client(
        `/api/computers/${encodeURIComponent(agentId)}/assets/import`,
        {
          method: "POST",
          body: { assetId: asset.id, targetPath },
          fallback: "Couldn't import this asset.",
        },
      );
      const result = importResult.parse(await response.json());
      setNotice({
        kind: "ok",
        text: `Imported ${asset.name} to ${result.path}.`,
      });
    } catch (caught) {
      setNotice({
        kind: "error",
        text:
          caught instanceof Error
            ? caught.message
            : "Couldn't import this asset.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleScaffold = async () => {
    if (!engine) {
      setNotice({ kind: "error", text: "Choose Three.js or Godot first." });
      return;
    }
    setNotice(null);
    setLoading(true);
    try {
      const response = await client(
        `/api/computers/${encodeURIComponent(agentId)}/projects/scaffold`,
        {
          method: "POST",
          body: { engine, targetPath },
          fallback: "Couldn't scaffold the project.",
        },
      );
      const result = scaffoldResult.parse(await response.json());
      setNotice({
        kind: "ok",
        text: `Scaffolded ${result.engine} project at ${result.path} (${result.files.length} files).`,
      });
    } catch (caught) {
      setNotice({
        kind: "error",
        text:
          caught instanceof Error
            ? caught.message
            : "Couldn't scaffold the project.",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRun = async (kind: "build" | "export") => {
    setNotice(null);
    setLoading(true);
    try {
      const response = await client(
        `/api/computers/${encodeURIComponent(agentId)}/${kind}`,
        {
          method: "POST",
          body: {
            command: kind === "build" ? buildCommand : exportCommand,
            targetPath,
          },
          fallback: `Couldn't run ${kind}.`,
        },
      );
      const result = commandResult.parse(await response.json());
      setNotice({
        kind: "ok",
        text: `${kind === "build" ? "Build" : "Export"} finished with exit ${result.exitCode}.`,
      });
    } catch (caught) {
      setNotice({
        kind: "error",
        text:
          caught instanceof Error ? caught.message : `Couldn't run ${kind}.`,
      });
    } finally {
      setLoading(false);
    }
  };

  const hits = assets?.hits ?? [];
  const filtered = hits.filter((asset) => !engine || asset.engine === engine);

  return (
    <section
      aria-label="Game assets"
      className="flex h-full min-h-0 flex-col gap-3 overflow-y-auto p-4"
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-card/80 px-3 py-2 backdrop-blur-sm">
          <div className="flex items-center gap-2">
            <IconDeviceGamepad2 className="size-4 text-primary" aria-hidden />
            <h2 className="text-sm font-semibold text-foreground">
              Game assets
            </h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Only {supportedEngines.join(" and ")} are scaffolded.
          </p>
        </div>

        {/* Search */}
        <div className="flex flex-col gap-2">
          <label
            htmlFor="studio-asset-search"
            className="flex items-center gap-2 rounded-full border bg-background px-4"
          >
            <IconSearch
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground"
            />
            <Input
              id="studio-asset-search"
              aria-label="Search licensed assets"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search assets (e.g. grid, tileset, godot)…"
              className="h-8 w-full min-w-0 bg-transparent outline-none"
            />
          </label>
          {query.trim() && (
            <p className="text-xs text-muted-foreground">
              {hits.length === 0
                ? "No licensed assets match."
                : `${filtered.length} asset${filtered.length !== 1 ? "s" : ""} match.`}
            </p>
          )}
        </div>

        {/* Results */}
        <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
          {query.trim() && search.isPending && <p role="status">Searching…</p>}
          {search.isError && (
            <div
              role="alert"
              className="rounded border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
            >
              {search.error.message}
            </div>
          )}
          {!search.isError &&
            (!query.trim() || !search.isPending) &&
            (!query.trim() || filtered.length > 0) && (
              <ul className="space-y-1">
                {filtered.map((asset) => (
                  <li
                    key={asset.id}
                    className="flex flex-col gap-1 rounded border p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <IconFileCode
                          className="size-3.5 shrink-0 text-muted-foreground"
                          aria-hidden
                        />
                        <span className="font-medium">{asset.name}</span>
                        {asset.engine && (
                          <span className="rounded border px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                            {asset.engine}
                          </span>
                        )}
                      </div>
                      <span
                        className={cn(
                          "text-xs font-medium",
                          readinessClass(asset),
                        )}
                      >
                        {readinessLabel(asset)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-1">
                      <span aria-hidden>{asset.source}</span>{" "}
                      <span>{asset.license}</span>
                    </p>
                    {asset.description && (
                      <p className="text-[10px] text-muted-foreground line-clamp-2">
                        {asset.description}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                      <span className="text-[10px] text-muted-foreground">
                        {asset.size !== undefined
                          ? `${(asset.size / 1024).toFixed(1)} KB`
                          : "—"}
                      </span>
                      {asset.readiness === "ready" && targetPath.trim() && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={loading}
                          onClick={() => void handleImport(asset)}
                        >
                          Import
                        </Button>
                      )}
                      {asset.readiness !== "ready" && (
                        <Button size="sm" variant="outline" disabled>
                          {asset.readiness === "needs_review"
                            ? "Review licence"
                            : "Not licensed"}
                        </Button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
        </div>
      </div>

      {/* Import / scaffold controls */}
      <div className="border-t border-border pt-3 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Target path"
            value={targetPath}
            onChange={(event) => setTargetPath(event.target.value)}
            placeholder="Target path in workspace (e.g. assets/grid.js)"
            className="h-8 min-w-0"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={loading || !hits.some((a) => a.readiness === "ready")}
            onClick={() => {
              const match = hits.find((a) => a.readiness === "ready");
              if (match) void handleImport(match);
            }}
          >
            Import top result
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={engine}
            onValueChange={(value) => setEngine(value ?? "")}
          >
            <SelectTrigger className="w-[160px]" aria-label="Engine">
              <SelectValue placeholder="Choose engine" />
            </SelectTrigger>
            <SelectContent>
              {supportedEngines.map((e) => (
                <SelectItem key={e} value={e}>
                  {e}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            variant="outline"
            disabled={loading || !engine || !targetPath.trim()}
            onClick={handleScaffold}
          >
            Scaffold project
          </Button>
        </div>
      </div>

      {/* Build / export */}
      <div className="border-t border-border pt-3 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Build command"
            value={buildCommand}
            onChange={(event) => setBuildCommand(event.target.value)}
            placeholder="Build command (e.g. npm run build)"
            className="h-8 min-w-0"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={loading || !buildCommand.trim() || !targetPath.trim()}
            onClick={() => void handleRun("build")}
          >
            Build
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            aria-label="Export command"
            value={exportCommand}
            onChange={(event) => setExportCommand(event.target.value)}
            placeholder="Web export command (e.g. npm run build && cp -r dist ../export)"
            className="h-8 min-w-0"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={loading || !exportCommand.trim() || !targetPath.trim()}
            onClick={() => void handleRun("export")}
          >
            Web export
          </Button>
        </div>
      </div>

      {notice && (
        <div
          className={cn(
            "rounded border p-3 text-xs",
            notice.kind === "ok"
              ? "border-emerald-500/50 bg-emerald-500/10 text-emerald-700"
              : "border-destructive/50 bg-destructive/10 text-destructive",
          )}
        >
          {notice.text}
        </div>
      )}
    </section>
  );
}
