import { useCallback, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ExtractionReviewPage } from "./extraction-review";
import {
  addFavoriteMutation,
  getFavoritesQuery,
  getRecentQuery,
  libraryFoldersQuery,
  librarySearchQuery,
  removeFavoriteMutation,
  removeRecentMutation,
  type LibraryFavorites,
  type LibraryFolder,
  type LibraryRecent,
  type LibrarySearchHit,
} from "@/lib/library/queries";
import { libraryOpenResourceMutation } from "@/lib/library/mutations";
import {
  fetchServerAccessContext,
  type AccessContext,
} from "@/lib/use-access-context";
import type { ResourceRef } from "@openbot/shared/resource-ref";

const DEFAULT_PERSONAL_ACCESS_CONTEXT: AccessContext = {
  actor: { id: "current-user", role: "member" },
  actorId: "current-user",
  scope: { kind: "personal", ownerUserId: "current-user" },
};

function getResourceRefId(ref: ResourceRef): string {
  switch (ref.kind) {
    case "attachment":
      return ref.attachmentId;
    case "computer-file":
      return `${ref.computerId}:${ref.path}`;
    case "message":
      return ref.messageId;
    case "group-message":
      return ref.messageId;
    default: {
      // Defensive fallback when untyped fixtures supply a legacy `{ id }` ref shape.
      const fallback = ref as Record<string, unknown>;
      return typeof fallback.id === "string" ? fallback.id : "resource";
    }
  }
}

export type LibraryHubTab = "files" | "extractions" | "knowledge";

