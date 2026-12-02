/**
 * The local stand-in for the routines CronJob: `server/scripts/fire-routines.ts`, looped.
 *
 * That script runs one sweep and exits — a CronJob outside the process is what makes it recurring,
 * and a failed run is meant to page somebody. A laptop running the dev stack has no CronJob around
 * it, so this file supplies the recurrence itself, in-process, by importing the very same sweep
 * (`offerDueRoutines`, `dispatchClaimedRoutines`) and the same stores/queue construction. It never
 * spawns the script as a child process — shelling out to run it every 30 seconds would be a second,
 * divergent implementation of what a sweep is, with its own bugs to keep in sync with the first.
 *
 * WHY THIS LOOP MUST NOT DIE ON THE FIRST DB BLIP, unlike the script it wraps: `fire-routines.ts`
 * lets a phase's exception propagate so the CronJob's run is marked failed and a person is paged —
 * that is correct there, because a fresh pod is one `kubectl` restart away and paging is cheap
 * compared to routines silently going stale. This process has no restart policy watching it; it is
 * somebody's laptop, left running. A worker that exited because Postgres hiccuped for two seconds
 * would need a human to notice and restart it, which is worse than a worker that logs the failure and
 * tries again on the next tick. So every phase below gets its own try/catch, and nothing here ever
 * lets a phase's error reach the top and take the process down.
 */
import { createHash } from "node:crypto";
import { createDatabase } from "../../server/src/db/client";
import { createRoutineStore } from "../../server/src/routines/store";
import {
  dispatchClaimedRoutines,
  offerDueRoutines,
  ROUTINE_FIRE_KIND,
  type RoutineSweepOptions,
} from "../../server/src/routines/sweep";
import {
  createWorkQueue,
  type WorkItem,
  type WorkQueue,
} from "../../server/src/work/queue";
import { loadWorkerEnv, routineRunUrl } from "./env";
import {
  MEDIA_TRANSCRIBE_JOB_KIND,
  type TranscribeInput,
  type TranscribeResult,
  transcribeAudio,
} from "./media";
import {
  type RenderDocumentInput,
  type RenderDocumentResult,
  renderDocument,
} from "./render";
import {
  isPaused,
  markBusy,
  markIdle,
  pauseWorker,
  resumeWorker,
  workerStatus,
} from "./status";

export const HEAVY_DIAGRAM_JOB_KIND = "media.diagram";
export const HEAVY_MEDIA_JOB_KIND = "media.process";
export const HEAVY_RENDER_JOB_KIND = "media.render";
export const HEAVY_JOB_KINDS = [
  HEAVY_DIAGRAM_JOB_KIND,
  HEAVY_MEDIA_JOB_KIND,
  HEAVY_RENDER_JOB_KIND,
  MEDIA_TRANSCRIBE_JOB_KIND,
] as const;
export type HeavyJobKind = (typeof HEAVY_JOB_KINDS)[number];

export type HeavyJobResult =
  | {
      kind: typeof HEAVY_DIAGRAM_JOB_KIND;
      format: "mermaid" | "svg" | "dot";
      lineCount: number;
      nodeEstimate: number;
      byteLength: number;
      digest: string;
    }
  | {
      kind: typeof HEAVY_MEDIA_JOB_KIND;
      mimeType: string;
      sizeBytes: number;
      digest: string;
      stage: "validated";
    }
  | RenderDocumentResult
  | TranscribeResult;

export type HeavyJobHandler = (
  item: WorkItem,
) => Promise<Record<string, unknown> | HeavyJobResult>;

const MAX_DIAGRAM_BYTES = 512 * 1024;
const MAX_MEDIA_BYTES = 25 * 1024 * 1024;
const HEAVY_LEASE_MS = 120_000;
const HEAVY_BATCH_LIMIT = 4;

