import type { SearchHit, SearchKind, SearchPage } from "./types";

export type { SearchHit, SearchKind, SearchPage };

export const SEARCH_MAX_QUERY_LENGTH = 512;
export const SEARCH_MIN_LENGTH = 1;
export const SEARCH_DEFAULT_LIMIT = 20;
export const SEARCH_LIMIT_MIN = 1;
export const SEARCH_LIMIT_MAX = 50;

export function validateQuery(query: string): {
  valid: boolean;
  error?: string;
} {
  const trimmed = query.trim();
  if (trimmed.length === 0) {
    return { valid: false, error: "Query must not be empty or whitespace" };
  }
  if (trimmed.length > SEARCH_MAX_QUERY_LENGTH) {
    return {
      valid: false,
      error: `Query exceeds maximum length of ${SEARCH_MAX_QUERY_LENGTH} characters`,
    };
  }
  return { valid: true };
}

export function validateLimit(limit: number): {
  valid: boolean;
  error?: string;
} {
  if (!Number.isFinite(limit) || !Number.isInteger(limit)) {
    return {
      valid: false,
      error: `Limit must be a finite integer between ${SEARCH_LIMIT_MIN} and ${SEARCH_LIMIT_MAX}`,
    };
  }
  if (limit < SEARCH_LIMIT_MIN || limit > SEARCH_LIMIT_MAX) {
    return {
      valid: false,
      error: `Limit must be a finite integer between ${SEARCH_LIMIT_MIN} and ${SEARCH_LIMIT_MAX}`,
    };
  }
  return { valid: true };
}

export function buildSearchPage(
  hits: SearchHit[],
  nextCursor: string | null,
  unavailableSources: string[],
  indexAsOf: null,
): SearchPage {
  return {
    hits,
    nextCursor,
    unavailableSources,
    indexAsOf,
    truncated: false,
    paginationSupported: false,
  };
}

export const SUPPORTED_KINDS: ReadonlyArray<SearchKind> = ["message"];

export function isSupportedKind(kind: string): kind is SearchKind {
  return SUPPORTED_KINDS.includes(kind as SearchKind);
}

export function filterKinds(kindsParam?: string): readonly SearchKind[] {
  if (kindsParam === undefined || kindsParam === "") {
    return ["message"];
  }

  const kinds = kindsParam
    .split(",")
    .map((k) => k.trim())
    .filter((k) => k.length > 0);

  const unsupported = kinds.filter((k) => !isSupportedKind(k));
  if (unsupported.length > 0) {
    throw new Error(
      `Unsupported search kind(s): ${unsupported.join(", ")}. Only "message" is available in this release.`,
    );
  }

  return kinds as readonly SearchKind[];
}
