import { beforeEach, describe, expect, test } from "bun:test";
import { Hono, type MiddlewareHandler } from "hono";
import type { AccessContext } from "../src/access/context";
import type { AppVariables, AuthenticatedActor } from "../src/auth/guards";
import type { Database } from "../src/db/client";
import { createLibraryRoutes } from "../src/library/routes";
import {
  applyEditBatch,
  createTimeline,
  deleteTimeline,
  type EditBatchInput,
  inspectTimeline,
  listTimelines,
  renameTimeline,
  resetTimelineStore,
  TimelineConflictError,
  TimelineNotFoundError,
  TimelineValidationError,
  timelinePreview,
  undoTimelineEdit,
} from "../src/library/timeline";

function makeUndoToken(
  timelineId: string,
  fromRevision: number,
  toRevision: number,
  operationsSnapshot: unknown[],
): string {
  const payload = { timelineId, fromRevision, toRevision, operationsSnapshot };
  return `undo-timeline1:${Buffer.from(JSON.stringify(payload)).toString("base64url")}`;
}

const actor: AuthenticatedActor = {
  id: "user-1",
  email: "u1@example.com",
  role: "user",
};

const requireUser: MiddlewareHandler<{ Variables: AppVariables }> = async (
  context,
  next,
) => {
  context.set("actor", actor);
  await next();
};

const fakeDb = {
  select: () => ({
    from: () => ({
      where: () => ({
        orderBy: async () => [],
        limit: async () => [{ id: "proj-1", name: "Project One", revision: 1 }],
        innerJoin: () => ({
          where: () => ({
            orderBy: () => ({
              limit: async () => [],
            }),
          }),
        }),
      }),
    }),
  }),
  insert: () => ({
    values: () => ({
      returning: async () => [
        { id: "proj-1", name: "Project One", revision: 1 },
      ],
    }),
  }),
  update: () => ({
    set: () => ({
      where: () => ({
        returning: async () => [{ id: "proj-1", name: "Updated", revision: 2 }],
      }),
    }),
  }),
  delete: () => ({
    where: async () => [],
  }),
  execute: async () => [],
} as unknown as Database;

const accessContext: AccessContext = {
  actor,
  scope: { kind: "personal", ownerUserId: "user-1" },
  requestId: "req-1",
};

beforeEach(() => {
  resetTimelineStore();
});

function buildApp() {
  const app = new Hono<{ Variables: AppVariables }>();
  app.route(
    "/api/library",
    createLibraryRoutes({
      database: fakeDb,
      requireUser,
      accessContextDeps: undefined,
    }),
  );
  return app;
}

describe("Timeline service — validation (no DB)", () => {
  test("createTimeline rejects empty name", async () => {
    await expect(createTimeline(fakeDb, "proj-1", "")).rejects.toThrow(
      TimelineValidationError,
    );
  });

  test("createTimeline rejects whitespace-only name", async () => {
    await expect(createTimeline(fakeDb, "proj-1", "   ")).rejects.toThrow(
      TimelineValidationError,
    );
  });

  test("renameTimeline rejects missing timeline", async () => {
    await expect(
      renameTimeline(fakeDb, "timeline-missing", "New Name", 1),
    ).rejects.toThrow(TimelineNotFoundError);
  });

  test("deleteTimeline rejects missing timeline", async () => {
    await expect(deleteTimeline(fakeDb, "timeline-missing", 1)).rejects.toThrow(
      TimelineNotFoundError,
    );
  });

  test("inspectTimeline returns null for missing timeline", async () => {
    const result = await inspectTimeline(fakeDb, "timeline-missing");
    expect(result).toBeNull();
  });

  test("applyEditBatch rejects missing timeline", async () => {
    const input: EditBatchInput = {
      timelineId: "timeline-missing",
      expectedRevision: 1,
      operations: [
        {
          kind: "add",
          clip: {
            trackId: "track-1",
            trackKind: "video",
            startTime: 0,
            duration: 10,
            sourceRef: "studio://import/clip.mp4",
          },
        },
      ],
    };
    await expect(applyEditBatch(fakeDb, input)).rejects.toThrow(
      TimelineNotFoundError,
    );
  });

  test("applyEditBatch rejects stale revision", async () => {
    const timeline = await createTimeline(fakeDb, "proj-1", "Test Timeline");
    const input: EditBatchInput = {
      timelineId: timeline.timelineId,
      expectedRevision: 99,
      operations: [
        {
          kind: "add",
          clip: {
            trackId: "track-1",
            trackKind: "video",
            startTime: 0,
            duration: 10,
            sourceRef: "studio://import/clip.mp4",
          },
        },
      ],
    };
    await expect(applyEditBatch(fakeDb, input)).rejects.toThrow(
      TimelineConflictError,
    );
  });

  test("validateEditBatch rejects invalid trackKind", async () => {
    const timeline = await createTimeline(fakeDb, "proj-1", "Test Timeline");
    const input: EditBatchInput = {
      timelineId: timeline.timelineId,
      expectedRevision: timeline.revision,
      operations: [
        {
          kind: "add",
          clip: {
            trackId: "track-1",
            trackKind: "subtitle" as never,
            startTime: 0,
            duration: 10,
            sourceRef: "studio://import/clip.mp4",
          },
        },
      ],
    };
    await expect(applyEditBatch(fakeDb, input)).rejects.toThrow(
      TimelineValidationError,
    );
  });
});