/** Deterministic in-process diagram sanitizer/summarizer executed inside the existing worker loop. */
export function renderDiagramArtifact(
  payload: Record<string, unknown>,
): Extract<HeavyJobResult, { kind: typeof HEAVY_DIAGRAM_JOB_KIND }> {
  const rawSource = typeof payload.source === "string" ? payload.source : "";
  const source = rawSource.trim();
  if (!source) {
    throw new Error("Diagram job requires non-empty 'source'.");
  }
  const byteLength = Buffer.byteLength(source, "utf8");
  if (byteLength > MAX_DIAGRAM_BYTES) {
    throw new Error("Diagram source exceeds 512 KiB worker limit.");
  }
  const rawFormat =
    typeof payload.format === "string"
      ? payload.format.toLowerCase()
      : "mermaid";
  const format =
    rawFormat === "svg" || rawFormat === "dot" || rawFormat === "mermaid"
      ? rawFormat
      : "mermaid";
  const lines = source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const edgeMatches = source.match(/-->|->|==>|---/g) ?? [];
  const digest = createHash("sha256").update(source).digest("hex");
  return {
    kind: HEAVY_DIAGRAM_JOB_KIND,
    format,
    lineCount: lines.length,
    nodeEstimate: Math.max(1, edgeMatches.length + 1),
    byteLength,
    digest,
  };
}

/** Deterministic in-process media/document validation executed inside the existing worker loop. */
export function inspectMediaAsset(
  payload: Record<string, unknown>,
): Extract<HeavyJobResult, { kind: typeof HEAVY_MEDIA_JOB_KIND }> {
  const mimeType =
    typeof payload.mimeType === "string"
      ? (payload.mimeType.split(";")[0]?.trim().toLowerCase() ?? "")
      : "";
  if (
    !mimeType ||
    (!mimeType.startsWith("image/") &&
      !mimeType.startsWith("audio/") &&
      !mimeType.startsWith("video/") &&
      mimeType !== "application/pdf")
  ) {
    throw new Error(
      "Media job requires a supported image/audio/video/pdf mimeType.",
    );
  }

  let bytes: Buffer;
  if (typeof payload.bytesBase64 === "string" && payload.bytesBase64.trim()) {
    const trimmedBase64 = payload.bytesBase64.trim();
    const padding = trimmedBase64.endsWith("==")
      ? 2
      : trimmedBase64.endsWith("=")
        ? 1
        : 0;
    const estimatedBytes = Math.floor((trimmedBase64.length * 3) / 4) - padding;
    if (estimatedBytes > MAX_MEDIA_BYTES) {
      throw new Error("Media payload is empty or exceeds 25 MiB worker limit.");
    }
    bytes = Buffer.from(trimmedBase64, "base64");
  } else if (
    typeof payload.sizeBytes === "number" &&
    Number.isFinite(payload.sizeBytes) &&
    payload.sizeBytes > 0
  ) {
    bytes = Buffer.from(
      `${mimeType}:${payload.sizeBytes}:${String(payload.assetId ?? "")}`,
    );
    if (payload.sizeBytes > MAX_MEDIA_BYTES) {
      throw new Error("Media asset exceeds 25 MiB worker limit.");
    }
    return {
      kind: HEAVY_MEDIA_JOB_KIND,
      mimeType,
      sizeBytes: Math.trunc(payload.sizeBytes),
      digest: createHash("sha256").update(bytes).digest("hex"),
      stage: "validated",
    };
  } else {
    throw new Error(
      "Media job requires 'bytesBase64' or positive 'sizeBytes'.",
    );
  }

  if (bytes.byteLength === 0 || bytes.byteLength > MAX_MEDIA_BYTES) {
    throw new Error("Media payload is empty or exceeds 25 MiB worker limit.");
  }
  return {
    kind: HEAVY_MEDIA_JOB_KIND,
    mimeType,
    sizeBytes: bytes.byteLength,
    digest: createHash("sha256").update(bytes).digest("hex"),
    stage: "validated",
  };
}

export async function runHeavyJob(
  item: WorkItem,
  handlers?: Partial<Record<HeavyJobKind, HeavyJobHandler>>,
): Promise<Record<string, unknown>> {
  const custom = handlers?.[item.kind as HeavyJobKind];
  if (custom) return await custom(item);
  if (item.kind === HEAVY_DIAGRAM_JOB_KIND) {
    return renderDiagramArtifact(item.payload);
  }
  if (item.kind === HEAVY_MEDIA_JOB_KIND) {
    return inspectMediaAsset(item.payload);
  }
  if (item.kind === HEAVY_RENDER_JOB_KIND) {
    return renderDocument(item.payload as RenderDocumentInput);
  }
  if (item.kind === MEDIA_TRANSCRIBE_JOB_KIND) {
    return transcribeAudio(item.payload as TranscribeInput);
  }
  throw new Error(`Unsupported heavy work kind: ${item.kind}`);
}

