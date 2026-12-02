import {
  IconFile,
  IconFolder,
  IconPlus,
} from "@/components/edition/niaga-icons";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { client } from "@/lib/client";
import { StudioTranscriptsPane } from "./studio-transcripts-pane";
import { StudioScenesPane } from "./studio-scenes-pane";

type Project = {
  id: string;
  name: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
};

type MediaItem = {
  entryId: string;
  projectId: string;
  entryType: "media";
  revision: number;
  provenance: {
    source: string;
    sourceRef: string;
    ingestedAt: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    sha256?: string;
  };
  fileGrants: Array<{
    grantId: string;
    scope: string;
    ownerId: string;
    resourceRefId: string;
    grantedAt: string;
    expiresAt?: string;
  }>;
  createdAt: string;
  updatedAt: string;
};

const SUPPORTED_EXTENSIONS = [
  ".mp4",
  ".webm",
  ".ogg",
  ".mov",
  ".mkv",
  ".mp3",
  ".wav",
  ".flac",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
];

function hasSupportedExtension(fileName: string): boolean {
  const dot = fileName.lastIndexOf(".");
  const ext = dot >= 0 ? fileName.slice(dot).toLowerCase() : "";
  return SUPPORTED_EXTENSIONS.includes(ext);
}

function cn(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function StudioProjectsPane() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [activeProject, setActiveProject] = useState<string | null>(null);
  const [media, setMedia] = useState<MediaItem[]>([]);
  const [view, setView] = useState<"media" | "transcripts" | "scenes">("media");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("");
  const [ingestOpen, setIngestOpen] = useState(false);
  const [ingestFileName, setIngestFileName] = useState("");
  const [ingestMimeType, setIngestMimeType] = useState("video/mp4");
  const [ingestSource, setIngestSource] = useState<
    "upload" | "import" | "capture"
  >("import");

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await client("/api/library/projects", {
        method: "GET",
        fallback: "Couldn't load projects.",
      });
      const data = (await response.json()) as { projects: Project[] };
      setProjects(data.projects ?? []);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Failed to load projects.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const createProject = useCallback(async () => {
    if (!createName.trim()) return;
    setError(null);
    try {
      const response = await client("/api/library/projects", {
        method: "POST",
        body: { name: createName.trim() },
        fallback: "Couldn't create project.",
      });
      const data = (await response.json()) as { project: Project };
      setProjects((prev) => [...prev, data.project]);
      setCreateName("");
      setCreateOpen(false);
      if (!activeProject) setActiveProject(data.project.id);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Failed to create project.",
      );
    }
  }, [createName, activeProject]);

  const loadMedia = useCallback(async (projectId: string) => {
    setLoading(true);
    setError(null);
    try {
      const response = await client(
        `/api/library/projects/${encodeURIComponent(projectId)}/media`,
        { method: "GET", fallback: "Couldn't load media." },
      );
      const data = (await response.json()) as { media: MediaItem[] };
      setMedia(data.media ?? []);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Failed to load media.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const ingestMedia = useCallback(async () => {
    if (!activeProject) return;
    if (!ingestFileName.trim()) return;
    if (!hasSupportedExtension(ingestFileName)) {
      setError(`Unsupported file type: "${ingestFileName}".`);
      return;
    }
    setError(null);
    try {
      const response = await client(
        `/api/library/projects/${encodeURIComponent(activeProject)}/media`,
        {
          method: "POST",
          body: {
            fileName: ingestFileName.trim(),
            mimeType: ingestMimeType,
            sizeBytes: 0,
            source: ingestSource,
            sourceRef: `studio-${Date.now()}`,
          },
          fallback: "Couldn't ingest media.",
        },
      );
      const data = (await response.json()) as { media: MediaItem };
      setMedia((prev) => [...prev, data.media]);
      setIngestFileName("");
      setIngestOpen(false);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Failed to ingest media.",
      );
    }
  }, [activeProject, ingestFileName, ingestMimeType, ingestSource]);

  const handleProjectSelect = (id: string) => {
    setActiveProject(id);
    setView("media");
    setMedia([]);
    void loadMedia(id);
  };

  return (
    <section
      aria-label="Video projects and media library"
      className="flex h-full min-h-0 flex-col overflow-hidden bg-background"
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2 bg-sidebar/50">
        <div className="flex items-center gap-2">
          <IconFile className="size-4 shrink-0" aria-hidden />
          <span className="font-medium text-sm">
            Video Projects &amp; Media
          </span>
        </div>
        <Button size="sm" variant="outline" onClick={() => setCreateOpen(true)}>
          <IconPlus className="size-3.5" aria-hidden /> New Project
        </Button>
      </header>

      {error && !ingestOpen && (
        <div className="px-3 py-2" role="alert">
          <div className="flex items-center gap-2 rounded bg-destructive/10 border border-destructive/20 px-2 py-1.5 text-xs text-destructive">
            {error}
          </div>
        </div>
      )}

      <div className="flex flex-1 min-h-0 overflow-hidden flex-col">
        <div className="flex shrink-0 border-b border-border px-3 py-1">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Projects
          </h2>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1">
          {loading ? (
            <p className="text-xs text-muted-foreground">Loading projects…</p>
          ) : projects.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">
              No projects yet. Create one to start building a media library.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {projects.map((project) => (
                <li key={project.id}>
                  <button
                    type="button"
                    onClick={() => handleProjectSelect(project.id)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left transition",
                      activeProject === project.id
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-muted/50 text-foreground hover:bg-muted/80 border-transparent",
                    )}
                  >
                    <IconFolder className="size-3.5 shrink-0" aria-hidden />
                    <span className="min-w-0 truncate">{project.name}</span>
                    <span className="ml-auto text-[10px] font-mono text-muted-foreground/60">
                      r{project.revision}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {activeProject && (
        <nav
          aria-label="Creative project tools"
          className="flex shrink-0 flex-wrap gap-1 border-t p-2"
        >
          {(["media", "transcripts", "scenes"] as const).map((tool) => (
            <Button
              key={tool}
              size="sm"
              variant={view === tool ? "default" : "outline"}
              aria-pressed={view === tool}
              onClick={() => setView(tool)}
            >
              {tool === "media"
                ? "Media"
                : tool === "transcripts"
                  ? "Transcripts"
                  : "Scenes"}
            </Button>
          ))}
        </nav>
      )}
      {activeProject && view === "transcripts" && (
        <div className="flex-1 min-h-0 overflow-auto">
          <StudioTranscriptsPane
            key={activeProject}
            projectId={activeProject}
          />
        </div>
      )}
      {activeProject && view === "scenes" && (
        <div className="flex-1 min-h-0 overflow-auto">
          <StudioScenesPane key={activeProject} projectId={activeProject} />
        </div>
      )}
      {activeProject && view === "media" && (
        <div className="flex flex-1 min-h-0 overflow-hidden flex-col border-t border-border">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-1 bg-sidebar/30">
            <div className="flex items-center gap-2">
              <IconFolder className="size-3.5 shrink-0" aria-hidden />
              <h2 className="text-xs font-semibold text-foreground uppercase tracking-wider">
                Media Library
              </h2>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setIngestOpen(true)}
              disabled={loading}
            >
              <IconPlus className="size-3.5" aria-hidden /> Add Media
            </Button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1">
            {loading ? (
              <p className="text-xs text-muted-foreground">Loading media…</p>
            ) : media.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-4">
                No media items yet. Add video, audio, or image files to this
                project.
              </p>
            ) : (
              <ul className="space-y-0.5">
                {media.map((item) => (
                  <li
                    key={item.entryId}
                    className="flex items-center gap-2 rounded border border-border/50 bg-muted/40 p-2"
                  >
                    <IconFile
                      className="size-3.5 shrink-0 text-muted-foreground"
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate">
                        {item.provenance.fileName}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {item.provenance.mimeType} •{item.provenance.source} • r
                        {item.revision}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Project</DialogTitle>
            <DialogDescription>
              Name your video project. Media items are stored inside it.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Input
              value={createName}
              onChange={(e) => setCreateName(e.target.value)}
              placeholder="Project name"
              aria-label="Project name"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
            >
              Cancel
            </Button>
            <Button onClick={createProject} disabled={!createName.trim()}>
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={ingestOpen} onOpenChange={setIngestOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Media</DialogTitle>
            <DialogDescription>
              Ingest a media file into this project. Unsupported file types are
              rejected.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input
              value={ingestFileName}
              onChange={(e) => setIngestFileName(e.target.value)}
              placeholder="file.mp4"
              aria-label="File name"
            />
            <Input
              value={ingestMimeType}
              onChange={(e) => setIngestMimeType(e.target.value)}
              placeholder="video/mp4"
              aria-label="MIME type"
            />
            <select
              value={ingestSource}
              onChange={(e) =>
                setIngestSource(
                  e.target.value as "upload" | "import" | "capture",
                )
              }
              className="h-7 rounded-md border border-border bg-transparent px-2 text-xs outline-none focus:border-ring"
              aria-label="Source"
            >
              <option value="import">Import</option>
              <option value="upload">Upload</option>
              <option value="capture">Capture</option>
            </select>
            {error && (
              <p role="alert" className="text-xs text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIngestOpen(false)}
            >
              Cancel
            </Button>
            <Button onClick={ingestMedia} disabled={!ingestFileName.trim()}>
              Ingest
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
