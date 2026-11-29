import { and, desc, eq, sql } from "drizzle-orm";
import type { Database } from "../db/client";
import { libraryFolderEntries, libraryFolders } from "../db/schema/library";

export type TimelineTrackKind = "video" | "audio" | "title";

export interface TimelineClip {
  clipId: string;
  trackId: string;
  trackKind: TimelineTrackKind;
  startTime: number;
  duration: number;
  sourceRef: string;
  sourceIn?: number;
  sourceOut?: number;
  volume?: number;
  fadeIn?: number;
  fadeOut?: number;
  keyframes?: Array<{ time: number; value: number }>;
  title?: string;
  revision: number;
}

export interface TimelineTrack {
  trackId: string;
  kind: TimelineTrackKind;
  name: string;
  revision: number;
}

export interface Timeline {
  timelineId: string;
  projectId: string;
  name: string;
  revision: number;
  tracks: TimelineTrack[];
  clips: TimelineClip[];
  createdAt: string;
  updatedAt: string;
}

export type EditOperation =
  | { kind: "add"; clip: Omit<TimelineClip, "revision" | "clipId"> }
  | { kind: "trim"; clipId: string; startTime: number; duration: number }
  | { kind: "move"; clipId: string; trackId: string; startTime: number }
  | { kind: "lift"; clipId: string }
  | { kind: "ripple"; clipId: string; delta: number };

export interface EditBatchInput {
  timelineId: string;
  expectedRevision: number;
  operations: EditOperation[];
  dryRun?: boolean;
}

export interface EditBatchResult {
  timelineId: string;
  revision: number;
  dryRun: boolean;
  applied: EditOperation[];
  preview: Timeline | null;
}

export interface UndoTokenPayload {
  timelineId: string;
  fromRevision: number;
  toRevision: number;
  operationsSnapshot: EditOperation[];
}

const UNDO_TOKEN_PREFIX = "undo-timeline1:";

export class TimelineNotFoundError extends Error {
  constructor(timelineId: string) {
    super(`Timeline "${timelineId}" not found`);
    this.name = "TimelineNotFoundError";
  }
}

export class TimelineConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TimelineConflictError";
  }
}

export class TimelineValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TimelineValidationError";
  }
}

const timelines = new Map<string, Timeline>();
const undoHistory = new Map<
  string,
  Array<{ revision: number; timeline: Timeline }>
>();

export function resetTimelineStore(): void {
  timelines.clear();
  undoHistory.clear();
}

function nowIso(): string {
  return new Date().toISOString();
}

function emptyTimeline(
  timelineId: string,
  projectId: string,
  name: string,
): Timeline {
  return {
    timelineId,
    projectId,
    name,
    revision: 1,
    tracks: [],
    clips: [],
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
}

function cloneTimeline(t: Timeline): Timeline {
  return JSON.parse(JSON.stringify(t)) as Timeline;
}

function encodeUndoToken(payload: UndoTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return `${UNDO_TOKEN_PREFIX}${encoded}`;
}

function decodeUndoToken(undoToken: string): UndoTokenPayload {
  if (typeof undoToken !== "string" || undoToken.length === 0) {
    throw new TimelineValidationError("Invalid undo token format");
  }
  if (!undoToken.startsWith(UNDO_TOKEN_PREFIX)) {
    throw new TimelineValidationError("Invalid undo token format");
  }
  const raw = undoToken.slice(UNDO_TOKEN_PREFIX.length);
  if (raw.length === 0) {
    throw new TimelineValidationError("Invalid undo token format");
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(raw, "base64url").toString("utf8"),
    ) as unknown;
    if (!parsed || typeof parsed !== "object") {
      throw new TimelineValidationError("Invalid undo token format");
    }
    const record = parsed as Record<string, unknown>;
    if (
      typeof record.timelineId !== "string" ||
      record.timelineId.length === 0 ||
      typeof record.fromRevision !== "number" ||
      !Number.isInteger(record.fromRevision) ||
      record.fromRevision < 1 ||
      typeof record.toRevision !== "number" ||
      !Number.isInteger(record.toRevision) ||
      record.toRevision < 1 ||
      !Array.isArray(record.operationsSnapshot)
    ) {
      throw new TimelineValidationError("Invalid undo token format");
    }
    return {
      timelineId: record.timelineId,
      fromRevision: record.fromRevision,
      toRevision: record.toRevision,
      operationsSnapshot: record.operationsSnapshot as EditOperation[],
    };
  } catch (error) {
    if (error instanceof TimelineValidationError) throw error;
    throw new TimelineValidationError("Invalid undo token format");
  }
}

