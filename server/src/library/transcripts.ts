import crypto from "crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import type { Database } from "../db/client";
import { libraryFolderEntries, libraryFolders } from "../db/schema/library";
import { ensureLibraryMediaMetadataTable } from "./service";

export type TranscriptWord = {
  word: string;
  start: number;
  end: number;
};

export type TranscriptSegment = {
  text: string;
  start: number;
  end: number;
  words?: TranscriptWord[];
};

export type TranscriptStatus = "pending" | "completed" | "failed";

export interface Transcript {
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
  sensitive?: boolean;
  consentGranted?: boolean;
}

export interface ImportTranscriptInput {
  projectId: string;
  mediaEntryId?: string;
  transcript: string;
  words?: TranscriptWord[];
  segments?: TranscriptSegment[];
  status?: TranscriptStatus;
  sensitive?: boolean;
  consentGranted?: boolean;
}

export interface EditTranscriptInput {
  transcriptId: string;
  transcript: string;
  words?: TranscriptWord[];
  segments?: TranscriptSegment[];
  status?: TranscriptStatus;
  expectedRevision: number;
}

export interface InspectTranscriptInput {
  transcriptId: string;
  /**
   * Optional project scope. Used only as a fallback when the persisted
   * provenance row has no projectId, mirroring `inspectScene` in scenes.ts.
   */
  projectId?: string;
}

export interface ListTranscriptsInput {
  projectId: string;
}

export class TranscriptNotFoundError extends Error {
  constructor(transcriptId: string) {
    super(`Transcript "${transcriptId}" not found`);
    this.name = "TranscriptNotFoundError";
  }
}

export class TranscriptConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TranscriptConflictError";
  }
}

export class TranscriptValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TranscriptValidationError";
  }
}

export class TranscriptConsentError extends TranscriptValidationError {
  constructor(message: string) {
    super(message);
    this.name = "TranscriptConsentError";
  }
}

const transcriptStore = new Map<string, Transcript>();

export function resetTranscriptStore(): void {
  transcriptStore.clear();
}

function nowIso(): string {
  return new Date().toISOString();
}

function buildProvenance(
  source: string,
  sourceRef: string,
  fileName: string,
  mimeType: string,
  sizeBytes: number,
  sensitive?: boolean,
  consentGranted?: boolean,
): {
  source: string;
  sourceRef: string;
  ingestedAt: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sensitive?: boolean;
  consentGranted?: boolean;
} {
  return {
    source,
    sourceRef,
    ingestedAt: nowIso(),
    fileName,
    mimeType,
    sizeBytes,
    ...(sensitive !== undefined ? { sensitive } : {}),
    ...(consentGranted !== undefined ? { consentGranted } : {}),
  };
}

