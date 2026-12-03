import { afterEach, describe, expect, test } from "bun:test";
import {
  type Checkpoint,
  cleanupCheckpoints,
  createCheckpoint,
  diffCheckpoints,
  gitManifestPaths,
  hasNestedRepository,
  listCheckpoints,
  restoreCheckpoint,
  retentionPreview,
} from "./checkpoint";

function checkpointOverrides(partial: Partial<Checkpoint>): Checkpoint {
  return {
    id: "checkpoint-1",
    projectId: "project-123",
    createdAt: "2026-11-20T09:00:00.000Z",
    label: "Before deploy",
    storage: "separate",
    manifest: [],
    ...partial,
  };
}

describe("creating an isolated checkpoint", () => {
  test("a checkpoint records the project, label, manifest and separate storage", () => {
    const checkpoint = createCheckpoint({
      projectId: "project-123",
      label: "Before deploy",
      storage: "separate",
      manifest: [
        { path: "src/index.ts", kind: "file", bytes: 120, digest: "abc" },
        { path: "src", kind: "folder" },
      ],
      createdAt: "2026-11-20T09:00:00.000Z",
    });
    expect(checkpoint.id).toMatch(/^checkpoint-\d+$/);
    expect(checkpoint.projectId).toBe("project-123");
    expect(checkpoint.label).toBe("Before deploy");
    expect(checkpoint.storage).toBe("separate");
    expect(checkpoint.createdAt).toBe("2026-11-20T09:00:00.000Z");
    expect(checkpoint.manifest).toHaveLength(2);
  });

  test("the same inputs always yield the same checkpoint id", () => {
    const first = createCheckpoint({
      projectId: "project-123",
      label: "Before deploy",
      storage: "separate",
      manifest: [],
      createdAt: "2026-11-20T09:00:00.000Z",
    });
    const again = createCheckpoint({
      projectId: "project-123",
      label: "Before deploy",
      storage: "separate",
      manifest: [],
      createdAt: "2026-11-20T09:00:00.000Z",
    });
    expect(again.id).toBe(first.id);
  });

  test("a different label yields a different checkpoint id", () => {
    const first = createCheckpoint({
      projectId: "project-123",
      label: "Before deploy",
      storage: "separate",
      manifest: [],
      createdAt: "2026-11-20T09:00:00.000Z",
    });
    const second = createCheckpoint({
      projectId: "project-123",
      label: "After deploy",
      storage: "separate",
      manifest: [],
      createdAt: "2026-11-20T09:00:00.000Z",
    });
    expect(second.id).not.toBe(first.id);
  });

  test("an empty label is not a checkpoint", () => {
    expect(() =>
      createCheckpoint({
        projectId: "project-123",
        label: "",
        storage: "separate",
        manifest: [],
      }),
    ).toThrow("A checkpoint needs a label.");
    expect(() =>
      createCheckpoint({
        projectId: "project-123",
        label: "   ",
        storage: "separate",
        manifest: [],
      }),
    ).toThrow("A checkpoint needs a label.");
  });

  test("only the approved separate checkpoint storage is accepted", () => {
    expect(() =>
      createCheckpoint({
        projectId: "project-123",
        label: "Before deploy",
        storage: "worktree" as never,
        manifest: [],
      }),
    ).toThrow(
      "Checkpoints are kept in a separate namespace, outside the project.",
    );
  });

  test("a checkpoint must not include the project's .git directory", () => {
    expect(() =>
      createCheckpoint({
        projectId: "project-123",
        label: "Before deploy",
        storage: "separate",
        manifest: [{ path: ".git/config", kind: "file", bytes: 40 }],
      }),
    ).toThrow("A checkpoint must not include the project's .git directory");
    expect(() =>
      createCheckpoint({
        projectId: "project-123",
        label: "Before deploy",
        storage: "separate",
        manifest: [{ path: ".git/HEAD", kind: "file" }],
      }),
    ).toThrow("A checkpoint must not include the project's .git directory");
  });

  test("creating a checkpoint does not mutate the input manifest", () => {
    const manifest = [
      { path: "src/index.ts", kind: "file" as const, bytes: 120 },
    ];
    const before = [...manifest];
    createCheckpoint({
      projectId: "project-123",
      label: "Before deploy",
      storage: "separate",
      manifest,
    });
    expect(manifest).toEqual(before);
  });
});

