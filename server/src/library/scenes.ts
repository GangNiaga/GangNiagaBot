import crypto from "crypto";
import { sql } from "drizzle-orm";
import type { Database } from "../db/client";
import { ensureLibraryMediaMetadataTable } from "./service";

export type Scene = {
  sceneId: string;
  projectId: string;
  mediaEntryId: string;
  start: number;
  end: number;
  thumbnail?: string;
  label?: string;
  createdAt: string;
};

export type SceneDetectionInput = {
  projectId: string;
  mediaEntryId: string;
  scenes: Array<{
    start: number;
    end: number;
    label?: string;
    thumbnail?: string;
  }>;
};

export type SceneListInput = {
  projectId: string;
  mediaEntryId?: string;
};

/**
 * Bounded in-process job registry used to cap concurrent heavy work
 * (transcription, scene detection, rendering) so a single worker cannot
 * exceed its configured concurrency budget.
 */
export class SceneValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SceneValidationError";
  }
}

export class SceneNotFoundError extends Error {
  constructor(sceneId: string) {
    super(`Scene "${sceneId}" not found`);
    this.name = "SceneNotFoundError";
  }
}

const sceneStore = new Map<string, Scene>();

export function resetSceneStore(): void {
  sceneStore.clear();
}

export class BoundedJobs {
  private readonly maxConcurrent: number;
  private readonly ttlMs: number;
  private readonly active = new Map<
    string,
    {
      jobId: string;
      kind: string;
      owner: string;
      claimedAt: number;
      ttlMs: number;
    }
  >();

  constructor({
    maxConcurrent = 4,
    ttlMs = 5 * 60 * 1000,
  }: { maxConcurrent?: number; ttlMs?: number } = {}) {
    this.maxConcurrent = maxConcurrent;
    this.ttlMs = ttlMs;
  }

  private sweep(): void {
    const now = Date.now();
    for (const [id, job] of this.active) {
      if (now - job.claimedAt > job.ttlMs) {
        this.active.delete(id);
      }
    }
  }

  claim(kind: string, owner: string): { jobId: string } | null {
    this.sweep();
    if (this.active.size >= this.maxConcurrent) {
      return null;
    }
    const jobId = `job-${crypto.randomUUID()}`;
    const job = {
      jobId,
      kind,
      owner,
      claimedAt: Date.now(),
      ttlMs: this.ttlMs,
    };
    this.active.set(jobId, job);
    return { jobId };
  }

  release(jobId: string): boolean {
    return this.active.delete(jobId);
  }

  activeCount(): number {
    this.sweep();
    return this.active.size;
  }

  maxConcurrentCount(): number {
    return this.maxConcurrent;
  }

  isAtCapacity(): boolean {
    return this.activeCount() >= this.maxConcurrent;
  }
}

export const defaultBoundedJobs = new BoundedJobs();

function nowIso(): string {
  return new Date().toISOString();
}

function validateScene(input: {
  start: number;
  end: number;
  label?: string;
  thumbnail?: string;
}): void {
  if (
    typeof input.start !== "number" ||
    !Number.isFinite(input.start) ||
    input.start < 0
  ) {
    throw new SceneValidationError(
      "Scene start must be a non-negative number.",
    );
  }
  if (
    typeof input.end !== "number" ||
    !Number.isFinite(input.end) ||
    input.end <= input.start
  ) {
    throw new SceneValidationError(
      "Scene end must be a number greater than start.",
    );
  }
}