describe("Timeline service — create, list, inspect, rename, delete", () => {
  test("create and inspect timeline round-trip", async () => {
    const created = await createTimeline(fakeDb, "proj-1", "My Timeline");
    expect(created.name).toBe("My Timeline");
    expect(created.projectId).toBe("proj-1");
    expect(created.revision).toBe(1);
    expect(created.timelineId).toContain("timeline-");
    expect(created.tracks).toEqual([]);
    expect(created.clips).toEqual([]);

    const inspected = await inspectTimeline(fakeDb, created.timelineId);
    expect(inspected).not.toBeNull();
    expect(inspected?.timelineId).toBe(created.timelineId);
    expect(inspected?.name).toBe("My Timeline");
    expect(inspected?.revision).toBe(1);
  });

  test("list timelines scoped to project", async () => {
    await createTimeline(fakeDb, "proj-1", "Timeline A");
    await createTimeline(fakeDb, "proj-1", "Timeline B");
    await createTimeline(fakeDb, "proj-2", "Timeline C");

    const proj1 = await listTimelines(fakeDb, "proj-1");
    expect(proj1.map((t) => t.name).sort()).toEqual([
      "Timeline A",
      "Timeline B",
    ]);

    const proj2 = await listTimelines(fakeDb, "proj-2");
    expect(proj2.map((t) => t.name)).toEqual(["Timeline C"]);
  });

  test("rename timeline bumps revision", async () => {
    const created = await createTimeline(fakeDb, "proj-1", "Old Name");
    const renamed = await renameTimeline(
      fakeDb,
      created.timelineId,
      "New Name",
      created.revision,
    );
    expect(renamed.name).toBe("New Name");
    expect(renamed.revision).toBe(2);

    const inspected = await inspectTimeline(fakeDb, created.timelineId);
    expect(inspected?.name).toBe("New Name");
    expect(inspected?.revision).toBe(2);
  });

  test("rename timeline rejects stale revision", async () => {
    const created = await createTimeline(fakeDb, "proj-1", "Old Name");
    await expect(
      renameTimeline(fakeDb, created.timelineId, "New Name", 99),
    ).rejects.toThrow(TimelineConflictError);
  });

  test("delete timeline removes it", async () => {
    const created = await createTimeline(fakeDb, "proj-1", "To Delete");
    const result = await deleteTimeline(fakeDb, created.timelineId, 1);
    expect(result.revision).toBe(2);

    const inspected = await inspectTimeline(fakeDb, created.timelineId);
    expect(inspected).toBeNull();
  });

  test("delete timeline rejects stale revision", async () => {
    const created = await createTimeline(fakeDb, "proj-1", "To Delete");
    await expect(
      deleteTimeline(fakeDb, created.timelineId, 99),
    ).rejects.toThrow(TimelineConflictError);
  });
});

