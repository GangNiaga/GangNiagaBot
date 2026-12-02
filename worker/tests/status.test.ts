import { afterEach, describe, expect, test } from "bun:test";
import type { WorkItem } from "../../server/src/work/queue";
import {
  HEAVY_DIAGRAM_JOB_KIND,
  HEAVY_MEDIA_JOB_KIND,
  inspectMediaAsset,
  processHeavyWorkTick,
  renderDiagramArtifact,
  runOneTick,
} from "../src/index";
import { MEDIA_TRANSCRIBE_JOB_KIND } from "../src/media";
import {
  cancelMaintenance,
  drainWorker,
  recoverAbandonedLeases,
  cleanupAudit,
  resumeMaintenance,
} from "../src/index";
import {
  isPaused,
  markBusy,
  markIdle,
  pauseWorker,
  resumeWorker,
  workerStatus,
} from "../src/status";

describe("worker status", () => {
  test("reports idle, having no jobs to run", () => {
    expect(workerStatus()).toEqual({ status: "idle" });
  });
});

describe("in-place heavy media and diagram worker integration", () => {
  test("processes diagram and media items directly in processHeavyWorkTick and releases invalid items", async () => {
    const finished: Array<{ kind: string; key: string }> = [];
    const released: Array<{ kind: string; key: string; reason?: string }> = [];
    const itemsByKind: Record<string, WorkItem[]> = {
      [HEAVY_DIAGRAM_JOB_KIND]: [
        {
          kind: HEAVY_DIAGRAM_JOB_KIND,
          key: "diag-1",
          payload: { format: "mermaid", source: "graph TD\nA-->B\nB-->C" },
          attempts: 1,
        },
        {
          kind: HEAVY_DIAGRAM_JOB_KIND,
          key: "diag-bad",
          payload: { format: "mermaid", source: "   " },
          attempts: 2,
        },
      ],
      [HEAVY_MEDIA_JOB_KIND]: [
        {
          kind: HEAVY_MEDIA_JOB_KIND,
          key: "media-1",
          payload: {
            mimeType: "image/png",
            bytesBase64: Buffer.from("png-bytes").toString("base64"),
          },
          attempts: 1,
        },
      ],
    };

    const summary = await processHeavyWorkTick({
      owner: "worker-test",
      queue: {
        claim: async ({ kind }) => itemsByKind[kind] ?? [],
        finish: async ({ kind, key }) => {
          finished.push({ kind, key });
          return true;
        },
        release: async ({ kind, key, reason }) => {
          released.push({ kind, key, reason });
          return true;
        },
      },
    });

    expect(summary).toEqual({ claimed: 3, finished: 2, released: 1 });
    expect(finished).toEqual([
      { kind: HEAVY_DIAGRAM_JOB_KIND, key: "diag-1" },
      { kind: HEAVY_MEDIA_JOB_KIND, key: "media-1" },
    ]);
    expect(released).toHaveLength(1);
    expect(released[0]?.key).toBe("diag-bad");
    expect(released[0]?.reason).toContain("source");

    expect(
      renderDiagramArtifact({ format: "mermaid", source: "A-->B" }),
    ).toMatchObject({ kind: HEAVY_DIAGRAM_JOB_KIND, nodeEstimate: 2 });
    expect(
      inspectMediaAsset({ mimeType: "application/pdf", sizeBytes: 1024 }),
    ).toMatchObject({
      kind: HEAVY_MEDIA_JOB_KIND,
      mimeType: "application/pdf",
      sizeBytes: 1024,
    });
    expect(() =>
      inspectMediaAsset({
        mimeType: "image/png",
        bytesBase64: "A".repeat(35_000_000),
      }),
    ).toThrow("Media payload is empty or exceeds 25 MiB worker limit.");
  });

  test("runOneTick runs routine sweep, heavy work tick, and purge inside one unified loop", async () => {
    const purgedKinds: string[] = [];
    const result = await runOneTick({
      owner: "worker-1",
      tickNumber: 1,
      routineOptions: {
        owner: "worker-1",
        routineStore: {
          recordSweep: async () => undefined,
          recordSweepHeartbeat: async () => undefined,
          dueRoutines: async () => [],
          claimDueRoutines: async () => [],
          claimDue: async () => [],
          reapAbandonedRuns: async () => 0,
        } as unknown as Parameters<
          typeof runOneTick
        >[0]["routineOptions"]["routineStore"],
        queue: {
          offer: async () => "already",
          claim: async () => [],
          finish: async () => true,
          release: async () => true,
        } as unknown as Parameters<
          typeof runOneTick
        >[0]["routineOptions"]["queue"],
        dispatch: async () => {},
      },
      queue: {
        claim: async () => [],
        finish: async () => true,
        release: async () => true,
        purge: async ({ kind }) => {
          purgedKinds.push(kind);
          return 0;
        },
      },
    });

    expect(result.routineError).toBeUndefined();
    expect(result.heavyError).toBeUndefined();
    expect(result.heavy).toEqual({ claimed: 0, finished: 0, released: 0 });
    expect(purgedKinds).toContain(HEAVY_DIAGRAM_JOB_KIND);
    expect(purgedKinds).toContain(HEAVY_MEDIA_JOB_KIND);
  });
});

