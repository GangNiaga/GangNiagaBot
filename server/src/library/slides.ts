import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { Database } from "../db/client";
import { libraryFolderEntries, libraryFolders } from "../db/schema/library";
import { generatePptx, type PptxSlide } from "./pptx";
import { LibraryConflictError, LibraryNotFoundError } from "./service";

export { generatePptx };

export type SlideArtifactRef = {
  kind: "slide-artifact";
  artifactId: string;
};

export class SlideArtifactNotFoundError extends LibraryNotFoundError {
  constructor(artifactId: string) {
    super(`Slide artifact "${artifactId}" is not in your library.`);
    this.name = "SlideArtifactNotFoundError";
  }
}

export interface SlideArtifactStore {
  readArtifact(
    artifactId: string,
  ): Promise<{ bytes: Uint8Array; name: string } | null>;
}

export interface SlideArtifactOpenDeps {
  database: Database;
  store: SlideArtifactStore;
}

/**
 * In-memory store for generated slide artifacts. Exported so route handlers
 * can write exported decks and later open them by artifactId. Tests inject
 * their own store through SlideArtifactOpenDeps.
 */
export class MemorySlideArtifactStore implements SlideArtifactStore {
  private readonly artifacts = new Map<
    string,
    { bytes: Uint8Array; name: string }
  >();

  writeArtifact(
    artifactId: string,
    value: { bytes: Uint8Array; name: string },
  ): void {
    this.artifacts.set(artifactId, value);
  }

  readArtifact(
    artifactId: string,
  ): Promise<{ bytes: Uint8Array; name: string } | null> {
    return Promise.resolve(this.artifacts.get(artifactId) ?? null);
  }
}

export const slideArtifactStore = new MemorySlideArtifactStore();

export type GenerateSlideArtifactInput = {
  title: string;
  slides: PptxSlide[];
};

export type GenerateSlideArtifactResult = {
  artifactId: string;
  bytes: Uint8Array;
  name: string;
};

/**
 * Generate a real, editable .pptx deck from slide data and persist it under a
 * new artifactId so it can be opened and attached to the library later.
 */
export async function generateSlideArtifact(
  input: GenerateSlideArtifactInput,
): Promise<GenerateSlideArtifactResult> {
  const artifactId = randomUUID();
  const bytes = await generatePptx(input);
  const name = `${(input.title ?? "Untitled").replace(/\s+/g, "_") || "deck"}.pptx`;
  slideArtifactStore.writeArtifact(artifactId, { bytes, name });
  return { artifactId, bytes, name };
}

/**
 * Open a slide artifact by artifactId, returning its PPTX bytes.
 * The artifact must already be registered as a library entry.
 */
export async function openSlideArtifact(
  deps: SlideArtifactOpenDeps,
  artifactId: string,
): Promise<{ bytes: Uint8Array; name: string }> {
  const { database, store } = deps;

  const [entry] = await database
    .select()
    .from(libraryFolderEntries)
    .where(
      and(
        eq(libraryFolderEntries.entryId, artifactId),
        eq(libraryFolderEntries.entryType, "file"),
      ),
    )
    .limit(1);

  if (!entry) {
    throw new SlideArtifactNotFoundError(artifactId);
  }

  const stored = await store.readArtifact(artifactId);
  if (!stored) {
    throw new SlideArtifactNotFoundError(artifactId);
  }

  return stored;
}

/**
 * Register a generated slide deck PPTX as a library file entry under a folder.
 */
export async function registerSlideArtifact(
  deps: SlideArtifactOpenDeps,
  input: {
    folderId: string;
    artifactId: string;
    name: string;
  },
): Promise<void> {
  const { database } = deps;

  const [folder] = await database
    .select()
    .from(libraryFolders)
    .where(eq(libraryFolders.id, input.folderId))
    .limit(1);
  if (!folder) {
    throw new Error(`Folder "${input.folderId}" not found.`);
  }

  const [existing] = await database
    .select()
    .from(libraryFolderEntries)
    .where(
      and(
        eq(libraryFolderEntries.entryId, input.artifactId),
        eq(libraryFolderEntries.folderId, input.folderId),
      ),
    )
    .limit(1);
  if (existing) {
    throw new LibraryConflictError(
      `Slide artifact "${input.artifactId}" already registered in folder.`,
    );
  }

  await database.insert(libraryFolderEntries).values({
    folderId: input.folderId,
    entryId: input.artifactId,
    entryType: "file",
    revision: 1,
  });
}