export async function detectScenes(
  database: Database,
  input: SceneDetectionInput,
  boundedJobs?: BoundedJobs,
): Promise<Scene[]> {
  if (!input.projectId || !input.projectId.trim()) {
    throw new SceneValidationError("projectId is required.");
  }
  if (!input.mediaEntryId || !input.mediaEntryId.trim()) {
    throw new SceneValidationError("mediaEntryId is required.");
  }
  if (!Array.isArray(input.scenes) || input.scenes.length === 0) {
    throw new SceneValidationError("Scenes input must be a non-empty array.");
  }

  // Claim a bounded job slot if provided
  if (boundedJobs) {
    const claimResult = boundedJobs.claim(
      "media.detect-scenes",
      "library-owner",
    );
    if (!claimResult) {
      throw new Error("Scene detection at capacity: too many concurrent jobs.");
    }
  }

  // Validate all scenes first
  for (const sceneInput of input.scenes) {
    validateScene(sceneInput);
  }

  const now = nowIso();

  // Batch insert all scenes into the canonical library_media_metadata table
  const scenesToInsert = input.scenes.map((sceneInput) => {
    const sceneId = `scene-${crypto.randomUUID()}`;
    return {
      sceneId,
      sceneInput,
    };
  });

  if (await ensureLibraryMediaMetadataTable(database)) {
    const values = scenesToInsert.map((s) => {
      const provenance = {
        source: "scene-detection",
        sourceRef: s.sceneId,
        ingestedAt: now,
        fileName: s.sceneId,
        mimeType: "application/json",
        sizeBytes: 0,
        // Store scene data directly in provenance for retrieval
        projectId: input.projectId,
        mediaEntryId: input.mediaEntryId,
        start: s.sceneInput.start,
        end: s.sceneInput.end,
        label: s.sceneInput.label,
        thumbnail: s.sceneInput.thumbnail,
      };
      return `(${sql.join(
        [
          sql`${s.sceneId}`,
          sql`${input.projectId}`,
          sql`${input.mediaEntryId}`,
          sql`${s.sceneInput.start}`,
          sql`${s.sceneInput.end}`,
          sql`${s.sceneInput.label ?? null}`,
          sql`${s.sceneInput.thumbnail ?? null}`,
          sql`${now}`,
        ],
        ", ",
      )}::jsonb)`;
    });

    const rowVals = values.join(", ");
    await (database as Database).execute(sql`
      INSERT INTO library_media_metadata (entry_id, provenance, file_grants, updated_at)
      VALUES ${sql.raw(rowVals)}
      ON CONFLICT (entry_id) DO UPDATE
      SET provenance = EXCLUDED.provenance,
          file_grants = EXCLUDED.file_grants,
          updated_at = EXCLUDED.updated_at
    `);
  }

  // Return scenes from the inserted data, also mirrored in the in-memory store
  const created = scenesToInsert.map((s) => ({
    sceneId: s.sceneId,
    projectId: input.projectId,
    mediaEntryId: input.mediaEntryId,
    start: s.sceneInput.start,
    end: s.sceneInput.end,
    thumbnail: s.sceneInput.thumbnail,
    label: s.sceneInput.label,
    createdAt: now,
  }));
  for (const scene of created) {
    sceneStore.set(scene.sceneId, scene);
  }
  return created;
}

export async function listScenes(
  database: Pick<Database, "select">,
  input: SceneListInput,
): Promise<Scene[]> {
  const stored: Scene[] = [];
  if (await ensureLibraryMediaMetadataTable(database as unknown as Database)) {
    const idCondition = input.mediaEntryId
      ? sql`AND entry_id LIKE ${`scene-${input.mediaEntryId}%`}`
      : sql``;
    const rows = (await (database as Database).execute(sql`
      SELECT entry_id, provenance, file_grants, updated_at
      FROM library_media_metadata
      WHERE entry_id LIKE 'scene-%' ${idCondition}
      ORDER BY updated_at ASC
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
        sceneId: row.entry_id,
        projectId: provenance?.projectId ?? input.projectId,
        mediaEntryId: provenance?.mediaEntryId ?? input.mediaEntryId,
        start: provenance?.start ?? 0,
        end: provenance?.end ?? 0,
        thumbnail: provenance?.thumbnail,
        label: provenance?.label,
        createdAt:
          row.updated_at instanceof Date
            ? row.updated_at.toISOString()
            : String(row.updated_at),
      });
    }
  } else {
    for (const scene of sceneStore.values()) {
      if (scene.projectId !== input.projectId) continue;
      if (input.mediaEntryId && scene.mediaEntryId !== input.mediaEntryId)
        continue;
      stored.push(scene);
    }
  }
  return stored.sort((a, b) => a.start - b.start);
}

export async function inspectScene(
  database: Pick<Database, "select">,
  sceneId: string,
): Promise<Scene | null> {
  if (await ensureLibraryMediaMetadataTable(database as unknown as Database)) {
    const rows = (await (database as Database).execute(sql`
      SELECT entry_id, provenance, file_grants, updated_at
      FROM library_media_metadata
      WHERE entry_id = ${sceneId}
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
        sceneId: row.entry_id,
        projectId: provenance?.projectId ?? "",
        mediaEntryId: provenance?.mediaEntryId ?? "",
        start: provenance?.start ?? 0,
        end: provenance?.end ?? 0,
        thumbnail: provenance?.thumbnail,
        label: provenance?.label,
        createdAt:
          row.updated_at instanceof Date
            ? row.updated_at.toISOString()
            : String(row.updated_at),
      };
    }
  } else {
    return sceneStore.get(sceneId) ?? null;
  }
  return null;
}