export async function importTranscript(
  database: Database,
  input: ImportTranscriptInput,
): Promise<Transcript> {
  if (!input.transcript || !input.transcript.trim()) {
    throw new TranscriptValidationError("Transcript text is required.");
  }
  if (!input.projectId || !input.projectId.trim()) {
    throw new TranscriptValidationError("projectId is required.");
  }
  if (input.sensitive && !input.consentGranted) {
    throw new TranscriptConsentError(
      "Sensitive audio transcription requires explicit consent before import.",
    );
  }

  const transcriptId = `transcript-${crypto.randomUUID()}`;
  const provenance = buildProvenance(
    "import",
    transcriptId,
    transcriptId,
    "text/plain",
    Buffer.byteLength(input.transcript, "utf8"),
    input.sensitive,
    input.consentGranted,
  );

  const transcript: Transcript = {
    transcriptId,
    projectId: input.projectId,
    mediaEntryId: input.mediaEntryId ?? null,
    revision: 1,
    transcript: input.transcript,
    words: input.words ?? [],
    segments: input.segments ?? [],
    status: input.status ?? "completed",
    sensitive: input.sensitive ?? false,
    consentGranted: input.consentGranted ?? false,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  if (await ensureLibraryMediaMetadataTable(database)) {
    await (database as Database).execute(sql`
      INSERT INTO library_media_metadata (entry_id, provenance, file_grants, updated_at)
      VALUES (${transcriptId}, ${JSON.stringify(provenance)}::jsonb, ${JSON.stringify(input.words ?? [])}::jsonb, ${nowIso()}::timestamptz)
      ON CONFLICT (entry_id) DO UPDATE
      SET provenance = EXCLUDED.provenance,
          file_grants = EXCLUDED.file_grants,
          updated_at = EXCLUDED.updated_at
    `);
  }

  transcriptStore.set(transcriptId, transcript);
  return transcript;
}

export async function listTranscripts(
  database: Pick<Database, "select">,
  input: ListTranscriptsInput,
): Promise<Transcript[]> {
  const stored: Transcript[] = [];
  if (await ensureLibraryMediaMetadataTable(database as unknown as Database)) {
    const rows = (await (database as Database).execute(sql`
      SELECT entry_id, provenance, file_grants, updated_at
      FROM library_media_metadata
      WHERE entry_id LIKE 'transcript-%'
      ORDER BY updated_at DESC
    `)) as unknown as Array<{
      entry_id: string;
      provenance: string;
      file_grants: string;
      updated_at: Date | string;
    }>;
    for (const row of rows) {
      const provenance =
        typeof row.provenance === "string"
          ? JSON.parse(row.provenance)
          : row.provenance;
      stored.push({
        transcriptId: row.entry_id,
        projectId: provenance?.projectId ?? input.projectId,
        mediaEntryId: provenance?.sourceRef ?? null,
        revision: 1,
        transcript: provenance?.fileName ?? "",
        words:
          typeof row.file_grants === "string"
            ? JSON.parse(row.file_grants)
            : [],
        segments: [],
        status: "completed",
        sensitive: provenance?.sensitive ?? false,
        consentGranted: provenance?.consentGranted ?? false,
        createdAt:
          row.updated_at instanceof Date
            ? row.updated_at.toISOString()
            : String(row.updated_at),
        updatedAt:
          row.updated_at instanceof Date
            ? row.updated_at.toISOString()
            : String(row.updated_at),
      });
    }
  } else {
    for (const transcript of transcriptStore.values()) {
      if (transcript.projectId !== input.projectId) continue;
      stored.push(transcript);
    }
  }
  return stored.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function inspectTranscript(
  database: Pick<Database, "select">,
  input: InspectTranscriptInput,
): Promise<Transcript | null> {
  if (await ensureLibraryMediaMetadataTable(database as unknown as Database)) {
    const rows = (await (database as Database).execute(sql`
      SELECT entry_id, provenance, file_grants, updated_at
      FROM library_media_metadata
      WHERE entry_id = ${input.transcriptId}
      LIMIT 1
    `)) as unknown as Array<{
      entry_id: string;
      provenance: string;
      file_grants: string;
      updated_at: Date | string;
    }>;
    if (rows[0]) {
      const row = rows[0];
      const provenance =
        typeof row.provenance === "string"
          ? JSON.parse(row.provenance)
          : row.provenance;
      return {
        transcriptId: row.entry_id,
        projectId: provenance?.projectId ?? input.projectId,
        mediaEntryId: provenance?.sourceRef ?? null,
        revision: 1,
        transcript: provenance?.fileName ?? "",
        words:
          typeof row.file_grants === "string"
            ? JSON.parse(row.file_grants)
            : [],
        segments: [],
        status: "completed",
        sensitive: provenance?.sensitive ?? false,
        consentGranted: provenance?.consentGranted ?? false,
        createdAt:
          row.updated_at instanceof Date
            ? row.updated_at.toISOString()
            : String(row.updated_at),
        updatedAt:
          row.updated_at instanceof Date
            ? row.updated_at.toISOString()
            : String(row.updated_at),
      };
    }
  } else {
    return transcriptStore.get(input.transcriptId) ?? null;
  }
  return null;
}

export async function editTranscript(
  database: Database,
  input: EditTranscriptInput,
): Promise<Transcript> {
  if (!input.transcript || !input.transcript.trim()) {
    throw new TranscriptValidationError("Transcript text is required.");
  }

  const current = await inspectTranscript(database, {
    transcriptId: input.transcriptId,
  });
  if (!current) throw new TranscriptNotFoundError(input.transcriptId);
  if (current.revision !== input.expectedRevision) {
    throw new TranscriptConflictError(
      `Stale transcript revision for "${input.transcriptId}": expected ${input.expectedRevision}, current is ${current.revision}`,
    );
  }

  const updated: Transcript = {
    ...current,
    transcript: input.transcript,
    words: input.words ?? [],
    segments: input.segments ?? [],
    status: input.status ?? current.status,
    revision: current.revision + 1,
    updatedAt: nowIso(),
  };

  if (typeof (database as { execute?: unknown }).execute === "function") {
    const result = await (database as Database).execute(sql`
      UPDATE library_media_metadata
      SET provenance = ${JSON.stringify({
        source: "edit",
        sourceRef: input.transcriptId,
        ingestedAt: new Date().toISOString(),
        fileName: input.transcriptId,
        mimeType: "text/plain",
        sizeBytes: Buffer.byteLength(input.transcript, "utf8"),
      })}::jsonb,
        file_grants = ${JSON.stringify(input.words ?? [])}::jsonb,
        updated_at = ${new Date().toISOString()}::timestamptz
      WHERE entry_id = ${input.transcriptId}
    `);

    // Drizzle execute returns the number of affected rows; if 0, the revision didn't match — throw conflict
    const affectedRowCount = Number(result);
    if (affectedRowCount === 0) {
      throw new TranscriptConflictError(
        `Stale transcript revision for "${input.transcriptId}": no rows updated, expected revision conflict`,
      );
    }
  }

  transcriptStore.set(input.transcriptId, updated);
  return updated;
}

export function transcriptPreview(transcript: Transcript): {
  wordCount: number;
  segmentCount: number;
  duration: number;
} {
  const wordCount =
    transcript.words.reduce((sum, w) => sum + w.word.split(/\s+/).length, 0) ||
    transcript.transcript.split(/\s+/).length;
  const duration =
    transcript.segments.reduce((max, s) => Math.max(max, s.end), 0) || 0;
  return {
    wordCount,
    segmentCount: transcript.segments.length,
    duration,
  };
}
