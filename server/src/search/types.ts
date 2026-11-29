import type { ResourceRef } from "@openbot/shared/resource-ref";
import type { AccessContext } from "../access/context";

export type SearchSourceKind = "direct" | "group";

export interface SearchSourceAdapter {
  kind: SearchSourceKind;
  search(params: {
    ctx: AccessContext;
    query: string;
    cursor?: string;
    limit: number;
    signal: AbortSignal;
  }): Promise<SearchSourceResult>;
  isAvailable(ctx: AccessContext): Promise<boolean>;
}

export interface SearchSourceResult {
  hits: SearchHit[];
  nextCursor: string | null;
  unavailable: boolean;
  unavailableReason?: string;
  cursorSupported: boolean;
  paginationSupported: boolean;
  truncated: boolean;
  cancellationMode: "between-queries" | "none";
}

export interface SearchHit {
  ref: ResourceRef;
  title: string;
  snippet: string;
  sourceRevision: string;
}

export interface SearchPage {
  hits: SearchHit[];
  nextCursor: string | null;
  unavailableSources: string[];
  indexAsOf: null;
  truncated: boolean;
  paginationSupported: boolean;
}

export async function search(
  ctx: AccessContext,
  input: {
    query: string;
    cursor?: string;
    limit: number;
    kinds: readonly ("message" | "file")[];
  },
  signal: AbortSignal,
  adapters: ReadonlyArray<SearchSourceAdapter>,
): Promise<SearchPage> {
  if (signal.aborted) {
    const error = new Error("Search aborted") as Error & { name: "AbortError" };
    error.name = "AbortError";
    throw error;
  }

  const trimmedQuery = input.query.trim();
  if (trimmedQuery.length === 0) {
    return {
      hits: [],
      nextCursor: null,
      unavailableSources: ["Query must not be empty or whitespace"],
      indexAsOf: null,
      truncated: false,
      paginationSupported: false,
    };
  }
  if (trimmedQuery.length > 512) {
    return {
      hits: [],
      nextCursor: null,
      unavailableSources: ["Query exceeds maximum length of 512 characters"],
      indexAsOf: null,
      truncated: false,
      paginationSupported: false,
    };
  }
  const query = trimmedQuery;

  if (!Number.isFinite(input.limit) || !Number.isInteger(input.limit)) {
    return {
      hits: [],
      nextCursor: null,
      unavailableSources: ["Limit must be a finite integer between 1 and 50"],
      indexAsOf: null,
      truncated: false,
      paginationSupported: false,
    };
  }
  const limit = Math.min(Math.max(input.limit, 1), 50);

  if (input.cursor) {
    return {
      hits: [],
      nextCursor: null,
      unavailableSources: ["Cursor pagination not supported in this slice"],
      indexAsOf: null,
      truncated: false,
      paginationSupported: false,
    };
  }

  const results = await Promise.all(
    adapters
      .filter((a) =>
        input.kinds.includes(a.kind === "direct" ? "message" : "message"),
      )
      .map(async (adapter) => {
        if (!(await adapter.isAvailable(ctx))) {
          return {
            kind: adapter.kind,
            unavailable: true as const,
            reason: "Source unavailable",
          };
        }
        try {
          const result = await adapter.search({
            ctx,
            query,
            cursor: input.cursor,
            limit,
            signal,
          });
          if (result.unavailable) {
            return {
              kind: adapter.kind,
              unavailable: true as const,
              reason: result.unavailableReason,
            };
          }
          if (input.cursor && !result.cursorSupported) {
            return {
              kind: adapter.kind,
              unavailable: true as const,
              reason: "Cursor not supported by this source",
            };
          }
          return { kind: adapter.kind, ...result };
        } catch (error) {
          if (error instanceof Error && error.name === "AbortError") {
            throw error;
          }
          throw error;
        }
      }),
  );

  const hits: SearchHit[] = [];
  const unavailableSources: string[] = [];
  let anyTruncated = false;
  let anyPaginationSupported = false;

  for (const result of results) {
    if ("unavailable" in result && result.unavailable) {
      unavailableSources.push(`${result.kind}: ${result.reason}`);
    } else if ("hits" in result) {
      hits.push(...result.hits);
      if (result.truncated) anyTruncated = true;
      if (result.paginationSupported) anyPaginationSupported = true;
    }
  }

  // Preserve source-defined stable order (no global ranking)
  // Do not sort by sourceRevision or ref.kind

  let finalHits = hits;
  if (finalHits.length > limit) {
    finalHits = finalHits.slice(0, limit);
    anyTruncated = true;
  }

  return {
    hits: finalHits,
    nextCursor: null,
    unavailableSources,
    indexAsOf: null,
    truncated: anyTruncated,
    paginationSupported: anyPaginationSupported,
  };
}
