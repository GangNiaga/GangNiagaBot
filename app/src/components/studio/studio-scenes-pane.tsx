import { IconFrame, IconRefresh } from "@/components/edition/niaga-icons";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { client } from "@/lib/client";

type ScenesPaneProps = {
  projectId: string;
};

type Scene = {
  sceneId: string;
  projectId: string;
  mediaEntryId: string;
  start: number;
  end: number;
  thumbnail?: string;
  label?: string;
  createdAt: string;
};

export function StudioScenesPane({ projectId }: ScenesPaneProps) {
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mediaEntryId, setMediaEntryId] = useState("");

  const loadScenes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (mediaEntryId) params.append("mediaEntryId", mediaEntryId);
      const response = await client(
        `/api/library/projects/${encodeURIComponent(projectId)}/scenes?${params.toString()}`,
        { method: "GET", fallback: "Couldn't load scenes." },
      );
      const data = (await response.json()) as { scenes: Scene[] };
      setScenes(data.scenes ?? []);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Failed to load scenes.",
      );
    } finally {
      setLoading(false);
    }
  }, [projectId, mediaEntryId]);

  useEffect(() => {
    void loadScenes();
  }, [loadScenes]);

  return (
    <section
      aria-label="Scene contact sheet"
      className="flex h-full min-h-0 flex-col overflow-hidden bg-background"
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2 bg-sidebar/50">
        <div className="flex items-center gap-2">
          <IconFrame className="size-4 shrink-0" aria-hidden />
          <span className="font-medium text-sm">Scene Contact Sheet</span>
        </div>
        <Button size="sm" variant="outline" onClick={() => setMediaEntryId("")}>
          <IconRefresh className="size-3.5" aria-hidden /> Reset
        </Button>
      </header>

      {error && (
        <div className="px-3 py-2" role="alert">
          <div className="flex items-center gap-2 rounded bg-destructive/10 border border-destructive/20 px-2 py-1.5 text-xs text-destructive">
            {error}
          </div>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-hidden flex-col">
        <div className="flex shrink-0 border-b border-border px-3 py-1 bg-sidebar/30">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Media entry ID
            </span>
            <Input
              value={mediaEntryId}
              onChange={(e) => setMediaEntryId(e.target.value)}
              placeholder="media-entry-id"
              aria-label="Media entry ID"
              className="h-7 max-w-xs text-xs"
            />
            <Button
              size="sm"
              onClick={() => void loadScenes()}
              disabled={loading}
            >
              Refresh scenes
            </Button>
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1">
          {loading ? (
            <p className="text-xs text-muted-foreground">Loading scenes…</p>
          ) : scenes.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">
              No saved scenes for this selection. Automatic detection is not
              available from this panel.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              {scenes.map((scene) => (
                <div
                  key={scene.sceneId}
                  className="rounded-lg border border-border bg-muted/40 p-2 flex flex-col gap-1"
                >
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground font-mono">
                    <span>{scene.start.toFixed(2)}s</span>
                    <span>{scene.end.toFixed(2)}s</span>
                  </div>
                  <div className="flex-1 min-h-20 flex items-center justify-center rounded border border-border/30 bg-background/40 text-[10px] text-muted-foreground">
                    {scene.label ?? "Scene"}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                    <span>{scene.mediaEntryId.slice(0, 8)}…</span>
                    <span>r1</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