describe("worker status reflects real activity, never false ready", () => {
  afterEach(() => {
    resumeWorker();
    markIdle();
  });

  test("reports idle when nothing is running", () => {
    expect(workerStatus()).toEqual({ status: "idle" });
  });

  test("reports busy while a tick runs, then idle again", async () => {
    markBusy();
    expect(workerStatus()).toEqual({ status: "busy" });
    markIdle();
    expect(workerStatus()).toEqual({ status: "idle" });
  });

  test("runOneTick marks busy while processing and idle after", async () => {
    let busySeen = false;
    const delayedQueue = {
      claim: async () => {
        if (!busySeen) busySeen = workerStatus().status === "busy";
        await new Promise((resolve) => setTimeout(resolve, 10));
        return [];
      },
      finish: async () => true,
      release: async () => true,
      purge: async () => 0,
    } as unknown as Parameters<typeof runOneTick>[0]["queue"];

    await runOneTick({
      owner: "worker-1",
      tickNumber: 1,
      routineOptions: {
        owner: "worker-1",
        routineStore: {
          recordSweep: async () => undefined,
          recordSweepHeartbeat: async () => undefined,
          dueRoutines: async () => [],
          claimDueRoutines: async () => [],
          claimDue: async () => [],
          reapAbandonedRuns: async () => 0,
        } as unknown as Parameters<
          typeof runOneTick
        >[0]["routineOptions"]["routineStore"],
        queue: {
          offer: async () => "already",
          claim: async () => [],
          finish: async () => true,
          release: async () => true,
        } as unknown as Parameters<
          typeof runOneTick
        >[0]["routineOptions"]["queue"],
        dispatch: async () => {},
      },
      queue: delayedQueue,
    });

    expect(busySeen).toBe(true);
    expect(workerStatus()).toEqual({ status: "idle" });
  });
});