describe("Timeline service — edit batch operations", () => {
  test("add clip then inspect preview", async () => {
    const created = await createTimeline(fakeDb, "proj-1", "Edit Timeline");
    const input: EditBatchInput = {
      timelineId: created.timelineId,
      expectedRevision: created.revision,
      operations: [
        {
          kind: "add",
          clip: {
            trackId: "video-1",
            trackKind: "video",
            startTime: 0,
            duration: 10,
            sourceRef: "studio://import/intro.mp4",
            title: "Intro clip",
          },
        },
        {
          kind: "add",
          clip: {
            trackId: "audio-1",
            trackKind: "audio",
            startTime: 0,
            duration: 10,
            sourceRef: "studio://import/audio.wav",
            volume: 0.8,
          },
        },
      ],
    };
    const result = await applyEditBatch(fakeDb, input);
    expect(result.dryRun).toBe(false);
    expect(result.revision).toBe(3);
    expect(result.applied).toHaveLength(2);

    const inspected = await inspectTimeline(fakeDb, created.timelineId);
    expect(inspected?.revision).toBe(3);
    expect(inspected?.clips).toHaveLength(2);
    expect(inspected?.tracks).toHaveLength(2);
    expect(inspected?.clips[0].title).toBe("Intro clip");
    expect(inspected?.clips[1].volume).toBe(0.8);
  });

  test("dry-run does not persist changes", async () => {
    const created = await createTimeline(fakeDb, "proj-1", "Dry Run");
    const input: EditBatchInput = {
      timelineId: created.timelineId,
      expectedRevision: created.revision,
      operations: [
        {
          kind: "add",
          clip: {
            trackId: "video-1",
            trackKind: "video",
            startTime: 0,
            duration: 5,
            sourceRef: "studio://import/preview.mp4",
          },
        },
      ],
      dryRun: true,
    };
    const result = await applyEditBatch(fakeDb, input);
    expect(result.dryRun).toBe(true);
    expect(result.revision).toBe(1); // unchanged
    expect(result.preview?.clips).toHaveLength(1);

    const inspected = await inspectTimeline(fakeDb, created.timelineId);
    expect(inspected?.revision).toBe(1); // not persisted
    expect(inspected?.clips).toHaveLength(0);
  });

  test("trim clip updates duration", async () => {
    const created = await createTimeline(fakeDb, "proj-1", "Trim Test");
    const addResult = await applyEditBatch(fakeDb, {
      timelineId: created.timelineId,
      expectedRevision: created.revision,
      operations: [
        {
          kind: "add",
          clip: {
            trackId: "video-1",
            trackKind: "video",
            startTime: 0,
            duration: 20,
            sourceRef: "studio://import/long.mp4",
          },
        },
      ],
    });
    const clipId = addResult.preview?.clips[0].clipId;
    expect(clipId).toBeDefined();

    const trimmed = await applyEditBatch(fakeDb, {
      timelineId: created.timelineId,
      expectedRevision: addResult.revision,
      operations: [{ kind: "trim", clipId, startTime: 5, duration: 10 }],
    });
    expect(trimmed.revision).toBe(3);

    const inspected = await inspectTimeline(fakeDb, created.timelineId);
    const clip = inspected?.clips.find((c) => c.clipId === clipId);
    expect(clip?.startTime).toBe(5);
    expect(clip?.duration).toBe(10);
  });

  test("move clip changes track and start time", async () => {
    const created = await createTimeline(fakeDb, "proj-1", "Move Test");
    const addResult = await applyEditBatch(fakeDb, {
      timelineId: created.timelineId,
      expectedRevision: created.revision,
      operations: [
        {
          kind: "add",
          clip: {
            trackId: "video-1",
            trackKind: "video",
            startTime: 0,
            duration: 10,
            sourceRef: "studio://import/clip.mp4",
          },
        },
      ],
    });
    const clipId = addResult.preview?.clips[0].clipId;

    const moved = await applyEditBatch(fakeDb, {
      timelineId: created.timelineId,
      expectedRevision: addResult.revision,
      operations: [{ kind: "move", clipId, trackId: "video-2", startTime: 15 }],
    });
    expect(moved.revision).toBe(3);

    const inspected = await inspectTimeline(fakeDb, created.timelineId);
    const clip = inspected?.clips.find((c) => c.clipId === clipId);
    expect(clip?.trackId).toBe("video-2");
    expect(clip?.startTime).toBe(15);
    expect(inspected?.tracks).toHaveLength(2);
  });

  test("lift removes clip", async () => {
    const created = await createTimeline(fakeDb, "proj-1", "Lift Test");
    const addResult = await applyEditBatch(fakeDb, {
      timelineId: created.timelineId,
      expectedRevision: created.revision,
      operations: [
        {
          kind: "add",
          clip: {
            trackId: "video-1",
            trackKind: "video",
            startTime: 0,
            duration: 10,
            sourceRef: "studio://import/clip.mp4",
          },
        },
      ],
    });
    const clipId = addResult.preview?.clips[0].clipId;

    const lifted = await applyEditBatch(fakeDb, {
      timelineId: created.timelineId,
      expectedRevision: addResult.revision,
      operations: [{ kind: "lift", clipId }],
    });
    expect(lifted.revision).toBe(3);

    const inspected = await inspectTimeline(fakeDb, created.timelineId);
    expect(inspected?.clips).toHaveLength(0);
  });

  test("ripple shifts clip start time", async () => {
    const created = await createTimeline(fakeDb, "proj-1", "Ripple Test");
    const addResult = await applyEditBatch(fakeDb, {
      timelineId: created.timelineId,
      expectedRevision: created.revision,
      operations: [
        {
          kind: "add",
          clip: {
            trackId: "video-1",
            trackKind: "video",
            startTime: 10,
            duration: 5,
            sourceRef: "studio://import/clip.mp4",
          },
        },
      ],
    });
    const clipId = addResult.preview?.clips[0].clipId;

    const rippled = await applyEditBatch(fakeDb, {
      timelineId: created.timelineId,
      expectedRevision: addResult.revision,
      operations: [{ kind: "ripple", clipId, delta: -5 }],
    });
    expect(rippled.revision).toBe(3);

    const inspected = await inspectTimeline(fakeDb, created.timelineId);
    const clip = inspected?.clips.find((c) => c.clipId === clipId);
    expect(clip?.startTime).toBe(5);
  });

  test("edit batch rejects unknown clip for trim", async () => {
    const created = await createTimeline(fakeDb, "proj-1", "Bad Trim");
    await expect(
      applyEditBatch(fakeDb, {
        timelineId: created.timelineId,
        expectedRevision: created.revision,
        operations: [
          {
            kind: "trim",
            clipId: "clip-does-not-exist",
            startTime: 0,
            duration: 5,
          },
        ],
      }),
    ).rejects.toThrow(TimelineNotFoundError);
  });

  test("timelinePreview computes duration and counts", () => {
    const preview = timelinePreview({
      timelineId: "t-1",
      projectId: "p-1",
      name: "Preview",
      revision: 1,
      tracks: [
        { trackId: "v1", kind: "video", name: "Video", revision: 1 },
        { trackId: "a1", kind: "audio", name: "Audio", revision: 1 },
      ],
      clips: [
        {
          clipId: "c1",
          trackId: "v1",
          trackKind: "video",
          startTime: 0,
          duration: 10,
          sourceRef: "s1",
          revision: 1,
        },
        {
          clipId: "c2",
          trackId: "v1",
          trackKind: "video",
          startTime: 10,
          duration: 15,
          sourceRef: "s2",
          revision: 1,
        },
      ],
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    });
    expect(preview.duration).toBe(25);
    expect(preview.trackCount).toBe(2);
    expect(preview.clipCount).toBe(2);
  });
});

