import {
  IconEdit,
  IconFileText,
  IconRefresh,
  IconSubtitles,
  IconX,
} from "@/components/edition/niaga-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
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
import { Select } from "@/components/ui/select";
import { client } from "@/lib/client";

type TranscriptsPaneProps = {
  projectId: string;
};

type TranscriptWord = {
  word: string;
  start: number;
  end: number;
};

type TranscriptSegment = {
  text: string;
  start: number;
  end: number;
  words?: TranscriptWord[];
};

type TranscriptStatus = "pending" | "completed" | "failed";

type Transcript = {
  transcriptId: string;
  projectId: string;
  mediaEntryId: string | null;
  revision: number;
  transcript: string;
  words: TranscriptWord[];
  segments: TranscriptSegment[];
  status: TranscriptStatus;
  createdAt: string;
  updatedAt: string;
};

// Zod schemas for API boundary narrowing
const transcriptSchema = z.object({
  transcriptId: z.string(),
  projectId: z.string(),
  mediaEntryId: z.union([z.string(), z.null()]),
  revision: z.number(),
  transcript: z.string(),
  words: z.array(
    z.object({ word: z.string(), start: z.number(), end: z.number() }),
  ),
  segments: z.array(
    z.object({
      text: z.string(),
      start: z.number(),
      end: z.number(),
      words: z
        .array(
          z.object({ word: z.string(), start: z.number(), end: z.number() }),
        )
        .optional(),
    }),
  ),
  status: z.enum(["pending", "completed", "failed"]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/**
 * GET /api/library/projects/:projectId/transcripts responds with a
 * `{ transcripts: [...] }` envelope, so the list payload is parsed separately
 * from the single-transcript schema used by import/edit responses.
 */
const transcriptListSchema = z.object({
  transcripts: z.array(transcriptSchema),
});

type ParsedTranscript = z.infer<typeof transcriptSchema>;

const transcriptImportSchema = z.object({
  transcript: z.string(),
  words: z
    .array(z.object({ word: z.string(), start: z.number(), end: z.number() }))
    .optional(),
  segments: z
    .array(
      z.object({
        text: z.string(),
        start: z.number(),
        end: z.number(),
        words: z
          .array(
            z.object({ word: z.string(), start: z.number(), end: z.number() }),
          )
          .optional(),
      }),
    )
    .optional(),
  sensitive: z.boolean().default(false),
  consentGranted: z.boolean().default(false),
});

function formatTime(seconds: number): string {
  const totalMs = Math.round(seconds * 1000);
  const minutes = Math.floor(totalMs / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;
  return (
    String(minutes).padStart(2, "0") +
    ":" +
    String(secs).padStart(2, "0") +
    "." +
    String(millis).padStart(3, "0")
  );
}

export function StudioTranscriptsPane({ projectId }: TranscriptsPaneProps) {
  const [transcripts, setTranscripts] = useState<Transcript[]>([]);
  const [activeTranscriptId, setActiveTranscriptId] = useState<string | null>(
    null,
  );
  const [activeTranscript, setActiveTranscript] = useState<Transcript | null>(
    null,
  );
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [subtitleOpen, setSubtitleOpen] = useState(false);
  const [subtitleFormat, setSubtitleFormat] = useState<"srt" | "vtt">("srt");
  const [subtitleResult, setSubtitleResult] = useState<string | null>(null);
  const draftRef = useRef<HTMLTextAreaElement | null>(null);

  const loadTranscripts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await client(
        `/api/library/projects/${encodeURIComponent(projectId)}/transcripts`,
        { method: "GET", fallback: "Couldn't load transcripts." },
      );
      const raw = await response.json();
      const parsed = transcriptListSchema.safeParse(raw);
      if (!parsed.success) {
        setError("Invalid transcript data received from server.");
        setTranscripts([]);
      } else {
        setTranscripts(parsed.data.transcripts);
      }
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Failed to load transcripts.",
      );
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadTranscripts();
  }, [loadTranscripts]);

  const selectTranscript = useCallback((transcript: ParsedTranscript) => {
    setActiveTranscriptId(transcript.transcriptId);
    setActiveTranscript(transcript);
    setDraft(transcript.transcript);
    setEditing(false);
    setSubtitleResult(null);
  }, []);

  const importTranscript = useCallback(async () => {
    const value = draftRef.current?.value.trim();
    if (!value) return;
    setError(null);
    try {
      const response = await client(
        `/api/library/projects/${encodeURIComponent(projectId)}/transcripts`,
        {
          method: "POST",
          body: {
            transcript: value,
            words: [],
            segments: [],
          },
          fallback: "Couldn't import transcript.",
        },
      );
      const data = (await response.json()) as { transcript: Transcript };
      setTranscripts((prev) => [data.transcript, ...prev]);
      selectTranscript(data.transcript);
      setDraft("");
      draftRef.current?.focus();
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Failed to import transcript.",
      );
    }
  }, [projectId, selectTranscript]);

  const saveTranscript = useCallback(async () => {
    if (!activeTranscript) return;
    setError(null);
    try {
      const response = await client(
        `/api/library/transcripts/${encodeURIComponent(activeTranscript.transcriptId)}`,
        {
          method: "PATCH",
          body: {
            transcript: draft,
            words: activeTranscript.words,
            segments: activeTranscript.segments,
            expectedRevision: activeTranscript.revision,
          },
          fallback: "Couldn't save transcript.",
        },
      );
      const data = (await response.json()) as { transcript: Transcript };
      setActiveTranscript(data.transcript);
      setDraft(data.transcript.transcript);
      setEditing(false);
      void loadTranscripts();
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Failed to save transcript.",
      );
    }
  }, [activeTranscript, draft, loadTranscripts]);

  const generateSubtitles = useCallback(async () => {
    if (!activeTranscript) return;
    setError(null);
    try {
      const response = await client(
        `/api/library/transcripts/${encodeURIComponent(activeTranscript.transcriptId)}/subtitles`,
        {
          method: "POST",
          body: { format: subtitleFormat },
          fallback: "Couldn't generate subtitles.",
        },
      );
      const data = (await response.json()) as {
        subtitles: { content: string };
      };
      setSubtitleResult(data.subtitles.content);
      setSubtitleOpen(true);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Failed to generate subtitles.",
      );
    }
  }, [activeTranscript, subtitleFormat]);

  return (
    <section
      aria-label="Transcripts and subtitles"
      className="flex h-full min-h-0 flex-col overflow-hidden bg-background"
    >
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2 bg-sidebar/50">
        <div className="flex items-center gap-2">
          <IconSubtitles className="size-4 shrink-0" aria-hidden />
          <span className="font-medium text-sm">
            Transcripts &amp; Subtitles
          </span>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => setSubtitleOpen((open) => !open)}
        >
          {subtitleOpen ? (
            <IconX className="size-3.5" aria-hidden />
          ) : (
            <IconRefresh className="size-3.5" aria-hidden />
          )}
          {subtitleOpen ? "Hide Subtitles" : "Subtitles"}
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
        <div className="flex shrink-0 border-b border-border px-3 py-1">
          <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Transcripts
          </h2>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1">
          {loading ? (
            <p className="text-xs text-muted-foreground">
              Loading transcripts…
            </p>
          ) : transcripts.length === 0 ? (
            <p className="text-xs text-muted-foreground text-center py-4">
              No transcripts yet. Import a transcript to begin.
            </p>
          ) : (
            <ul className="space-y-0.5">
              {transcripts.map((t) => (
                <li key={t.transcriptId}>
                  <button
                    type="button"
                    onClick={() => selectTranscript(t)}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left transition",
                      activeTranscriptId === t.transcriptId
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-muted/50 text-foreground hover:bg-muted/80 border-transparent",
                    )}
                  >
                    <IconFileText className="size-3.5 shrink-0" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate">
                        r{t.revision} • {t.status}
                      </div>
                      <div className="text-[10px] text-muted-foreground truncate">
                        {t.words.length} words • {t.segments.length} segments
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex shrink-0 border-t border-border px-3 py-1 bg-sidebar/30">
          <div className="flex items-center gap-2">
            <IconEdit className="size-3.5 shrink-0" aria-hidden />
            <h2 className="text-xs font-semibold text-foreground uppercase tracking-wider">
              Import transcript
            </h2>
          </div>
        </div>
        <div className="p-3 space-y-2">
          <textarea
            ref={draftRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Paste transcript text here…"
            rows={4}
            className="w-full min-h-[80px] rounded-md border border-border bg-background px-2 py-1.5 font-mono text-xs outline-none focus:border-ring"
            aria-label="Transcript text"
          />
          <div className="flex items-center gap-2">
            <Button onClick={importTranscript} disabled={!draft.trim()}>
              Import
            </Button>
          </div>
        </div>
      </div>

      {activeTranscript && (
        <div className="flex-1 min-h-0 overflow-hidden flex-col border-t border-border">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-1 bg-sidebar/30">
            <div className="flex items-center gap-2">
              <IconFileText className="size-3.5 shrink-0" aria-hidden />
              <h2 className="text-xs font-semibold text-foreground uppercase tracking-wider">
                Transcript r{activeTranscript.revision}
              </h2>
            </div>
            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setEditing(true)}
                disabled={editing}
              >
                <IconEdit className="size-3" aria-hidden /> Edit
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={generateSubtitles}
                disabled={activeTranscript.segments.length === 0}
              >
                <IconSubtitles className="size-3" aria-hidden /> Subtitles
              </Button>
            </div>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2">
            <div className="text-xs text-muted-foreground">
              {activeTranscript.words.length} words •{" "}
              {activeTranscript.segments.length} segments • status{" "}
              <span className="font-medium">{activeTranscript.status}</span>
            </div>
            <div className="rounded-lg border border-border bg-muted/40 p-2 font-mono text-xs leading-relaxed">
              {editing ? (
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  rows={12}
                  className="w-full h-full rounded-none border-none bg-transparent focus:ring-0 outline-none"
                  aria-label="Edit transcript text"
                />
              ) : (
                activeTranscript.segments.map((segment) => (
                  <div
                    key={`${segment.start}-${segment.end}-${segment.text}`}
                    className="mb-1 last:mb-0"
                  >
                    <span className="text-[10px] text-muted-foreground/60 mr-2">
                      {formatTime(segment.start)} → {formatTime(segment.end)}
                    </span>
                    {segment.text}
                  </div>
                ))
              )}
            </div>
            {editing && (
              <div className="flex items-center gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditing(false);
                    setDraft(activeTranscript.transcript);
                  }}
                >
                  Cancel
                </Button>
                <Button onClick={saveTranscript} disabled={!draft.trim()}>
                  Save
                </Button>
              </div>
            )}
          </div>
        </div>
      )}

      <Dialog open={subtitleOpen} onOpenChange={setSubtitleOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Subtitles</DialogTitle>
            <DialogDescription>
              Generated from the loaded transcript segments.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-muted-foreground">Format</span>
              <Input
                value={subtitleFormat}
                onChange={(e) =>
                  setSubtitleFormat(e.target.value as "srt" | "vtt")
                }
                className="w-[100px] text-xs font-mono"
                aria-label="Subtitle format"
              />
            </div>
            <Button
              size="sm"
              onClick={generateSubtitles}
              disabled={
                !activeTranscript || activeTranscript.segments.length === 0
              }
            >
              Regenerate
            </Button>
          </div>
          {subtitleResult && (
            <div className="mt-3 rounded-lg border border-border bg-muted/40 p-2 font-mono text-xs whitespace-pre-wrap overflow-auto max-h-64">
              {subtitleResult}
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setSubtitleOpen(false)}
            >
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function cn(...classes: (string | boolean | undefined | null)[]): string {
  return classes.filter(Boolean).join(" ");
}
