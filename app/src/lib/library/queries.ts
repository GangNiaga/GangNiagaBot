import type { ResourceRef } from "@openbot/shared/resource-ref";
import type { AccessContext } from "../use-access-context";

export type LibraryFolder = {
  id: string;
  name: string;
  parentId?: string;
  ownerScope: "personal" | "company";
  resourceRefId: string;
  revision: number;
  createdAt: string;
  updatedAt: string;
};

export type LibraryFolderEntry = {
  folderId: string;
  entryId: string;
  entryType: "file" | "folder";
  revision: number;
};

export type LibraryFavorites = {
  userId: string;
  resourceRefId: string;
  addedAt: string;
};

export type LibraryRecent = {
  userId: string;
  resourceRefId: string;
  accessedAt: string;
};

export type MoveLibraryEntryInput = {
  entryId: string;
  parentId: string;
  expectedRevision: number;
};

export type LibrarySearchInput = {
  query: string;
  cursor?: string;
  limit?: number;
};

export type LibrarySearchHit = {
  ref: ResourceRef;
  title: string;
  snippet: string;
  sourceRevision: string;
};

export type LibrarySearchResult = {
  hits: LibrarySearchHit[];
  nextCursor: string | null;
  unavailableSources: string[];
};

function libraryHeaders(ctx: AccessContext): Record<string, string> {
  return {
    "Content-Type": "application/json",
    ...(ctx.scope.kind === "company"
      ? { "x-openbot-company-id": ctx.scope.companyId }
      : {}),
  };
}

async function readErrorMessage(
  response: Response,
  fallback: string,
): Promise<string> {
  const errorData: unknown = await response.json().catch(() => null);
  if (
    errorData &&
    typeof errorData === "object" &&
    "error" in errorData &&
    typeof (errorData as { error?: unknown }).error === "string"
  ) {
    return (errorData as { error: string }).error;
  }
  return fallback;
}

function unwrapArray<T>(data: unknown, key: string): T[] {
  if (Array.isArray(data)) {
    return data as T[];
  }
  if (
    data &&
    typeof data === "object" &&
    key in data &&
    Array.isArray((data as Record<string, unknown>)[key])
  ) {
    return (data as Record<string, T[]>)[key];
  }
  return [];
}

/**
 * Query the library API for folders
 */
export async function libraryFoldersQuery(
  ctx: AccessContext,
  options?: { limit?: number },
): Promise<LibraryFolder[]> {
  const queryParams = new URLSearchParams();
  if (options?.limit) {
    queryParams.append("limit", String(options.limit));
  }

  const response = await fetch(
    `/api/library/folders?${queryParams.toString()}`,
    {
      method: "GET",
      headers: libraryHeaders(ctx),
      credentials: "include",
    },
  );

  if (!response.ok) {
    throw new Error(
      await readErrorMessage(response, "Failed to fetch library folders"),
    );
  }

  const data: unknown = await response.json().catch(() => []);
  return unwrapArray<LibraryFolder>(data, "folders");
}

/**
 * Query the library API for search
 */
export async function librarySearchQuery(
  ctx: AccessContext,
  input: LibrarySearchInput,
): Promise<LibrarySearchResult> {
  const queryParams = new URLSearchParams({
    query: input.query,
  });

  if (input.cursor) {
    queryParams.append("cursor", input.cursor);
  }
  if (input.limit) {
    queryParams.append("limit", String(input.limit));
  }

  const response = await fetch(
    `/api/library/search?${queryParams.toString()}`,
    {
      method: "GET",
      headers: libraryHeaders(ctx),
      credentials: "include",
    },
  );

  if (!response.ok) {
    throw new Error(
      await readErrorMessage(response, "Failed to search library"),
    );
  }

  const data: unknown = await response.json().catch(() => null);
  if (Array.isArray(data)) {
    return {
      hits: data as LibrarySearchHit[],
      nextCursor: null,
      unavailableSources: [],
    };
  }
  if (data && typeof data === "object") {
    const record = data as Partial<LibrarySearchResult>;
    return {
      hits: Array.isArray(record.hits) ? record.hits : [],
      nextCursor:
        typeof record.nextCursor === "string" ? record.nextCursor : null,
      unavailableSources: Array.isArray(record.unavailableSources)
        ? record.unavailableSources
        : [],
    };
  }
  return { hits: [], nextCursor: null, unavailableSources: [] };
}

/**
 * Add a favorite resource
 */
export async function addFavoriteMutation(
  ctx: AccessContext,
  resourceRefId: string,
): Promise<void> {
  const response = await fetch("/api/library/favorites", {
    method: "POST",
    headers: libraryHeaders(ctx),
    credentials: "include",
    body: JSON.stringify({ resourceRefId }),
  });

  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to add favorite"));
  }
}

/**
 * Remove a favorite resource
 */
export async function removeFavoriteMutation(
  ctx: AccessContext,
  resourceRefId: string,
): Promise<void> {
  const response = await fetch(
    `/api/library/favorites/${encodeURIComponent(resourceRefId)}`,
    {
      method: "DELETE",
      headers: libraryHeaders(ctx),
      credentials: "include",
    },
  );

  if (!response.ok) {
    throw new Error(
      await readErrorMessage(response, "Failed to remove favorite"),
    );
  }
}

/**
 * Get user's favorites
 */
export async function getFavoritesQuery(
  ctx: AccessContext,
): Promise<LibraryFavorites[]> {
  const response = await fetch("/api/library/favorites", {
    method: "GET",
    headers: libraryHeaders(ctx),
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(
      await readErrorMessage(response, "Failed to fetch favorites"),
    );
  }

  const data: unknown = await response.json().catch(() => []);
  return unwrapArray<LibraryFavorites>(data, "favorites");
}

/**
 * Add a recent resource
 */
export async function addRecentMutation(
  ctx: AccessContext,
  resourceRefId: string,
): Promise<void> {
  const response = await fetch("/api/library/recent", {
    method: "POST",
    headers: libraryHeaders(ctx),
    credentials: "include",
    body: JSON.stringify({ resourceRefId }),
  });

  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to add recent"));
  }
}

/**
 * Remove a recent resource
 */
export async function removeRecentMutation(
  ctx: AccessContext,
  resourceRefId: string,
): Promise<void> {
  const response = await fetch(
    `/api/library/recent/${encodeURIComponent(resourceRefId)}`,
    {
      method: "DELETE",
      headers: libraryHeaders(ctx),
      credentials: "include",
    },
  );

  if (!response.ok) {
    throw new Error(
      await readErrorMessage(response, "Failed to remove recent"),
    );
  }
}

/**
 * Get user's recent resources
 */
export async function getRecentQuery(
  ctx: AccessContext,
): Promise<LibraryRecent[]> {
  const response = await fetch("/api/library/recent", {
    method: "GET",
    headers: libraryHeaders(ctx),
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error(await readErrorMessage(response, "Failed to fetch recent"));
  }

  const data: unknown = await response.json().catch(() => []);
  return unwrapArray<LibraryRecent>(data, "recent");
}