describe("Timeline service — undo", () => {
  test("undo restores previous revision", async () => {
    const created = await createTimeline(fakeDb, "proj-1", "Undo Test");
    const addResult = await applyEditBatch(fakeDb, {
      timelineId: created.timelineId,
      expectedRevision: created.revision,
      operations: [
        {
          kind: "add",
          clip: {
            trackId: "video-1",
            trackKind: "video",
            startTime: 0,
            duration: 10,
            sourceRef: "studio://import/clip.mp4",
          },
        },
      ],
    });

    const timelineBefore = await inspectTimeline(fakeDb, created.timelineId);
    expect(timelineBefore?.revision).toBe(2);

    // Build an undo token from the add result's preview (revision 1 -> 2)
    const undoToken = makeUndoToken(created.timelineId, 1, 2, [
      {
        kind: "add",
        clip: {
          trackId: "video-1",
          trackKind: "video",
          startTime: 0,
          duration: 10,
          sourceRef: "studio://import/clip.mp4",
          revision: 1,
        },
      },
    ]);

    const undone = await undoTimelineEdit(fakeDb, { undoToken });
    expect(undone.revision).toBe(1);

    const inspected = await inspectTimeline(fakeDb, created.timelineId);
    expect(inspected?.revision).toBe(1);
    expect(inspected?.clips).toHaveLength(0);
  });

  test("undo rejects stale revision", async () => {
    const created = await createTimeline(fakeDb, "proj-1", "Undo Conflict");
    const undoToken = makeUndoToken(created.timelineId, 1, 99, []);

    await expect(undoTimelineEdit(fakeDb, { undoToken })).rejects.toThrow(
      TimelineConflictError,
    );
  });

  test("undo rejects invalid token", async () => {
    await expect(
      undoTimelineEdit(fakeDb, { undoToken: "not-a-valid-token" }),
    ).rejects.toThrow(TimelineValidationError);
  });
});