/**
 * Claims and executes queued heavy media/diagram tasks inside the existing worker tick,
 * reusing Postgres SKIP LOCKED work_items instead of creating a parallel background loop.
 */
export async function processHeavyWorkTick(deps: {
  queue: Pick<WorkQueue, "claim" | "finish" | "release">;
  owner: string;
  leaseMs?: number;
  limit?: number;
  handlers?: Partial<Record<HeavyJobKind, HeavyJobHandler>>;
}): Promise<{ claimed: number; finished: number; released: number }> {
  const leaseMs = deps.leaseMs ?? HEAVY_LEASE_MS;
  const limit = deps.limit ?? HEAVY_BATCH_LIMIT;
  let claimed = 0;
  let finished = 0;
  let released = 0;

  for (const kind of HEAVY_JOB_KINDS) {
    const items = await deps.queue.claim({
      kind,
      owner: deps.owner,
      leaseMs,
      limit,
    });
    claimed += items.length;
    for (const item of items) {
      try {
        await runHeavyJob(item, deps.handlers);
        await deps.queue.finish({
          kind: item.kind,
          key: item.key,
          owner: deps.owner,
        });
        finished += 1;
      } catch (error) {
        const reason = (
          error instanceof Error ? error.message : String(error)
        ).slice(0, 500);
        await deps.queue.release({
          kind: item.kind,
          key: item.key,
          owner: deps.owner,
          delayMs: Math.min(300_000, Math.max(15_000, item.attempts * 15_000)),
          reason,
        });
        released += 1;
      }
    }
  }

  return { claimed, finished, released };
}

/** How often both sweep phases run. A laptop's clock, standing in for the CronJob's schedule. */
const TICK_MS = 30_000;

/*
 * How often the queue is purged of finished (and wedged) items, in ticks rather than
 * milliseconds, so the two cadences cannot drift apart by editing one constant and not the other.
 */
const PURGE_EVERY_N_TICKS = 120;
const PURGE_OLDER_THAN_MS = 24 * 60 * 60 * 1000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Set while a tick is running, so `drainWorker` can wait for it to finish. */
let tickInProgress = false;
/** Resolved when the current tick finishes; set at the start of each tick. */
let tickDone: (() => void) | null = null;

export async function runOneTick(deps: {
  routineOptions: RoutineSweepOptions;
  queue: Pick<WorkQueue, "claim" | "finish" | "release" | "purge">;
  owner: string;
  tickNumber: number;
  heavyHandlers?: Partial<Record<HeavyJobKind, HeavyJobHandler>>;
}): Promise<{
  routineError?: string;
  heavyError?: string;
  heavy?: { claimed: number; finished: number; released: number };
}> {
  if (isPaused()) {
    return { routineError: undefined, heavyError: undefined, heavy: undefined };
  }
  tickInProgress = true;
  const _done = tickDone;
  markBusy();
  let routineError: string | undefined;
  let heavyError: string | undefined;
  let heavy:
    | { claimed: number; finished: number; released: number }
    | undefined;
  try {
    try {
      const { offered } = await offerDueRoutines(deps.routineOptions);
      const report = await dispatchClaimedRoutines(deps.routineOptions);
      console.info(
        JSON.stringify({
          type: "routine-sweep",
          offered,
          considered: report.considered,
          fired: report.fired,
          skipped: report.skipped,
        }),
      );
    } catch (error) {
      routineError = error instanceof Error ? error.message : String(error);
      console.warn(
        JSON.stringify({
          type: "routine-sweep-tick-failed",
          reason: routineError,
        }),
      );
    }

    try {
      heavy = await processHeavyWorkTick({
        queue: deps.queue,
        owner: deps.owner,
        handlers: deps.heavyHandlers,
      });
      if (heavy.claimed > 0) {
        console.info(JSON.stringify({ type: "heavy-work-tick", ...heavy }));
      }
    } catch (error) {
      heavyError = error instanceof Error ? error.message : String(error);
      console.warn(
        JSON.stringify({
          type: "heavy-work-tick-failed",
          reason: heavyError,
        }),
      );
    }

    if (deps.tickNumber === 1 || deps.tickNumber % PURGE_EVERY_N_TICKS === 0) {
      try {
        const routinePurged = await deps.queue.purge({
          kind: ROUTINE_FIRE_KIND,
          olderThanMs: PURGE_OLDER_THAN_MS,
        });
        let heavyPurged = 0;
        for (const kind of HEAVY_JOB_KINDS) {
          heavyPurged += await deps.queue.purge({
            kind,
            olderThanMs: PURGE_OLDER_THAN_MS,
          });
        }
        console.info(
          JSON.stringify({
            type: "routine-sweep-purge",
            purged: routinePurged,
            heavyPurged,
          }),
        );
      } catch (error) {
        console.warn(
          JSON.stringify({
            type: "routine-sweep-purge-failed",
            reason: error instanceof Error ? error.message : String(error),
          }),
        );
      }
    }
  } finally {
    markIdle();
    tickInProgress = false;
    const done = tickDone;
    tickDone = null;
    if (done) done();
  }

  return { routineError, heavyError, heavy };
}

