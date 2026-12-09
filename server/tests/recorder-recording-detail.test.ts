import { expect, test } from "bun:test";
import type { RecordingDetailResponse } from "@openbot/shared/recorder-api";
import { Hono } from "hono";
import { createRecordings } from "../src/recorder/recordings";
import { createRecorderRoutes } from "../src/recorder/routes";
import type { RecorderVariables } from "../src/recorder/variables";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const userId = "user-11111111-1111-4111-8111-111111111111";
const recordingId = "11111111-1111-4111-8111-111111111111";

function makeApp(overrides?: {
  isBoundTo?: (trajectoryId: string, userId: string) => Promise<boolean>;
  summaries?: (ids: string[]) => Promise<
    | {
        items: Array<{
          trajectoryId: string;
          createdAt: string;
          firstEventAt: string | null;
          lastEventAt: string | null;
          eventCount: number;
          workflow: string | null;
          outcome: {
            phase: "started" | "succeeded" | "failed";
            reason: string | null;
          } | null;
        }>;
      }
    | { unavailable: "unavailable" | "unreachable" }
  >;
  get?: (
    userId: string,
    recordingId: string,
  ) => Promise<RecordingDetailResponse | null>;
}) {
  const summariesCalls: string[][] = [];
  const recordings = createRecordings({
    pageForUser: async () => ({ ids: [], nextCursor: null }),
    isBoundTo: overrides?.isBoundTo ?? (async () => true),
    summaries: async (ids: string[]) => {
      summariesCalls.push(ids);
      return overrides?.summaries?.(ids) ?? { items: [] };
    },
    now: () => new Date("2026-01-01T00:00:00Z"),
  });
  const app = new Hono<{ Variables: RecorderVariables }>();
  app.use("*", async (context, next) => {
    context.set("actor", {
      id: userId,
      email: "a@b.c",
      name: "A",
      image: null,
      role: "user",
    });
    await next();
  });
  app.route(
    "/api/recorder",
    createRecorderRoutes({
      connections: {} as never,
      requireUser: async (_context, next) => {
        await next();
      },
      requireRecorder: async (_context, next) => {
        await next();
      },
      allowedExtensionIds: () => [],
      learningSpace: async () => ({
        state: "unassigned",
        containerId: null,
      }),
      user: async () => null,
      sealOrganizationSession: async () => null,
      recordings: {
        list: async () => ({ recordings: [], nextCursor: null }),
        get: overrides?.get
          ? async (u: string, id: string) => overrides.get!(u, id)
          : async (u: string, id: string) => recordings.get(u, id),
      },
    }),
  );
  return { app, summariesCalls };
}

test("non-UUID id returns 400", async () => {
  const { app } = makeApp();
  const res = await app.request("/api/recorder/recordings/not-a-uuid");
  expect(res.status).toBe(400);
  const body = (await res.json()) as { error: string };
  expect(body.error).toBe("Recording ID must be a UUID.");
});

test("unowned uuid returns 404 and does not call summaries", async () => {
  let bound = false;
  const { app, summariesCalls } = makeApp({
    isBoundTo: async (_trajectoryId, _userId) => {
      bound = true;
      return false;
    },
  });
  const res = await app.request(`/api/recorder/recordings/${recordingId}`);
  expect(res.status).toBe(404);
  expect(bound).toBe(true);
  expect(summariesCalls).toEqual([]);
});

test("owned uuid returns 200 with recording detail", async () => {
  const { app } = makeApp({
    summaries: async () => ({
      items: [
        {
          trajectoryId: recordingId,
          createdAt: "2026-01-01T00:00:00Z",
          firstEventAt: "2026-01-01T00:01:00Z",
          lastEventAt: "2026-01-01T00:05:00Z",
          eventCount: 12,
          workflow: "My Recording",
          outcome: { phase: "succeeded", reason: null },
        },
      ],
    }),
  });
  const res = await app.request(`/api/recorder/recordings/${recordingId}`);
  expect(res.status).toBe(200);
  const body = (await res.json()) as {
    recording: {
      id: string;
      title: string | null;
      recordedAt: string;
      ended: string;
      reason: string | null;
      eventCount: number | null;
      firstEventAt: string | null;
      lastEventAt: string | null;
    };
  };
  expect(body.recording.id).toBe(recordingId);
  expect(body.recording.title).toBe("My Recording");
  expect(body.recording.ended).toBe("succeeded");
  expect(body.recording.eventCount).toBe(12);
  expect(body.recording.firstEventAt).toBe("2026-01-01T00:01:00Z");
  expect(body.recording.lastEventAt).toBe("2026-01-01T00:05:00Z");
  expect(UUID.test(body.recording.id)).toBe(true);
});

test("intelligence unreachable returns 200 with unavailable", async () => {
  const { app } = makeApp({
    summaries: async () => ({ unavailable: "unreachable" }),
  });
  const res = await app.request(`/api/recorder/recordings/${recordingId}`);
  expect(res.status).toBe(200);
  const body = (await res.json()) as {
    unavailable: "unavailable" | "unreachable";
  };
  expect(body).toEqual({ unavailable: "unreachable" });
});