describe("Timeline routes — HTTP", () => {
  test("creates a timeline through HTTP", async () => {
    const app = buildApp();
    const res = await app.request("/api/library/timelines", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ projectId: "proj-1", name: "HTTP Timeline" }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.timeline.name).toBe("HTTP Timeline");
    expect(body.timeline.projectId).toBe("proj-1");
    expect(body.timeline.revision).toBe(1);
  });

  test("lists timelines through HTTP", async () => {
    const app = buildApp();
    await createTimeline(fakeDb, "proj-1", "Route Timeline A");
    await createTimeline(fakeDb, "proj-1", "Route Timeline B");

    const res = await app.request("/api/library/timelines?projectId=proj-1");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.timelines.map((t: { name: string }) => t.name).sort()).toEqual([
      "Route Timeline A",
      "Route Timeline B",
    ]);
  });

  test("lists timelines rejects missing projectId", async () => {
    const app = buildApp();
    const res = await app.request("/api/library/timelines");
    expect(res.status).toBe(400);
  });

  test("applies edit batch through HTTP", async () => {
    const app = buildApp();
    const created = await createTimeline(fakeDb, "proj-1", "HTTP Edit");

    const res = await app.request(
      `/api/library/timelines/${created.timelineId}/edits`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          expectedRevision: created.revision,
          operations: [
            {
              kind: "add",
              clip: {
                trackId: "video-1",
                trackKind: "video",
                startTime: 0,
                duration: 10,
                sourceRef: "studio://import/http.mp4",
              },
            },
          ],
        }),
      },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.dryRun).toBe(false);
    expect(body.revision).toBe(2);
    expect(body.applied).toHaveLength(1);
  });

  test("dry-run through HTTP does not persist", async () => {
    const app = buildApp();
    const created = await createTimeline(fakeDb, "proj-1", "HTTP Dry");

    const res = await app.request(
      `/api/library/timelines/${created.timelineId}/edits`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          expectedRevision: created.revision,
          dryRun: true,
          operations: [
            {
              kind: "add",
              clip: {
                trackId: "video-1",
                trackKind: "video",
                startTime: 0,
                duration: 5,
                sourceRef: "studio://import/dry.mp4",
              },
            },
          ],
        }),
      },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.dryRun).toBe(true);
    expect(body.revision).toBe(1);
    expect(body.preview?.clips).toHaveLength(1);

    const inspected = await inspectTimeline(fakeDb, created.timelineId);
    expect(inspected?.revision).toBe(1);
    expect(inspected?.clips).toHaveLength(0);
  });
});
