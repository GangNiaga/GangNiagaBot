export type CheckpointStorage = "separate";

export type CheckpointEntry = {
  path: string;
  kind: "file" | "folder";
  bytes?: number;
  digest?: string;
};

export type Checkpoint = {
  id: string;
  projectId: string;
  createdAt: string;
  label: string;
  storage: CheckpointStorage;
  manifest: CheckpointEntry[];
};

export type CheckpointDiff = {
  added: CheckpointEntry[];
  removed: { path: string; kind: "file" | "folder" }[];
  changed: {
    path: string;
    before: CheckpointEntry;
    after: CheckpointEntry;
  }[];
};

export type RetentionPolicy = {
  maxCount: number;
  maxAgeDays?: number;
};

export type RetentionPreview = {
  wouldKeep: Checkpoint[];
  wouldRemove: Checkpoint[];
};

export type RestoreOutcome =
  | { kind: "restored"; checkpoint: Checkpoint }
  | { kind: "not-found"; checkpointId: string };

export type CleanupOutcome =
  | { kind: "cleaned"; removed: Checkpoint[]; remaining: Checkpoint[] }
  | { kind: "refused"; reason: "confirmation-required" };

function checkpointId(
  projectId: string,
  createdAt: string,
  label: string,
): string {
  let hash = 5381;
  const input = `${projectId}|${createdAt}|${label}`;
  for (let index = 0; index < input.length; index += 1) {
    hash = ((hash << 5) + hash + input.charCodeAt(index)) | 0;
  }
  return `checkpoint-${Math.abs(hash)}`;
}

function normalisePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/\/+$/, "");
}

export function isGitPath(path: string): boolean {
  return normalisePath(path).split("/").includes(".git");
}

export function gitManifestPaths(manifest: CheckpointEntry[]): string[] {
  return manifest
    .filter((entry) => isGitPath(entry.path))
    .map((entry) => entry.path);
}

export function hasNestedRepository(manifest: CheckpointEntry[]): boolean {
  return manifest.some(
    (entry) => entry.kind === "folder" && isGitPath(entry.path),
  );
}

export function createCheckpoint(input: {
  projectId: string;
  label: string;
  storage: CheckpointStorage;
  manifest: CheckpointEntry[];
  createdAt?: string;
}): Checkpoint {
  const labelTrimmed = input.label.trim();
  if (!labelTrimmed) {
    throw new Error("A checkpoint needs a label.");
  }
  if (input.storage !== "separate") {
    throw new Error(
      "Checkpoints are kept in a separate namespace, outside the project.",
    );
  }
  const gitPaths = gitManifestPaths(input.manifest);
  if (gitPaths.length > 0) {
    throw new Error(
      "A checkpoint must not include the project's .git directory: " +
        gitPaths.join(", "),
    );
  }
  const createdAt = input.createdAt ?? new Date().toISOString();
  return {
    id: checkpointId(input.projectId, createdAt, labelTrimmed),
    projectId: input.projectId,
    createdAt,
    label: labelTrimmed,
    storage: input.storage,
    manifest: [...input.manifest],
  };
}

export function listCheckpoints(
  checkpoints: Checkpoint[],
  projectId: string,
): Checkpoint[] {
  return checkpoints.filter((checkpoint) => checkpoint.projectId === projectId);
}

export function restoreCheckpoint(
  checkpoints: Checkpoint[],
  projectId: string,
  checkpointId: string,
): RestoreOutcome {
  const checkpoint = checkpoints.find(
    (candidate) =>
      candidate.id === checkpointId && candidate.projectId === projectId,
  );
  if (!checkpoint) {
    return { kind: "not-found", checkpointId };
  }
  return { kind: "restored", checkpoint };
}

export function diffCheckpoints(
  before: Checkpoint,
  after: Checkpoint,
): CheckpointDiff {
  const beforeByPath = new Map(
    before.manifest.map((entry) => [entry.path, entry]),
  );
  const afterByPath = new Map(
    after.manifest.map((entry) => [entry.path, entry]),
  );
  const added: CheckpointEntry[] = [];
  const removed: { path: string; kind: "file" | "folder" }[] = [];
  const changed: {
    path: string;
    before: CheckpointEntry;
    after: CheckpointEntry;
  }[] = [];
  for (const [path, entry] of afterByPath) {
    const previous = beforeByPath.get(path);
    if (previous === undefined) {
      added.push(entry);
    } else if (
      previous.kind !== entry.kind ||
      previous.bytes !== entry.bytes ||
      previous.digest !== entry.digest
    ) {
      changed.push({ path, before: previous, after: entry });
    }
  }
  for (const [path, entry] of beforeByPath) {
    if (!afterByPath.has(path)) {
      removed.push({ path, kind: entry.kind });
    }
  }
  return { added, removed, changed };
}

export function retentionPreview(
  checkpoints: Checkpoint[],
  policy: RetentionPolicy,
  now: number = Date.now(),
): RetentionPreview {
  const ordered = [...checkpoints].sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
  const cutoff =
    policy.maxAgeDays === undefined
      ? null
      : new Date(now - policy.maxAgeDays * 24 * 60 * 60 * 1000).toISOString();
  const wouldKeep: Checkpoint[] = [];
  const wouldRemove: Checkpoint[] = [];
  for (const checkpoint of ordered) {
    const tooOld = cutoff !== null && checkpoint.createdAt < cutoff;
    if (wouldKeep.length >= policy.maxCount || tooOld) {
      wouldRemove.push(checkpoint);
    } else {
      wouldKeep.push(checkpoint);
    }
  }
  return { wouldKeep, wouldRemove };
}

export function cleanupCheckpoints(input: {
  checkpoints: Checkpoint[];
  checkpointIds: string[];
  confirmed: boolean;
}): CleanupOutcome {
  if (input.confirmed !== true) {
    return { kind: "refused", reason: "confirmation-required" };
  }
  const remove = new Set(input.checkpointIds);
  const removed: Checkpoint[] = [];
  const remaining: Checkpoint[] = [];
  for (const checkpoint of input.checkpoints) {
    if (remove.has(checkpoint.id)) {
      removed.push(checkpoint);
    } else {
      remaining.push(checkpoint);
    }
  }
  return { kind: "cleaned", removed, remaining };
}
