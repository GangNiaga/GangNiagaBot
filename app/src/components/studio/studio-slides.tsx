import {
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconChevronUp,
  IconDownload,
  IconEdit,
  IconEye,
  IconFile,
  IconFolder,
  IconPlus,
  IconTrash,
  IconX,
} from "@/components/edition/niaga-icons";
import { useCallback, useState } from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type Slide = {
  id: string;
  title: string;
  body?: string;
  notes?: string;
  imageUrl?: string;
};

export type SlideDeckProps = {
  title: string;
  slides: Slide[];
  onExport?: (pptxBytes: Uint8Array) => Promise<void>;
  /** Attach the last exported deck to a library folder. */
  onAttachToLibrary?: (input: {
    folderId: string;
    artifactId: string;
    name: string;
  }) => Promise<void>;
  /** Library folders offered as quick-pick targets when attaching. */
  folders?: { id: string; name: string }[];
  onAddSlide?: () => void;
  onDeleteSlide?: (id: string) => void;
  onMoveSlide?: (id: string, direction: "up" | "down") => void;
  onUpdateSlide?: (id: string, patch: Partial<Slide>) => Promise<void>;
  onInitTemplate?: (kind: "blank" | "title-content") => void;
};

export function SlideDeck({
  title,
  slides,
  onExport,
  onAttachToLibrary,
  folders,
  onAddSlide,
  onDeleteSlide,
  onMoveSlide,
  onUpdateSlide,
  onInitTemplate,
}: SlideDeckProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [presenterView, setPresenterView] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const [editing, setEditing] = useState(false);
  const [lastExport, setLastExport] = useState<{
    artifactId: string;
    name: string;
    bytes: Uint8Array;
  } | null>(null);
  const [folderId, setFolderId] = useState("");
  const [attaching, setAttaching] = useState(false);
  const [attached, setAttached] = useState(false);
  const [attachError, setAttachError] = useState("");

  const slide = slides[currentIndex];
  const total = slides.length;

  const goTo = useCallback(
    (index: number) => {
      setCurrentIndex(() => Math.max(0, Math.min(total - 1, index)));
    },
    [total],
  );

  const next = useCallback(() => goTo(currentIndex + 1), [currentIndex, goTo]);
  const prev = useCallback(() => goTo(currentIndex - 1), [currentIndex, goTo]);

  const moveSlide = useCallback(
    (direction: "up" | "down") => {
      if (!onMoveSlide) return;
      const target = direction === "up" ? currentIndex - 1 : currentIndex + 1;
      if (target < 0 || target >= total) return;
      const current = slides[currentIndex];
      if (!current) return;
      onMoveSlide(current.id, direction);
    },
    [currentIndex, total, slides, onMoveSlide],
  );

  const handleExport = useCallback(async () => {
    if (!onExport) return;
    setExporting(true);
    setExportError("");
    setAttachError("");
    try {
      const response = await fetch("/api/library/slides/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, slides }),
      });
      if (!response.ok) {
        setExportError("Failed to export slide deck.");
        setLastExport(null);
        return;
      }
      const payload = (await response.json()) as {
        artifactId: string;
        name: string;
        bytesBase64: string;
      };
      const bytes = base64ToBytes(payload.bytesBase64);
      await onExport(bytes);
      setLastExport({
        artifactId: payload.artifactId,
        name: payload.name,
        bytes,
      });
      setFolderId("");
      setAttached(false);
    } catch {
      setExportError("Failed to export slide deck.");
      setLastExport(null);
    } finally {
      setExporting(false);
    }
  }, [onExport, title, slides]);

  const handleAttach = useCallback(async () => {
    if (!lastExport || !onAttachToLibrary) return;
    const targetFolder = folderId.trim();
    if (!targetFolder) {
      setAttachError("Choose a library folder first.");
      return;
    }
    setAttaching(true);
    setAttachError("");
    try {
      await onAttachToLibrary({
        folderId: targetFolder,
        artifactId: lastExport.artifactId,
        name: lastExport.name,
      });
      setAttached(true);
    } catch {
      setAttachError("Failed to attach to library. Try again.");
    } finally {
      setAttaching(false);
    }
  }, [lastExport, onAttachToLibrary, folderId]);

  const handleUpdate = useCallback(
    (field: keyof Slide, value: string) => {
      if (!slide || !onUpdateSlide) return;
      void onUpdateSlide(slide.id, { [field]: value });
    },
    [slide, onUpdateSlide],
  );

  const deckContent = (
    <section
      className="flex h-full w-full flex-col bg-background text-foreground"
      aria-label="Slide deck"
    >
      <header className="flex shrink-0 items-center justify-between border-b border-border px-4 py-2 bg-card/80 backdrop-blur-sm">
        <h2 className="text-sm font-medium">{title}</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={total === 0 || currentIndex === 0 || presenterView}
            onClick={prev}
            aria-label="Previous slide"
            className="flex size-7 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted"
          >
            <IconChevronLeft className="size-3.5" />
          </button>
          <span className="text-xs font-mono text-muted-foreground">
            {currentIndex + 1} / {total}
          </span>
          <button
            type="button"
            disabled={
              total === 0 || currentIndex === total - 1 || presenterView
            }
            onClick={next}
            aria-label="Next slide"
            className="flex size-7 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted"
          >
            <IconChevronRight className="size-3.5" />
          </button>
          {total === 0 ? (
            <>
              <button
                type="button"
                onClick={() => onInitTemplate?.("blank")}
                aria-label="Init blank deck"
                className="flex size-7 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted"
              >
                <IconFile className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onInitTemplate?.("title-content")}
                aria-label="Init title and content deck"
                className="flex size-7 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted"
              >
                <IconPlus className="size-3.5" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                disabled={total <= 1}
                onClick={() => moveSlide("up")}
                aria-label="Move slide up"
                className="flex size-7 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted"
              >
                <IconChevronUp className="size-3.5" />
              </button>
              <button
                type="button"
                disabled={total <= 1 || currentIndex === total - 1}
                onClick={() => moveSlide("down")}
                aria-label="Move slide down"
                className="flex size-7 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted"
              >
                <IconChevronDown className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (slide) onDeleteSlide?.(slide.id);
                }}
                aria-label="Delete slide"
                className="flex size-7 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted"
              >
                <IconTrash className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onAddSlide?.()}
                aria-label="Add slide"
                className="flex size-7 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted"
              >
                <IconPlus className="size-3.5" />
              </button>
            </>
          )}
          {onExport && (
            <button
              type="button"
              disabled={exporting}
              onClick={handleExport}
              aria-label={exporting ? "Exporting…" : "Export to PPTX"}
              className="flex min-w-7 h-7 px-1.5 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted"
            >
              {exporting ? "Exporting…" : <IconDownload className="size-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => setPresenterView(!presenterView)}
            aria-label={
              presenterView ? "Exit presenter view" : "Enter presenter view"
            }
            className="flex size-7 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted"
          >
            <IconEye className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setEditing(!editing)}
            aria-label={editing ? "Hide slide editor" : "Edit slide"}
            className="flex size-7 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted"
          >
            <IconEdit className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {}}
            aria-label="Close deck"
            className="flex size-7 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted"
          >
            <IconX className="size-3.5" />
          </button>
        </div>
      </header>

      {exportError && (
        <p
          role="alert"
          className="px-4 py-2 text-xs text-destructive border-b border-border"
        >
          {exportError}
        </p>
      )}

      <div className="flex-1 flex items-center justify-center bg-muted/10 p-4 overflow-auto">
        {slides.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-muted-foreground">
            <IconFile className="size-12 opacity-30" />
            <p className="mt-2 text-sm">No slides in deck.</p>
            {onInitTemplate && (
              <p className="mt-1 text-xs text-muted-foreground">
                Choose a template to init the deck.
              </p>
            )}
          </div>
        ) : (
          <section
            className="relative w-full max-w-[720px] aspect-[16/9] bg-white rounded-xl border border-border shadow-lg overflow-hidden"
            aria-roledescription="slide"
            aria-label={`Slide ${currentIndex + 1}: ${slide?.title ?? ""}`}
          >
            <div className="absolute inset-0 bg-blue-50/20">
              <div className="absolute inset-0 bg-gradient-to-b from-blue-100/30 to-transparent" />
            </div>
            <div className="absolute top-4 left-4 right-4 p-4 pointer-events-none">
              <h3 className="text-xl font-semibold text-foreground tracking-tight">
                {slide?.title}
              </h3>
            </div>
            {slide?.body && (
              <div className="absolute bottom-12 left-8 right-8 p-4 pointer-events-none">
                <p className="text-sm text-muted-foreground leading-relaxed line-clamp-4 overflow-hidden">
                  {slide.body}
                </p>
              </div>
            )}
            {slide?.imageUrl && (
              <div className="absolute inset-0 flex items-center justify-center">
                <img
                  src={slide.imageUrl}
                  alt={slide.title}
                  className="max-h-full max-w-full object-contain"
                  loading="lazy"
                  decoding="async"
                />
              </div>
            )}
          </section>
        )}
      </div>

      {editing && total > 0 && (
        <section
          className="border-t border-border bg-card p-4 space-y-3"
          aria-label="Slide editor"
        >
          <div className="space-y-2">
            <label
              htmlFor="slide-editor-title"
              className="text-xs font-semibold text-muted-foreground uppercase tracking-wider"
            >
              Title
            </label>
            <Input
              id="slide-editor-title"
              aria-label="Slide title"
              defaultValue={slide?.title ?? ""}
              onChange={(e) => handleUpdate("title", e.target.value)}
              className="text-xs"
            />
          </div>
          <div className="space-y-2">
            <label
              htmlFor="slide-editor-body"
              className="text-xs font-semibold text-muted-foreground uppercase tracking-wider"
            >
              Body
            </label>
            <Input
              id="slide-editor-body"
              aria-label="Slide body"
              defaultValue={slide?.body ?? ""}
              onChange={(e) => handleUpdate("body", e.target.value)}
              className="text-xs"
            />
          </div>
          <div className="space-y-2">
            <label
              htmlFor="slide-editor-notes"
              className="text-xs font-semibold text-muted-foreground uppercase tracking-wider"
            >
              Speaker notes
            </label>
            <Input
              id="slide-editor-notes"
              aria-label="Slide speaker notes"
              defaultValue={slide?.notes ?? ""}
              onChange={(e) => handleUpdate("notes", e.target.value)}
              className="text-xs"
            />
          </div>
          <div className="space-y-2">
            <label
              htmlFor="slide-editor-image"
              className="text-xs font-semibold text-muted-foreground uppercase tracking-wider"
            >
              Image URL
            </label>
            <Input
              id="slide-editor-image"
              aria-label="Slide image URL"
              defaultValue={slide?.imageUrl ?? ""}
              onChange={(e) => handleUpdate("imageUrl", e.target.value)}
              className="text-xs"
            />
          </div>
        </section>
      )}

      {lastExport && (
        <section
          className="border-t border-border bg-card p-4 space-y-2"
          aria-label="Attach exported deck to Library"
        >
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Attach to Library
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {folders?.length ? (
              folders.map((folder) => (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => setFolderId(folder.id)}
                  aria-pressed={folderId === folder.id}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition",
                    folderId === folder.id
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-muted/40 text-muted-foreground hover:text-foreground",
                  )}
                >
                  <IconFolder className="size-3.5" aria-hidden /> {folder.name}
                </button>
              ))
            ) : (
              <Input
                aria-label="Library folder id"
                placeholder="Folder id…"
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                className="text-xs min-w-[120px]"
              />
            )}
            <button
              type="button"
              disabled={attaching || !folderId.trim() || !onAttachToLibrary}
              onClick={handleAttach}
              aria-label="Attach to library"
              className="flex size-7 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted disabled:opacity-50"
            >
              {attaching ? "Attaching…" : <IconDownload className="size-3.5" />}
            </button>
          </div>
          {attachError && (
            <p role="alert" className="text-xs text-destructive">
              {attachError}
            </p>
          )}
          {attached && (
            <p className="text-xs text-emerald-700">Attached to library.</p>
          )}
        </section>
      )}
    </section>
  );

  const presenterContent = (
    <section
      className="flex h-full w-full flex-col bg-background text-foreground"
      aria-label="Presenter view"
    >
      <header className="flex shrink-0 items-center justify-between border-b border-border px-4 py-2 bg-card/80 backdrop-blur-sm">
        <h2 className="text-sm font-medium">{title} — Presenter View</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={total === 0 || currentIndex === 0}
            onClick={prev}
            aria-label="Previous slide"
            className="flex size-7 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted"
          >
            <IconChevronLeft className="size-3.5" />
          </button>
          <button
            type="button"
            disabled={total === 0 || currentIndex === total - 1}
            onClick={next}
            aria-label="Next slide"
            className="flex size-7 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted"
          >
            <IconChevronRight className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setPresenterView(false)}
            aria-label="Exit presenter view"
            className="flex size-7 items-center justify-center rounded-md border border-border text-xs text-foreground transition hover:bg-muted"
          >
            <IconX className="size-3.5" />
          </button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden">
        <section
          className="flex-1 border-r border-border bg-muted/5 p-4 overflow-y-auto"
          aria-label="Current and next slide preview"
        >
          <div className="mb-4">
            <span className="text-xs font-mono text-muted-foreground">
              Current ({currentIndex + 1} / {total})
            </span>
            <div className="relative h-32 w-full rounded-lg border border-border bg-white overflow-hidden mt-1">
              {slides.length === 0 ? (
                <div className="flex h-full items-center justify-center text-muted-foreground text-sm">
                  No slides
                </div>
              ) : (
                <div className="absolute inset-0 bg-blue-50/20" />
              )}
              <div className="absolute top-2 left-2 right-2 p-2 pointer-events-none">
                <p className="text-sm font-semibold truncate">{slide?.title}</p>
              </div>
            </div>
          </div>
          {currentIndex + 1 < total && (
            <div>
              <span className="text-xs font-mono text-muted-foreground">
                Next ({currentIndex + 2} / {total})
              </span>
              <div className="relative h-32 w-full rounded-lg border border-border bg-white overflow-hidden mt-1">
                <div className="absolute inset-0 bg-amber-50/20" />
                <div className="absolute top-2 left-2 right-2 p-2 pointer-events-none">
                  <p className="text-sm font-semibold truncate">
                    {slides[currentIndex + 1]?.title}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>

        <section
          className="flex-1 bg-background p-6 overflow-y-auto"
          aria-label="Speaker notes"
        >
          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
            Speaker notes
          </h3>
          {slide?.notes ? (
            <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">
              {slide.notes}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground italic">
              No speaker notes for this slide.
            </p>
          )}
        </section>
      </div>
    </section>
  );

  return presenterView ? presenterContent : deckContent;
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