async function ensureTimelineTable(database: unknown): Promise<boolean> {
  if (
    !database ||
    typeof database !== "object" ||
    !("execute" in database) ||
    typeof (database as { execute?: unknown }).execute !== "function"
  ) {
    return false;
  }
  try {
    await (database as Database).execute(sql`
      CREATE TABLE IF NOT EXISTS library_timelines (
        timeline_id text PRIMARY KEY,
        project_id text NOT NULL,
        name text NOT NULL,
        revision integer NOT NULL DEFAULT 1,
        tracks jsonb NOT NULL DEFAULT '[]'::jsonb,
        clips jsonb NOT NULL DEFAULT '[]'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    return true;
  } catch {
    return false;
  }
}

export async function createTimeline(
  database: Database,
  projectId: string,
  name: string,
): Promise<Timeline> {
  if (!name || !name.trim()) {
    throw new TimelineValidationError("Timeline name is required.");
  }
  const trimmed = name.trim();
  const timelineId = `timeline-${crypto.randomUUID()}`;
  const timeline = emptyTimeline(timelineId, projectId, trimmed);

  if (await ensureTimelineTable(database)) {
    await (database as Database).execute(sql`
      INSERT INTO library_timelines (timeline_id, project_id, name, revision, tracks, clips, created_at, updated_at)
      VALUES (${timelineId}, ${projectId}, ${trimmed}, 1, '[]'::jsonb, '[]'::jsonb, ${nowIso()}::timestamptz, ${nowIso()}::timestamptz)
    `);
  }

  timelines.set(timelineId, cloneTimeline(timeline));
  return timeline;
}

export async function listTimelines(
  database: Pick<Database, "select">,
  projectId: string,
): Promise<Timeline[]> {
  const stored: Timeline[] = [];
  if (await ensureTimelineTable(database)) {
    const rows = (await (database as Database).execute(sql`
      SELECT timeline_id, project_id, name, revision, tracks, clips, created_at, updated_at
      FROM library_timelines
      WHERE project_id = ${projectId}
      ORDER BY updated_at DESC
    `)) as unknown as Array<{
      timeline_id: string;
      project_id: string;
      name: string;
      revision: number;
      tracks: TimelineTrack[] | string;
      clips: TimelineClip[] | string;
      created_at: Date | string;
      updated_at: Date | string;
    }>;
    for (const row of rows) {
      stored.push({
        timelineId: row.timeline_id,
        projectId: row.project_id,
        name: row.name,
        revision: row.revision,
        tracks:
          typeof row.tracks === "string" ? JSON.parse(row.tracks) : row.tracks,
        clips:
          typeof row.clips === "string" ? JSON.parse(row.clips) : row.clips,
        createdAt:
          row.created_at instanceof Date
            ? row.created_at.toISOString()
            : String(row.created_at),
        updatedAt:
          row.updated_at instanceof Date
            ? row.updated_at.toISOString()
            : String(row.updated_at),
      });
    }
  }
  for (const [, t] of timelines) {
    if (
      t.projectId === projectId &&
      !stored.find((s) => s.timelineId === t.timelineId)
    ) {
      stored.push(cloneTimeline(t));
    }
  }
  return stored.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function inspectTimeline(
  database: Pick<Database, "select">,
  timelineId: string,
): Promise<Timeline | null> {
  const stored = timelines.get(timelineId);
  if (stored) return cloneTimeline(stored);

  if (await ensureTimelineTable(database)) {
    const rows = (await (database as Database).execute(sql`
      SELECT timeline_id, project_id, name, revision, tracks, clips, created_at, updated_at
      FROM library_timelines
      WHERE timeline_id = ${timelineId}
      LIMIT 1
    `)) as unknown as Array<{
      timeline_id: string;
      project_id: string;
      name: string;
      revision: number;
      tracks: TimelineTrack[] | string;
      clips: TimelineClip[] | string;
      created_at: Date | string;
      updated_at: Date | string;
    }>;
    if (rows[0]) {
      const row = rows[0];
      return {
        timelineId: row.timeline_id,
        projectId: row.project_id,
        name: row.name,
        revision: row.revision,
        tracks:
          typeof row.tracks === "string" ? JSON.parse(row.tracks) : row.tracks,
        clips:
          typeof row.clips === "string" ? JSON.parse(row.clips) : row.clips,
        createdAt:
          row.created_at instanceof Date
            ? row.created_at.toISOString()
            : String(row.created_at),
        updatedAt:
          row.updated_at instanceof Date
            ? row.updated_at.toISOString()
            : String(row.updated_at),
      };
    }
  }
  return null;
}

export async function renameTimeline(
  database: Database,
  timelineId: string,
  name: string,
  expectedRevision: number,
): Promise<Timeline> {
  if (!name || !name.trim()) {
    throw new TimelineValidationError("Timeline name is required.");
  }
  const trimmed = name.trim();
  const current = await inspectTimeline(database, timelineId);
  if (!current) throw new TimelineNotFoundError(timelineId);
  if (current.revision !== expectedRevision) {
    throw new TimelineConflictError(
      `Stale timeline revision for "${timelineId}": expected ${expectedRevision}, current is ${current.revision}`,
    );
  }

  const updated: Timeline = {
    ...current,
    name: trimmed,
    revision: current.revision + 1,
    updatedAt: nowIso(),
  };

  if (await ensureTimelineTable(database)) {
    await (database as Database).execute(sql`
      UPDATE library_timelines
      SET name = ${trimmed}, revision = ${updated.revision}, updated_at = ${nowIso()}::timestamptz
      WHERE timeline_id = ${timelineId} AND revision = ${expectedRevision}
    `);
  }

  recordUndo(current);
  timelines.set(timelineId, cloneTimeline(updated));
  return updated;
}

export async function deleteTimeline(
  database: Database,
  timelineId: string,
  expectedRevision: number,
): Promise<{ revision: number }> {
  const current = await inspectTimeline(database, timelineId);
  if (!current) throw new TimelineNotFoundError(timelineId);
  if (current.revision !== expectedRevision) {
    throw new TimelineConflictError(
      `Stale timeline revision for "${timelineId}": expected ${expectedRevision}, current is ${current.revision}`,
    );
  }

  if (await ensureTimelineTable(database)) {
    await (database as Database).execute(sql`
      DELETE FROM library_timelines WHERE timeline_id = ${timelineId}
    `);
  }

  timelines.delete(timelineId);
  return { revision: current.revision + 1 };
}

function validateEditBatch(input: EditBatchInput): void {
  if (!input.timelineId || input.timelineId.length === 0) {
    throw new TimelineValidationError("timelineId is required.");
  }
  if (!Array.isArray(input.operations) || input.operations.length === 0) {
    throw new TimelineValidationError(
      "At least one edit operation is required.",
    );
  }
  for (const op of input.operations) {
    switch (op.kind) {
      case "add":
        if (!op.clip.trackId || op.clip.trackId.length === 0) {
          throw new TimelineValidationError(
            "Add operation requires a trackId.",
          );
        }
        if (
          !op.clip.trackKind ||
          (op.clip.trackKind !== "video" &&
            op.clip.trackKind !== "audio" &&
            op.clip.trackKind !== "title")
        ) {
          throw new TimelineValidationError(
            "Add operation requires a valid trackKind (video, audio, title).",
          );
        }
        if (!Number.isFinite(op.clip.startTime) || op.clip.startTime < 0) {
          throw new TimelineValidationError(
            "Add operation requires a valid startTime.",
          );
        }
        if (!Number.isFinite(op.clip.duration) || op.clip.duration <= 0) {
          throw new TimelineValidationError(
            "Add operation requires a positive duration.",
          );
        }
        if (!op.clip.sourceRef || op.clip.sourceRef.length === 0) {
          throw new TimelineValidationError(
            "Add operation requires a sourceRef.",
          );
        }
        break;
      case "trim":
        if (!op.clipId || op.clipId.length === 0) {
          throw new TimelineValidationError(
            "Trim operation requires a clipId.",
          );
        }
        if (!Number.isFinite(op.startTime) || op.startTime < 0) {
          throw new TimelineValidationError(
            "Trim operation requires a valid startTime.",
          );
        }
        if (!Number.isFinite(op.duration) || op.duration <= 0) {
          throw new TimelineValidationError(
            "Trim operation requires a positive duration.",
          );
        }
        break;
      case "move":
        if (!op.clipId || op.clipId.length === 0) {
          throw new TimelineValidationError(
            "Move operation requires a clipId.",
          );
        }
        if (!op.trackId || op.trackId.length === 0) {
          throw new TimelineValidationError(
            "Move operation requires a trackId.",
          );
        }
        if (!Number.isFinite(op.startTime) || op.startTime < 0) {
          throw new TimelineValidationError(
            "Move operation requires a valid startTime.",
          );
        }
        break;
      case "lift":
        if (!op.clipId || op.clipId.length === 0) {
          throw new TimelineValidationError(
            "Lift operation requires a clipId.",
          );
        }
        break;
      case "ripple":
        if (!op.clipId || op.clipId.length === 0) {
          throw new TimelineValidationError(
            "Ripple operation requires a clipId.",
          );
        }
        if (!Number.isFinite(op.delta)) {
          throw new TimelineValidationError(
            "Ripple operation requires a valid delta.",
          );
        }
        break;
    }
  }
}

function applyOperation(
  timeline: Timeline,
  operation: EditOperation,
): Timeline {
  const next = cloneTimeline(timeline);
  const clipIndex = (id: string) =>
    next.clips.findIndex((c) => c.clipId === id);
  const trackIndex = (id: string) =>
    next.tracks.findIndex((t) => t.trackId === id);

  switch (operation.kind) {
    case "add": {
      const clip: TimelineClip = {
        ...operation.clip,
        clipId: `clip-${crypto.randomUUID()}`,
        revision: 1,
      };
      if (!next.tracks.find((t) => t.trackId === clip.trackId)) {
        next.tracks.push({
          trackId: clip.trackId,
          kind: clip.trackKind,
          name: `${clip.trackKind} track`,
          revision: 1,
        });
      }
      next.clips.push(clip);
      break;
    }
    case "trim": {
      const idx = clipIndex(operation.clipId);
      if (idx === -1) {
        throw new TimelineNotFoundError(
          `Clip "${operation.clipId}" not found in timeline "${next.timelineId}"`,
        );
      }
      next.clips[idx] = {
        ...next.clips[idx],
        startTime: operation.startTime,
        duration: operation.duration,
        revision: next.clips[idx].revision + 1,
      };
      break;
    }
    case "move": {
      const idx = clipIndex(operation.clipId);
      if (idx === -1) {
        throw new TimelineNotFoundError(
          `Clip "${operation.clipId}" not found in timeline "${next.timelineId}"`,
        );
      }
      if (!next.tracks.find((t) => t.trackId === operation.trackId)) {
        next.tracks.push({
          trackId: operation.trackId,
          kind: next.clips[idx].trackKind,
          name: `${next.clips[idx].trackKind} track`,
          revision: 1,
        });
      }
      next.clips[idx] = {
        ...next.clips[idx],
        trackId: operation.trackId,
        startTime: operation.startTime,
        revision: next.clips[idx].revision + 1,
      };
      break;
    }
    case "lift": {
      const idx = clipIndex(operation.clipId);
      if (idx === -1) {
        throw new TimelineNotFoundError(
          `Clip "${operation.clipId}" not found in timeline "${next.timelineId}"`,
        );
      }
      next.clips.splice(idx, 1);
      break;
    }
    case "ripple": {
      const idx = clipIndex(operation.clipId);
      if (idx === -1) {
        throw new TimelineNotFoundError(
          `Clip "${operation.clipId}" not found in timeline "${next.timelineId}"`,
        );
      }
      const clip = next.clips[idx];
      const endTime = clip.startTime + clip.duration + operation.delta;
      if (endTime < 0) {
        throw new TimelineValidationError(
          "Ripple delta would move clip start before time 0.",
        );
      }
      next.clips[idx] = {
        ...clip,
        startTime: Math.max(0, clip.startTime + operation.delta),
        revision: clip.revision + 1,
      };
      break;
    }
  }
  next.revision += 1;
  next.updatedAt = nowIso();
  return next;
}

export async function applyEditBatch(
  database: Database,
  input: EditBatchInput,
): Promise<EditBatchResult> {
  validateEditBatch(input);

  const current = await inspectTimeline(database, input.timelineId);
  if (!current) throw new TimelineNotFoundError(input.timelineId);
  if (current.revision !== input.expectedRevision) {
    throw new TimelineConflictError(
      `Stale timeline revision for "${input.timelineId}": expected ${input.expectedRevision}, current is ${current.revision}`,
    );
  }

  let preview: Timeline | null = null;
  const applied: EditOperation[] = [];
  let next: Timeline = cloneTimeline(current);

  if (input.dryRun) {
    preview = cloneTimeline(current);
    for (const op of input.operations) {
      preview = applyOperation(preview, op);
      applied.push(op);
    }
    return {
      timelineId: input.timelineId,
      revision: current.revision,
      dryRun: true,
      applied,
      preview,
    };
  }

  recordUndo(current);
  for (const op of input.operations) {
    next = applyOperation(next, op);
    applied.push(op);
  }

  if (await ensureTimelineTable(database)) {
    await (database as Database).execute(sql`
      UPDATE library_timelines
      SET revision = ${next.revision},
          tracks = ${JSON.stringify(next.tracks)}::jsonb,
          clips = ${JSON.stringify(next.clips)}::jsonb,
          updated_at = ${nowIso()}::timestamptz
      WHERE timeline_id = ${input.timelineId} AND revision = ${input.expectedRevision}
    `);
  }

  timelines.set(input.timelineId, cloneTimeline(next));
  return {
    timelineId: input.timelineId,
    revision: next.revision,
    dryRun: false,
    applied,
    preview: next,
  };
}

export async function undoTimelineEdit(
  database: Database,
  { undoToken }: { undoToken: string },
): Promise<{ revision: number }> {
  const payload = decodeUndoToken(undoToken);
  const current = await inspectTimeline(database, payload.timelineId);
  if (!current) throw new TimelineNotFoundError(payload.timelineId);
  if (current.revision !== payload.toRevision) {
    throw new TimelineConflictError(
      `Stale timeline revision for "${payload.timelineId}": expected ${payload.toRevision}, current is ${current.revision}`,
    );
  }

  const history = undoHistory.get(payload.timelineId) ?? [];
  const priorEntry = history.find((h) => h.revision === payload.fromRevision);
  if (!priorEntry) {
    throw new TimelineConflictError(
      `No undo history for timeline "${payload.timelineId}" at revision ${payload.fromRevision}`,
    );
  }
  const prior = cloneTimeline(priorEntry.timeline);
  prior.updatedAt = nowIso();

  if (await ensureTimelineTable(database)) {
    await (database as Database).execute(sql`
      UPDATE library_timelines
      SET revision = ${prior.revision},
          tracks = ${JSON.stringify(prior.tracks)}::jsonb,
          clips = ${JSON.stringify(prior.clips)}::jsonb,
          updated_at = ${nowIso()}::timestamptz
      WHERE timeline_id = ${payload.timelineId} AND revision = ${payload.toRevision}
    `);
  }

  timelines.set(payload.timelineId, cloneTimeline(prior));
  return { revision: prior.revision };
}

function recordUndo(before: Timeline): void {
  const history = undoHistory.get(before.timelineId) ?? [];
  history.push({ revision: before.revision, timeline: cloneTimeline(before) });
  if (history.length > 50) history.shift();
  undoHistory.set(before.timelineId, history);
}

export function timelinePreview(timeline: Timeline): {
  duration: number;
  trackCount: number;
  clipCount: number;
} {
  const duration =
    timeline.clips.reduce(
      (max, c) => Math.max(max, c.startTime + c.duration),
      0,
    ) || 0;
  return {
    duration,
    trackCount: timeline.tracks.length,
    clipCount: timeline.clips.length,
  };
}
