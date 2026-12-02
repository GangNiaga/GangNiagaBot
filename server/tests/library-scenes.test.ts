import { afterEach, describe, expect, test } from "bun:test";
import {
  BoundedJobs,
  defaultBoundedJobs,
  detectScenes,
  inspectScene,
  listScenes,
  resetSceneStore,
  type Scene,
  type SceneDetectionInput,
  SceneValidationError,
} from "../src/library/scenes";

const noDb = {} as unknown as Parameters<typeof detectScenes>[0];

const sceneInput: SceneDetectionInput = {
  projectId: "proj-1",
  mediaEntryId: "media-1",
  scenes: [
    { start: 0, end: 5, label: "Opening", thumbnail: "thumb-1.png" },
    { start: 5, end: 10, label: "Middle" },
    { start: 10, end: 15, label: "Closing" },
  ],
};

describe("library scenes core", () => {
  afterEach(() => {
    resetSceneStore();
  });

  test("detectScenes creates scenes with timecodes and stores them", async () => {
    const created = await detectScenes(noDb, sceneInput);
    expect(created).toHaveLength(3);
    expect(created[0].sceneId).toStartWith("scene-");
    expect(created[0].projectId).toBe("proj-1");
    expect(created[0].mediaEntryId).toBe("media-1");
    expect(created[0].start).toBe(0);
    expect(created[0].end).toBe(5);
    expect(created[0].label).toBe("Opening");
    expect(created[0].thumbnail).toBe("thumb-1.png");
    expect(typeof created[0].createdAt).toBe("string");
  });

  test("detectScenes requires projectId, mediaEntryId and at least one scene", async () => {
    await expect(
      detectScenes(noDb, { ...sceneInput, projectId: "" }),
    ).rejects.toThrow(SceneValidationError);
    await expect(
      detectScenes(noDb, { ...sceneInput, mediaEntryId: "" }),
    ).rejects.toThrow(SceneValidationError);
    await expect(
      detectScenes(noDb, { ...sceneInput, scenes: [] }),
    ).rejects.toThrow(SceneValidationError);
  });

  test("detectScenes rejects invalid scene start/end", async () => {
    await expect(
      detectScenes(noDb, {
        ...sceneInput,
        scenes: [{ start: -1, end: 5 }],
      }),
    ).rejects.toThrow(SceneValidationError);
    await expect(
      detectScenes(noDb, {
        ...sceneInput,
        scenes: [{ start: 5, end: 5 }],
      }),
    ).rejects.toThrow(SceneValidationError);
    await expect(
      detectScenes(noDb, {
        ...sceneInput,
        scenes: [{ start: 5, end: 1 }],
      }),
    ).rejects.toThrow(SceneValidationError);
  });

  test("listScenes returns scenes for the project ordered by start time", async () => {
    await detectScenes(noDb, sceneInput);
    const all = await listScenes(noDb, { projectId: "proj-1" });
    expect(all).toHaveLength(3);
    expect(all[0].start).toBe(0);
    expect(all[1].start).toBe(5);
    expect(all[2].start).toBe(10);
  });

  test("listScenes filters by mediaEntryId when provided", async () => {
    await detectScenes(noDb, sceneInput);
    await detectScenes(noDb, {
      ...sceneInput,
      mediaEntryId: "media-2",
      scenes: [{ start: 0, end: 3, label: "Other" }],
    });

    const filtered = await listScenes(noDb, {
      projectId: "proj-1",
      mediaEntryId: "media-1",
    });
    expect(filtered).toHaveLength(3);
    expect(filtered.every((s) => s.mediaEntryId === "media-1")).toBe(true);
  });

  test("inspectScene returns a single scene by id", async () => {
    const created = await detectScenes(noDb, sceneInput);
    const found = await inspectScene(noDb, created[0].sceneId);
    expect(found).not.toBeNull();
    expect(found!.start).toBe(0);
    expect(found!.end).toBe(5);
  });

  test("inspectScene returns null for unknown id", async () => {
    const found = await inspectScene(noDb, "scene-missing");
    expect(found).toBeNull();
  });

  test("BoundedJobs caps concurrent jobs and releases them", () => {
    const jobs = new BoundedJobs({ maxConcurrent: 2, ttlMs: 1000 });
    expect(jobs.maxConcurrentCount()).toBe(2);
    expect(jobs.isAtCapacity()).toBe(false);

    const j1 = jobs.claim("media.transcribe", "owner-1");
    const j2 = jobs.claim("media.transcribe", "owner-1");
    expect(j1).not.toBeNull();
    expect(j2).not.toBeNull();
    expect(jobs.activeCount()).toBe(2);
    expect(jobs.isAtCapacity()).toBe(true);

    const j3 = jobs.claim("media.transcribe", "owner-1");
    expect(j3).toBeNull();

    expect(jobs.release(j1!.jobId)).toBe(true);
    expect(jobs.activeCount()).toBe(1);
    expect(jobs.isAtCapacity()).toBe(false);

    const j4 = jobs.claim("media.transcribe", "owner-1");
    expect(j4).not.toBeNull();
    expect(jobs.release(j2!.jobId)).toBe(true);
    expect(jobs.release(j4!.jobId)).toBe(true);
    expect(jobs.activeCount()).toBe(0);
  });

  test("defaultBoundedJobs is a shared bounded job registry", () => {
    expect(defaultBoundedJobs.maxConcurrentCount()).toBeGreaterThan(0);
  });

  test("Scene is a valid type shape", () => {
    const scene: Scene = {
      sceneId: "scene-1",
      projectId: "proj-1",
      mediaEntryId: "media-1",
      start: 0,
      end: 5,
      label: "Opening",
      createdAt: "2026-01-01T00:00:00Z",
    };
    expect(scene.sceneId).toBe("scene-1");
    expect(scene.end).toBeGreaterThan(scene.start);
  });
});