describe("listing a project's checkpoints", () => {
  test("lists only the checkpoints of one project", () => {
    const checkpoints = [
      checkpointOverrides({ id: "checkpoint-1", projectId: "project-a" }),
      checkpointOverrides({ id: "checkpoint-2", projectId: "project-b" }),
      checkpointOverrides({ id: "checkpoint-3", projectId: "project-a" }),
    ];
    expect(listCheckpoints(checkpoints, "project-a").map((c) => c.id)).toEqual([
      "checkpoint-1",
      "checkpoint-3",
    ]);
    expect(listCheckpoints(checkpoints, "project-b").map((c) => c.id)).toEqual([
      "checkpoint-2",
    ]);
  });

  test("a project with no checkpoints lists nothing", () => {
    expect(listCheckpoints([], "project-123")).toEqual([]);
  });
});

describe("restoring a checkpoint", () => {
  test("restores a checkpoint that belongs to the project", () => {
    const checkpoint = checkpointOverrides({ id: "checkpoint-1" });
    const result = restoreCheckpoint(
      [checkpoint],
      "project-123",
      "checkpoint-1",
    );
    if (result.kind !== "restored")
      throw new Error("Expected a restored checkpoint.");
    expect(result.checkpoint.id).toBe("checkpoint-1");
  });

  test("an unknown checkpoint is not found", () => {
    const result = restoreCheckpoint([], "project-123", "checkpoint-missing");
    expect(result).toEqual({
      kind: "not-found",
      checkpointId: "checkpoint-missing",
    });
  });

  test("a checkpoint of another project is not restored", () => {
    const checkpoint = checkpointOverrides({
      id: "checkpoint-1",
      projectId: "project-other",
    });
    const result = restoreCheckpoint(
      [checkpoint],
      "project-123",
      "checkpoint-1",
    );
    expect(result).toEqual({ kind: "not-found", checkpointId: "checkpoint-1" });
  });
});

describe("diffing two checkpoints", () => {
  test("reports added, removed and changed entries", () => {
    const before = checkpointOverrides({
      id: "checkpoint-1",
      manifest: [
        { path: "src/index.ts", kind: "file", bytes: 100, digest: "old" },
        { path: "src/removed.ts", kind: "file", bytes: 50, digest: "gone" },
      ],
    });
    const after = checkpointOverrides({
      id: "checkpoint-2",
      manifest: [
        { path: "src/index.ts", kind: "file", bytes: 120, digest: "new" },
        { path: "src/added.ts", kind: "file", bytes: 30, digest: "fresh" },
      ],
    });
    const diff = diffCheckpoints(before, after);
    expect(diff.added.map((entry) => entry.path)).toEqual(["src/added.ts"]);
    expect(diff.removed.map((entry) => entry.path)).toEqual(["src/removed.ts"]);
    expect(diff.changed.map((entry) => entry.path)).toEqual(["src/index.ts"]);
    expect(diff.changed[0].before.bytes).toBe(100);
    expect(diff.changed[0].after.bytes).toBe(120);
  });

  test("identical checkpoints produce an empty diff", () => {
    const checkpoint = checkpointOverrides({
      manifest: [{ path: "src/index.ts", kind: "file", bytes: 100 }],
    });
    expect(diffCheckpoints(checkpoint, checkpoint)).toEqual({
      added: [],
      removed: [],
      changed: [],
    });
  });
});