/** Wait for the current tick to finish, if one is running. Resolves at once otherwise. */
export function drainWorker(): Promise<void> {
  if (!tickInProgress) return Promise.resolve();
  return new Promise<void>((resolve) => {
    tickDone = resolve;
  });
}

/** Stop accepting new work on the next tick. In-flight work finishes; no new work is claimed. */
export function cancelMaintenance(): void {
  pauseWorker();
}

/** Resume accepting work after a pause or cancelled maintenance. */
export function resumeMaintenance(): void {
  resumeWorker();
}

/** Recover leases that a lost worker left behind: claimable again on the next sweep. */
export async function recoverAbandonedLeases(
  queue: Pick<WorkQueue, "claim">,
): Promise<{ recovered: number }> {
  let recovered = 0;
  for (const kind of [
    ROUTINE_FIRE_KIND,
    HEAVY_DIAGRAM_JOB_KIND,
    HEAVY_MEDIA_JOB_KIND,
    HEAVY_RENDER_JOB_KIND,
    MEDIA_TRANSCRIBE_JOB_KIND,
  ]) {
    const items = await queue.claim({
      kind,
      owner: "recovery",
      leaseMs: 0,
      limit: 100,
    });
    recovered += items.length;
  }
  return { recovered };
}

/** Purge finished and abandoned work items older than the retention window. */
export async function cleanupAudit(
  queue: Pick<WorkQueue, "purge">,
  olderThanMs: number,
): Promise<number> {
  return queue.purge({
    kind: ROUTINE_FIRE_KIND,
    olderThanMs,
  });
}

async function main(): Promise<void> {
  console.info(`OpenBot worker status: ${workerStatus().status}`);
  const { workerSharedSecret, serverInternalUrl, databaseUrl, owner } =
    loadWorkerEnv();

  const database = createDatabase(databaseUrl);
  const queue = createWorkQueue(database);
  const routineStore = createRoutineStore(database);

  async function dispatch(routineRunId: string): Promise<void> {
    const response = await fetch(routineRunUrl(serverInternalUrl), {
      method: "POST",
      headers: {
        authorization: `Bearer ${workerSharedSecret}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ routineRunId }),
      signal: AbortSignal.timeout(30_000),
    });
    if (response.status !== 202) {
      throw new Error(
        `the server answered ${response.status} rather than 202 when handed a routine run`,
      );
    }
  }

  const routineOptions: RoutineSweepOptions = {
    routineStore,
    queue,
    dispatch,
    owner,
  };

  let tick = 0;
  for (;;) {
    tick += 1;
    await runOneTick({ routineOptions, queue, owner, tickNumber: tick });
    await sleep(TICK_MS);
  }
}

if (import.meta.main) {
  void main();
}
