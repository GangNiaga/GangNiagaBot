import { useCallback, useEffect, useRef, useState } from "react";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { SearchKind, SearchPage } from "@/lib/search/types";
import {
  SEARCH_DEFAULT_LIMIT,
  validateLimit,
  validateQuery,
} from "@/lib/search/queries";

export type SearchDialogProps = {
  onSearch?: (results: SearchPage) => void;
  initialKinds?: readonly SearchKind[];
  language?: "en" | "bm";
};

function isSearchPage(body: unknown): body is SearchPage {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const page = body as Partial<SearchPage>;
  return (
    Array.isArray(page.hits) &&
    Array.isArray(page.unavailableSources) &&
    typeof page.paginationSupported === "boolean"
  );
}

export function SearchDialog({
  onSearch,
  initialKinds = ["message"],
  language = "en",
}: SearchDialogProps) {
  const [query, setQuery] = useState("");
  const [limit] = useState(SEARCH_DEFAULT_LIMIT);
  const [kinds, setKinds] = useState<readonly SearchKind[]>(initialKinds);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleSearch = useCallback(async () => {
    const queryValidation = validateQuery(query);
    const limitValidation = validateLimit(limit);
    if (!queryValidation.valid || !limitValidation.valid) {
      setError(queryValidation.error ?? limitValidation.error ?? null);
      return;
    }

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsLoading(true);
    setError(null);

    try {
      const parameters = new URLSearchParams({
        q: query.trim(),
        limit: String(limit),
        kinds: kinds.join(","),
      });
      const response = await fetch(`/api/search?${parameters.toString()}`, {
        credentials: "include",
        headers: { "Accept-Language": language },
        signal: controller.signal,
      });

      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const record =
          body && typeof body === "object"
            ? (body as { error?: unknown; unavailableSources?: unknown })
            : null;
        const unavailable = Array.isArray(record?.unavailableSources)
          ? record.unavailableSources
              .filter((entry): entry is string => typeof entry === "string")
              .map((entry) => entry.trim())
              .filter((entry) => entry.length > 0)
          : [];
        const message =
          record &&
          typeof record.error === "string" &&
          record.error.trim().length > 0
            ? record.error
            : unavailable.length > 0
              ? `Source unavailable: ${unavailable.join(", ")}`
              : "Search failed.";
        setError(message);
        return;
      }

      if (!isSearchPage(body)) {
        setError("Search returned an answer this screen cannot read.");
        return;
      }

      onSearch?.(body);
    } catch (caught) {
      if (caught instanceof Error && caught.name === "AbortError") return;
      setError("Search failed.");
    } finally {
      if (!controller.signal.aborted) {
        setIsLoading(false);
      }
    }
  }, [query, limit, kinds, language, onSearch]);

  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm">
            Search
          </Button>
        }
      />

      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Search</DialogTitle>
          <DialogDescription>
            Find messages and files across your workspaces
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <Input
            placeholder="Enter search query..."
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            disabled={isLoading}
            aria-label="Search queries"
          />

          {error ? (
            <p className="text-destructive text-sm" role="alert">
              {error}
            </p>
          ) : null}
        </DialogBody>

        <DialogFooter>
          <Button
            onClick={handleSearch}
            disabled={isLoading || !query.trim()}
            type="button"
          >
            {isLoading ? "Searching..." : "Search"}
          </Button>

          <Button
            onClick={() =>
              setKinds((previous) =>
                previous.includes("file") ? ["message"] : ["message", "file"],
              )
            }
            disabled={isLoading}
            type="button"
          >
            Kinds: {kinds.join(" + ")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