describe("retention preview", () => {
  test("keeps the newest checkpoints up to maxCount and previews the rest as removed", () => {
    const checkpoints = [
      checkpointOverrides({
        id: "checkpoint-1",
        createdAt: "2026-11-20T08:00:00.000Z",
      }),
      checkpointOverrides({
        id: "checkpoint-2",
        createdAt: "2026-11-20T09:00:00.000Z",
      }),
      checkpointOverrides({
        id: "checkpoint-3",
        createdAt: "2026-11-20T10:00:00.000Z",
      }),
    ];
    const preview = retentionPreview(
      checkpoints,
      { maxCount: 2 },
      1_732_099_200_000,
    );
    expect(preview.wouldKeep.map((c) => c.id)).toEqual([
      "checkpoint-3",
      "checkpoint-2",
    ]);
    expect(preview.wouldRemove.map((c) => c.id)).toEqual(["checkpoint-1"]);
  });

  test("removes checkpoints older than maxAgeDays", () => {
    const checkpoints = [
      checkpointOverrides({
        id: "checkpoint-1",
        createdAt: "2026-11-01T00:00:00.000Z",
      }),
      checkpointOverrides({
        id: "checkpoint-2",
        createdAt: "2026-11-20T09:00:00.000Z",
      }),
    ];
    const preview = retentionPreview(
      checkpoints,
      { maxCount: 10, maxAgeDays: 7 },
      1_795_770_000_000,
    );
    expect(preview.wouldKeep.map((c) => c.id)).toEqual(["checkpoint-2"]);
    expect(preview.wouldRemove.map((c) => c.id)).toEqual(["checkpoint-1"]);
  });

  test("an empty set previews nothing", () => {
    expect(retentionPreview([], { maxCount: 5 })).toEqual({
      wouldKeep: [],
      wouldRemove: [],
    });
  });
});

describe("confirmed cleanup", () => {
  test("refuses cleanup without explicit confirmation", () => {
    const checkpoint = checkpointOverrides({ id: "checkpoint-1" });
    const result = cleanupCheckpoints({
      checkpoints: [checkpoint],
      checkpointIds: ["checkpoint-1"],
      confirmed: false,
    });
    expect(result).toEqual({
      kind: "refused",
      reason: "confirmation-required",
    });
    expect(
      listCheckpoints(
        result.kind === "refused" ? [] : result.remaining,
        "project-123",
      ),
    ).toEqual([]);
  });

  test("cleans up only the confirmed checkpoints and returns what was removed", () => {
    const checkpoints = [
      checkpointOverrides({ id: "checkpoint-1" }),
      checkpointOverrides({ id: "checkpoint-2", projectId: "project-other" }),
    ];
    const result = cleanupCheckpoints({
      checkpoints,
      checkpointIds: ["checkpoint-1"],
      confirmed: true,
    });
    if (result.kind !== "cleaned")
      throw new Error("Expected cleanup to be confirmed.");
    expect(result.removed.map((checkpoint) => checkpoint.id)).toEqual([
      "checkpoint-1",
    ]);
    expect(result.remaining.map((checkpoint) => checkpoint.id)).toEqual([
      "checkpoint-2",
    ]);
  });

  test("cleaning up unknown ids removes nothing", () => {
    const checkpoint = checkpointOverrides({ id: "checkpoint-1" });
    const result = cleanupCheckpoints({
      checkpoints: [checkpoint],
      checkpointIds: ["checkpoint-missing"],
      confirmed: true,
    });
    if (result.kind !== "cleaned")
      throw new Error("Expected cleanup to be confirmed.");
    expect(result.removed).toEqual([]);
  });
});

describe("preserving the project repository", () => {
  test("detects .git entries anywhere in a manifest", () => {
    expect(gitManifestPaths([{ path: ".git/config", kind: "file" }])).toEqual([
      ".git/config",
    ]);
    expect(gitManifestPaths([{ path: "src/index.ts", kind: "file" }])).toEqual(
      [],
    );
    expect(gitManifestPaths([{ path: "sub/.git/HEAD", kind: "file" }])).toEqual(
      ["sub/.git/HEAD"],
    );
    expect(gitManifestPaths([])).toEqual([]);
  });

  test("detects a nested repository by its .git folder", () => {
    expect(
      hasNestedRepository([{ path: "libs/nested/.git", kind: "folder" }]),
    ).toBe(true);
    expect(hasNestedRepository([{ path: "src/index.ts", kind: "file" }])).toBe(
      false,
    );
  });

  test("createCheckpoint rejects nested repository markers too", () => {
    expect(() =>
      createCheckpoint({
        projectId: "project-123",
        label: "Before deploy",
        storage: "separate",
        manifest: [{ path: "libs/nested/.git", kind: "folder" }],
      }),
    ).toThrow("A checkpoint must not include the project's .git directory");
  });
});

afterEach(() => {
  // No global state to reset: every case builds its own checkpoints.
});