describe("worker pause and resume", () => {
  afterEach(() => {
    resumeWorker();
  });

  test("pauseWorker sets paused status and blocks new ticks", () => {
    expect(workerStatus()).toEqual({ status: "idle" });
    expect(isPaused()).toBe(false);

    pauseWorker();
    expect(workerStatus()).toEqual({ status: "paused" });
    expect(isPaused()).toBe(true);

    resumeWorker();
    expect(workerStatus()).toEqual({ status: "idle" });
    expect(isPaused()).toBe(false);
  });

  test("cancelMaintenance pauses the worker", () => {
    cancelMaintenance();
    expect(workerStatus()).toEqual({ status: "paused" });
    expect(isPaused()).toBe(true);
    resumeMaintenance();
    expect(workerStatus()).toEqual({ status: "idle" });
  });

  test("runOneTick skips work while paused", async () => {
    let called = false;
    const queue = {
      claim: async () => {
        called = true;
        return [];
      },
      finish: async () => true,
      release: async () => true,
      purge: async () => 0,
    } as unknown as Parameters<typeof runOneTick>[0]["queue"];

    pauseWorker();
    const result = await runOneTick({
      owner: "worker-1",
      tickNumber: 1,
      routineOptions: {
        owner: "worker-1",
        routineStore: {
          recordSweep: async () => undefined,
          recordSweepHeartbeat: async () => undefined,
          dueRoutines: async () => [],
          claimDueRoutines: async () => [],
          claimDue: async () => [],
          reapAbandonedRuns: async () => 0,
        } as unknown as Parameters<
          typeof runOneTick
        >[0]["routineOptions"]["routineStore"],
        queue: {
          offer: async () => "already",
          claim: async () => [],
          finish: async () => true,
          release: async () => true,
        } as unknown as Parameters<
          typeof runOneTick
        >[0]["routineOptions"]["queue"],
        dispatch: async () => {},
      },
      queue,
    });

    expect(called).toBe(false);
    expect(result.routineError).toBeUndefined();
    expect(result.heavyError).toBeUndefined();
    expect(result.heavy).toBeUndefined();
    expect(workerStatus()).toEqual({ status: "paused" });

    resumeWorker();
  });

  test("drainWorker resolves at once when no tick is running", async () => {
    await expect(drainWorker()).resolves.toBeUndefined();
  });

  test("drainWorker waits for an in-flight tick to finish", async () => {
    let releaseTick: (() => void) | undefined;
    const tickStarted = new Promise<void>((resolve) => {
      releaseTick = resolve;
    });

    const slowQueue = {
      claim: async () => {
        await tickStarted;
        return [];
      },
      finish: async () => true,
      release: async () => true,
      purge: async () => 0,
    } as unknown as Parameters<typeof runOneTick>[0]["queue"];

    const tickPromise = runOneTick({
      owner: "worker-1",
      tickNumber: 1,
      routineOptions: {
        owner: "worker-1",
        routineStore: {
          recordSweep: async () => undefined,
          recordSweepHeartbeat: async () => undefined,
          dueRoutines: async () => [],
          claimDueRoutines: async () => [],
          claimDue: async () => [],
          reapAbandonedRuns: async () => 0,
        } as unknown as Parameters<
          typeof runOneTick
        >[0]["routineOptions"]["routineStore"],
        queue: {
          offer: async () => "already",
          claim: async () => [],
          finish: async () => true,
          release: async () => true,
        } as unknown as Parameters<
          typeof runOneTick
        >[0]["routineOptions"]["queue"],
        dispatch: async () => {},
      },
      queue: slowQueue,
    });

    const drainPromise = drainWorker();
    releaseTick!();
    await Promise.all([tickPromise, drainPromise]);
  });
});

describe("worker recover lost worker and audit cleanup", () => {
  test("recoverAbandonedLeases claims expired leases from every job kind", async () => {
    const claimedKinds: string[] = [];
    const queue = {
      claim: async ({ kind }: { kind: string }) => {
        claimedKinds.push(kind);
        return [];
      },
    } as unknown as Pick<
      import("../../server/src/work/queue").WorkQueue,
      "claim"
    >;

    const result = await recoverAbandonedLeases(queue);
    expect(result.recovered).toBe(0);
    expect(claimedKinds).toEqual([
      "routine.fire",
      "media.diagram",
      "media.process",
      "media.render",
      MEDIA_TRANSCRIBE_JOB_KIND,
    ]);
  });

  test("cleanupAudit purges old work items and returns count", async () => {
    let purged = 0;
    let purgedKind: string | undefined;
    const queue = {
      purge: async ({
        kind,
        olderThanMs,
      }: {
        kind: string;
        olderThanMs: number;
      }) => {
        purgedKind = kind;
        purged = olderThanMs;
        return 42;
      },
    } as unknown as Pick<
      import("../../server/src/work/queue").WorkQueue,
      "purge"
    >;

    const count = await cleanupAudit(queue, 7 * 24 * 60 * 60 * 1000);
    expect(count).toBe(42);
    expect(purgedKind).toBe("routine.fire");
    expect(purged).toBe(7 * 24 * 60 * 60 * 1000);
  });
});