export function LibraryPage({ autoLoad = false }: { autoLoad?: boolean } = {}) {
  const [activeTab, setActiveTab] = useState<LibraryHubTab>("files");
  const [extractionIdInput, setExtractionIdInput] = useState("ext-1");
  const [activeExtractionId, setActiveExtractionId] = useState("ext-1");
  const [accessContext, setAccessContext] = useState<AccessContext>(
    DEFAULT_PERSONAL_ACCESS_CONTEXT,
  );
  const [query, setQuery] = useState("");
  const [folders, setFolders] = useState<LibraryFolder[]>([]);
  const [hits, setHits] = useState<LibrarySearchHit[]>([]);
  const [unavailableSources, setUnavailableSources] = useState<string[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedResource, setSelectedResource] = useState<ResourceRef | null>(
    null,
  );
  const [openGuidance, setOpenGuidance] = useState<string | null>(null);
  const [favorites, setFavorites] = useState<LibraryFavorites[]>([]);
  const [recent, setRecent] = useState<LibraryRecent[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [retryAction, setRetryAction] = useState<(() => void) | null>(null);

  const loadWorkspaceOverview = useCallback(
    async (ctxOverride?: AccessContext) => {
      setIsLoading(true);
      setError(null);
      setRetryAction(null);
      try {
        let targetCtx = ctxOverride;
        if (!targetCtx) {
          const resolved =
            (await fetchServerAccessContext("company")) ??
            (await fetchServerAccessContext("personal"));
          if (!resolved?.scope) {
            throw new Error("Failed to load library access scope.");
          }
          targetCtx = {
            ...(resolved.actor ? { actor: resolved.actor } : {}),
            ...(resolved.actorId ? { actorId: resolved.actorId } : {}),
            scope: resolved.scope,
            ...(resolved.requestId ? { requestId: resolved.requestId } : {}),
          };
          setAccessContext(targetCtx);
        }

        const [fldsResult, favsResult, recsResult] = await Promise.allSettled([
          libraryFoldersQuery(targetCtx),
          getFavoritesQuery(targetCtx),
          getRecentQuery(targetCtx),
        ]);

        const failures: string[] = [];
        if (fldsResult.status === "fulfilled") {
          setFolders(fldsResult.value);
        } else {
          failures.push(
            fldsResult.reason instanceof Error
              ? fldsResult.reason.message
              : "Failed to fetch library folders",
          );
        }

        if (favsResult.status === "fulfilled") {
          setFavorites(favsResult.value);
        } else {
          failures.push(
            favsResult.reason instanceof Error
              ? favsResult.reason.message
              : "Failed to fetch favorites",
          );
        }

        if (recsResult.status === "fulfilled") {
          setRecent(recsResult.value);
        } else {
          failures.push(
            recsResult.reason instanceof Error
              ? recsResult.reason.message
              : "Failed to fetch recent items",
          );
        }

        if (failures.length > 0) {
          const savedCtx = targetCtx;
          setError(failures.join("; "));
          setRetryAction(() => () => void loadWorkspaceOverview(savedCtx));
        }
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : "Failed to load library workspace.",
        );
        setRetryAction(() => () => void loadWorkspaceOverview());
      } finally {
        setIsLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!autoLoad) return;
    void loadWorkspaceOverview();
  }, [autoLoad, loadWorkspaceOverview]);

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      if (e.origin && e.origin !== window.location.origin) return;
      if (
        e.data &&
        typeof e.data === "object" &&
        e.data.type === "access-context" &&
        e.data.context
      ) {
        setAccessContext(e.data.context as AccessContext);
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, []);

  const loadFolders = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setRetryAction(null);
    try {
      const result = await libraryFoldersQuery(accessContext);
      setFolders(result);
    } catch (caught) {
      setError(
        caught instanceof Error
          ? caught.message
          : "Failed to load library folders.",
      );
      setRetryAction(() => () => void loadFolders());
    } finally {
      setIsLoading(false);
    }
  }, [accessContext]);

  const loadSearch = useCallback(async () => {
    if (!query.trim()) return;
    setIsLoading(true);
    setError(null);
    try {
      const result = await librarySearchQuery(accessContext, {
        query: query.trim(),
      });
      setHits(result.hits);
      setUnavailableSources(result.unavailableSources);
    } catch (caught) {
      setError(
        caught instanceof Error ? caught.message : "Failed to search library.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [accessContext, query]);

  const handleSearch = useCallback(async () => {
    await loadSearch();
  }, [loadSearch]);

  const handleAddFavorite = useCallback(
    async (resourceRefId: string) => {
      setError(null);
      try {
        await addFavoriteMutation(accessContext, resourceRefId);
        const favs = await getFavoritesQuery(accessContext);
        setFavorites(favs);
      } catch (caught) {
        setError(
          caught instanceof Error ? caught.message : "Failed to add favorite.",
        );
      }
    },
    [accessContext],
  );

  const handleRemoveFavorite = useCallback(
    async (resourceRefId: string) => {
      setError(null);
      try {
        await removeFavoriteMutation(accessContext, resourceRefId);
        const favs = await getFavoritesQuery(accessContext);
        setFavorites(favs);
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : "Failed to remove favorite.",
        );
      }
    },
    [accessContext],
  );

  const handleRemoveRecent = useCallback(
    async (resourceRefId: string) => {
      setError(null);
      try {
        await removeRecentMutation(accessContext, resourceRefId);
        const recents = await getRecentQuery(accessContext);
        setRecent(recents);
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : "Failed to remove recent item.",
        );
      }
    },
    [accessContext],
  );

  const handleOpenResource = useCallback(
    async (ref: ResourceRef, intent: "read" | "download") => {
      setError(null);
      try {
        setSelectedResource(ref);
        const response = await libraryOpenResourceMutation(
          accessContext,
          ref,
          intent,
        );
        const payload = (await response.json().catch(() => null)) as {
          error?: string;
          guidance?: string;
        } | null;
        setOpenGuidance(payload?.error ?? payload?.guidance ?? null);
      } catch (caught) {
        setError(
          caught instanceof Error ? caught.message : "Failed to open resource.",
        );
      }
    },
    [accessContext],
  );

  return (
    <div className="p-4 max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-2xl font-bold">
            {accessContext.scope.kind === "company"
              ? "Library (Company)"
              : "Library (Personal)"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Unified Knowledge Hub: Documents, Field Extraction Review, SOP
            Skills &amp; Memory
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Library Hub sections"
          className="inline-flex items-center gap-1 rounded-lg border border-border bg-card p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "files"}
            onClick={() => setActiveTab("files")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
              activeTab === "files"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Documents &amp; Folders
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "extractions"}
            onClick={() => setActiveTab("extractions")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
              activeTab === "extractions"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Document Review
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "knowledge"}
            onClick={() => setActiveTab("knowledge")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
              activeTab === "knowledge"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Skills &amp; Memory
          </button>
        </div>
      </div>

      {activeTab === "extractions" ? (
        <section aria-label="Document Extraction Review" className="space-y-4">
          <div className="flex items-center gap-2">
            <Input
              value={extractionIdInput}
              onChange={(event) => setExtractionIdInput(event.target.value)}
              placeholder="Enter extraction ID (e.g. ext-1)"
              aria-label="Extraction ID"
            />
            <Button
              type="button"
              onClick={() =>
                setActiveExtractionId(extractionIdInput.trim() || "ext-1")
              }
            >
              Load Extraction
            </Button>
          </div>
          <ExtractionReviewPage
            extractionId={activeExtractionId}
            accessContext={accessContext}
          />
        </section>
      ) : activeTab === "knowledge" ? (
        <section
          aria-label="Company Skills and Memory"
          className="grid grid-cols-1 sm:grid-cols-2 gap-4"
        >
          <div className="rounded-lg border border-border bg-card p-4 space-y-2">
            <h2 className="text-lg font-semibold">
              Reusable SOPs &amp; Skills
            </h2>
            <p className="text-sm text-muted-foreground">
              Manage reusable SOP instructions and playbooks that Bots follow
              across conversations.
            </p>
            <Button
              variant="outline"
              size="sm"
              render={(props) => <Link {...props} to="/capabilities/skills" />}
            >
              Open Skills
            </Button>
          </div>
          <div className="rounded-lg border border-border bg-card p-4 space-y-2">
            <h2 className="text-lg font-semibold">Company &amp; Bot Memory</h2>
            <p className="text-sm text-muted-foreground">
              Inspect and curate facts, context, and preferences your Bots
              remember.
            </p>
            <Button
              variant="outline"
              size="sm"
              render={(props) => <Link {...props} to="/capabilities/memory" />}
            >
              Open Memory
            </Button>
          </div>
        </section>
      ) : (
        <div>
          {error ? (
            <div
              role="alert"
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive"
            >
              <span>{error}</span>
              {retryAction ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={retryAction}
                  disabled={isLoading}
                >
                  Retry
                </Button>
              ) : null}
            </div>
          ) : null}

          {/* Favorites section */}
          <div className="mb-6">
            <h2 className="text-xl font-medium mb-3">Favorites</h2>
            <div className="grid grid-cols-2 gap-3">
              {favorites.map((fav) => (
                <div
                  key={fav.resourceRefId}
                  className="flex items-center justify-between p-3 rounded border hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <span className="font-medium">{fav.resourceRefId}</span>
                  <button
                    type="button"
                    onClick={() => void handleRemoveFavorite(fav.resourceRefId)}
                    className="text-sm text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Recent section */}
          <div className="mb-6">
            <h2 className="text-xl font-medium mb-3">Recent</h2>
            <div className="grid grid-cols-2 gap-3">
              {recent.map((rec) => (
                <div
                  key={rec.resourceRefId}
                  className="flex items-center justify-between p-3 rounded border hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <span className="font-medium">{rec.resourceRefId}</span>
                  <button
                    type="button"
                    onClick={() => void handleRemoveRecent(rec.resourceRefId)}
                    className="text-sm text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Search section */}
          <div className="mb-6">
            <h2 className="text-xl font-medium mb-3">Search Library</h2>
            <Input
              placeholder="Search library..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              disabled={isLoading}
            />
            <Button
              onClick={() => void handleSearch()}
              disabled={isLoading || !query.trim()}
              className="mt-2"
            >
              Search
            </Button>
          </div>

          {/* Folders section */}
          {isLoading ? (
            <p>Loading folders...</p>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-xl font-medium">Folders</h2>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void loadFolders()}
                  disabled={isLoading}
                >
                  Load Folders
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {folders.map((folder) => (
                  <button
                    type="button"
                    key={folder.id}
                    onClick={() => {
                      setQuery(folder.name);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setQuery(folder.name);
                      }
                    }}
                    className="flex flex-col p-3 rounded border hover:bg-gray-100 dark:hover:bg-gray-800 cursor-pointer"
                  >
                    <span className="font-medium">{folder.name}</span>
                    <span className="text-sm text-gray-500 dark:text-gray-400">
                      Revision: {folder.revision}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {unavailableSources.length > 0 ? (
            <p className="mt-4 text-sm text-orange-600">
              Unavailable sources: {unavailableSources.join(", ")}
            </p>
          ) : null}

          {/* Search results */}
          {hits.length > 0 && (
            <div className="mt-6">
              <h2 className="text-xl font-medium mb-3">Results</h2>
              <div className="grid grid-cols-1 gap-3">
                {hits.map((hit) => {
                  const hitId = getResourceRefId(hit.ref);
                  return (
                    <div
                      key={`${hit.ref.kind}-${hitId}`}
                      className="flex items-start justify-between gap-3 p-3 rounded border hover:bg-gray-100 dark:hover:bg-gray-800"
                    >
                      <button
                        type="button"
                        className="flex-1 cursor-pointer"
                        onClick={() => void handleOpenResource(hit.ref, "read")}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            void handleOpenResource(hit.ref, "read");
                          }
                        }}
                      >
                        <span className="font-medium">{hit.title}</span>
                        <p className="text-sm text-gray-600 dark:text-gray-400 line-clamp-2">
                          {hit.snippet}
                        </p>
                        <span className="text-xs text-gray-400">
                          {hit.sourceRevision}
                        </span>
                      </button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleAddFavorite(hitId)}
                      >
                        Add to Favorites
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Open resource dialog */}
          <Dialog
            open={Boolean(selectedResource)}
            onOpenChange={(open) => {
              if (!open) {
                setSelectedResource(null);
                setOpenGuidance(null);
              }
            }}
          >
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Open Resource</DialogTitle>
                <DialogDescription>
                  {openGuidance ??
                    (selectedResource
                      ? `Requested access to ${selectedResource.kind} (${getResourceRefId(selectedResource)}).`
                      : "")}
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose
                  render={<Button variant="secondary">Close</Button>}
                />
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </div>
  );
}
