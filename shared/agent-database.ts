/**
 * A file-system key-value store shared by agents, with no application database access.
 *
 * Each `(scope, ownerId)` pair owns a directory of JSON records. A record is addressed by key
 * and carries a revision, so concurrent writers conflict on stale revisions instead of silently
 * overwriting each other. Keys are hashed before they become file names, so a key can never
 * escape its owner directory, and scope/ownerId are validated as plain names.
 *
 * Bounds cap keys, values, entries and total bytes so one agent cannot fill the disk. Nothing
 * here touches `DATABASE_URL` or Postgres: this is the bounded, engine-default store for the
 * shared agent database feature (F28 / F28.01).
 */

import { createHash, randomUUID } from "node:crypto";
import {
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  rmdir,
} from "node:fs/promises";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";

export type AgentDatabaseScope = "personal" | "company";

const SCOPES: readonly AgentDatabaseScope[] = ["personal", "company"];

const MAX_OWNER_ID = 64;
const PLAIN_OWNER_ID = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const MUTATION_LOCK_WAIT_MS = 5_000;
const MUTATION_LOCK_RETRY_MS = 20;

/** A scope and owner id that could safely name a directory segment. */
export function isPlainOwnerId(value: string): boolean {
  return value.length <= MAX_OWNER_ID && PLAIN_OWNER_ID.test(value);
}

/** Database errors, named so callers can distinguish them without inspecting messages. */
export class AgentDatabaseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AgentDatabaseError";
  }
}

export class AgentDatabaseNotFoundError extends AgentDatabaseError {
  constructor(message: string) {
    super(message);
    this.name = "AgentDatabaseNotFoundError";
  }
}

export class AgentDatabaseConflictError extends AgentDatabaseError {
  constructor(message: string) {
    super(message);
    this.name = "AgentDatabaseConflictError";
  }
}

export class AgentDatabaseValidationError extends AgentDatabaseError {
  constructor(message: string) {
    super(message);
    this.name = "AgentDatabaseValidationError";
  }
}

export class AgentDatabaseTooLargeError extends AgentDatabaseError {
  constructor(message: string) {
    super(message);
    this.name = "AgentDatabaseTooLargeError";
  }
}

export class AgentDatabaseBoundExceededError extends AgentDatabaseError {
  constructor(message: string) {
    super(message);
    this.name = "AgentDatabaseBoundExceededError";
  }
}

export interface AgentDatabaseBounds {
  maxKeyLength: number;
  maxValueBytes: number;
  maxEntries: number;
  maxTotalBytes: number;
}

export const DEFAULT_BOUNDS: Required<AgentDatabaseBounds> = {
  maxKeyLength: 200,
  maxValueBytes: 64 * 1024,
  maxEntries: 1000,
  maxTotalBytes: 10 * 1024 * 1024,
};

export interface AgentEntry {
  key: string;
  value: unknown;
  revision: number;
  updatedAt: string;
  bytes: number;
}

export interface AgentDatabaseListOptions {
  cursor?: string;
  limit?: number;
}

export interface AgentDatabaseListResult {
  entries: AgentEntry[];
  nextCursor: string | null;
  truncated: boolean;
}

export interface AgentDatabaseSetInput {
  key: string;
  value: unknown;
  expectedRevision?: number;
}

export interface AgentDatabaseDeleteInput {
  key: string;
  expectedRevision?: number;
}

export interface AgentDatabaseOptions {
  directory: string;
  scope: AgentDatabaseScope;
  ownerId: string;
  bounds?: Partial<AgentDatabaseBounds>;
}

export interface AgentDatabase {
  readonly bounds: Required<AgentDatabaseBounds>;
  readonly scope: AgentDatabaseScope;
  readonly ownerId: string;
  list(options?: AgentDatabaseListOptions): Promise<AgentDatabaseListResult>;
  get(key: string): Promise<AgentEntry | null>;
  set(input: AgentDatabaseSetInput): Promise<AgentEntry>;
  delete(input: AgentDatabaseDeleteInput): Promise<void>;
}

function keyLengthBound(key: unknown, maxKeyLength: number): string {
  if (typeof key !== "string" || key.trim().length === 0) {
    throw new AgentDatabaseValidationError("Key must be a non-empty string.");
  }
  if (key.length > maxKeyLength) {
    throw new AgentDatabaseValidationError(
      `Key is ${key.length} characters, over the ${maxKeyLength} character limit.`,
    );
  }
  if (key.includes("\u0000")) {
    throw new AgentDatabaseValidationError("Key must not contain NUL bytes.");
  }
  return key;
}

function isJsonValue(value: unknown): boolean {
  if (value === null) return true;
  if (typeof value === "string") return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value === "boolean") return true;
  if (Array.isArray(value)) return value.every(isJsonValue);
  if (typeof value === "object") {
    for (const entryValue of Object.values(value as Record<string, unknown>)) {
      if (!isJsonValue(entryValue)) return false;
    }
    return true;
  }
  return false;
}

function validateValue(
  value: unknown,
  maxValueBytes: number,
): { bytes: number; serialized: string } {
  if (!isJsonValue(value)) {
    throw new AgentDatabaseValidationError(
      "Value must be JSON-serializable (strings, numbers, booleans, null, arrays and objects).",
    );
  }
  const serialized = JSON.stringify(value);
  const bytes = Buffer.byteLength(serialized, "utf8");
  if (bytes > maxValueBytes) {
    throw new AgentDatabaseTooLargeError(
      `Value is ${bytes} bytes, over the ${maxValueBytes} byte limit.`,
    );
  }
  return { bytes, serialized };
}

interface StoredRecord {
  key: string;
  value: unknown;
  revision: number;
  updatedAt: string;
  bytes: number;
}

function toEntry(record: StoredRecord): AgentEntry {
  return {
    key: record.key,
    value: record.value,
    revision: record.revision,
    updatedAt: record.updatedAt,
    bytes: record.bytes,
  };
}

function hashKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

function ownerDirectory(
  directory: string,
  scope: AgentDatabaseScope,
  ownerId: string,
): string {
  return join(directory, `${scope}-${ownerId}`);
}

function recordPath(
  directory: string,
  scope: AgentDatabaseScope,
  ownerId: string,
  key: string,
): string {
  return join(
    ownerDirectory(directory, scope, ownerId),
    `${hashKey(key)}.json`,
  );
}

async function withMutationLock<T>(
  directory: string,
  scope: AgentDatabaseScope,
  ownerId: string,
  mutate: () => Promise<T>,
): Promise<T> {
  const dir = ownerDirectory(directory, scope, ownerId);
  await mkdir(dir, { recursive: true });
  const lock = join(dir, ".mutation-lock");
  const deadline = performance.now() + MUTATION_LOCK_WAIT_MS;
  for (;;) {
    try {
      // Atomic directory creation serializes independent instances and processes.
      await mkdir(lock);
      break;
    } catch (caught) {
      if ((caught as NodeJS.ErrnoException).code !== "EEXIST") throw caught;
      const remaining = deadline - performance.now();
      if (remaining <= 0) {
        // Never steal an old lock: its writer may still be alive. Recover an orphan
        // manually only after confirming no writer can still access this owner.
        throw new AgentDatabaseError(
          "Timed out waiting for the scope and owner mutation lock. Confirm no writer is active before manually removing an orphaned .mutation-lock directory.",
        );
      }
      await delay(Math.min(MUTATION_LOCK_RETRY_MS, remaining));
    }
  }
  try {
    return await mutate();
  } finally {
    // A non-recursive release cannot remove unexpected files placed in the lock.
    await rmdir(lock);
  }
}

async function readRecord(
  directory: string,
  scope: AgentDatabaseScope,
  ownerId: string,
  key: string,
): Promise<StoredRecord | null> {
  const path = recordPath(directory, scope, ownerId, key);
  let data: string;
  try {
    data = await readFile(path, "utf8");
  } catch (caught) {
    if ((caught as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw caught;
  }
  const parsed = JSON.parse(data) as unknown;
  if (!parsed || typeof parsed !== "object") {
    throw new AgentDatabaseError(`Stored record for ${key} is not an object.`);
  }
  return parsed as StoredRecord;
}

async function writeRecord(
  directory: string,
  scope: AgentDatabaseScope,
  ownerId: string,
  record: StoredRecord,
  serialized: string,
): Promise<void> {
  const dir = ownerDirectory(directory, scope, ownerId);
  await mkdir(dir, { recursive: true });
  const path = recordPath(directory, scope, ownerId, record.key);
  const tmp = `${path}.tmp-${process.pid}-${randomUUID()}`;
  const handle = await open(tmp, "wx");
  try {
    try {
      await handle.writeFile(serialized, "utf8");
    } finally {
      await handle.close();
    }
    await rename(tmp, path);
  } finally {
    await rm(tmp, { force: true });
  }
}

async function removeRecord(
  directory: string,
  scope: AgentDatabaseScope,
  ownerId: string,
  key: string,
): Promise<void> {
  try {
    await rm(recordPath(directory, scope, ownerId, key), { force: true });
  } catch (caught) {
    if ((caught as NodeJS.ErrnoException).code === "ENOENT") {
      throw new AgentDatabaseNotFoundError(
        `No record exists for key ${JSON.stringify(key)}.`,
      );
    }
    throw caught;
  }
}

async function listDirectoryFiles(
  directory: string,
  scope: AgentDatabaseScope,
  ownerId: string,
): Promise<string[]> {
  const dir = ownerDirectory(directory, scope, ownerId);
  let names: string[];
  try {
    names = await readdir(dir);
  } catch (caught) {
    if ((caught as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw caught;
  }
  return names.filter((name) => name.endsWith(".json"));
}

async function totalBytes(
  directory: string,
  scope: AgentDatabaseScope,
  ownerId: string,
): Promise<number> {
  let total = 0;
  for (const name of await listDirectoryFiles(directory, scope, ownerId)) {
    let data: string;
    try {
      data = await readFile(
        join(ownerDirectory(directory, scope, ownerId), name),
        "utf8",
      );
    } catch {
      continue;
    }
    try {
      const record = JSON.parse(data) as { bytes?: unknown };
      if (typeof record.bytes === "number") total += record.bytes;
    } catch {
      // ignore corrupt entry
    }
  }
  return total;
}

export function createAgentDatabase(
  options: AgentDatabaseOptions,
): AgentDatabase {
  const { directory, scope, ownerId } = options;
  if (!SCOPES.includes(scope)) {
    throw new AgentDatabaseValidationError(
      `Scope must be one of ${SCOPES.join(", ")}.`,
    );
  }
  if (!isPlainOwnerId(ownerId)) {
    throw new AgentDatabaseValidationError(
      "Owner id must be a plain name of at most 64 characters.",
    );
  }
  const bounds: Required<AgentDatabaseBounds> = {
    ...DEFAULT_BOUNDS,
    ...options.bounds,
  };

  return {
    bounds,
    scope,
    ownerId,
    async list(options) {
      const rawLimit =
        options?.limit === undefined
          ? String(DEFAULT_BOUNDS.maxEntries)
          : String(options.limit);
      const parsedLimit = Number.parseInt(rawLimit, 10);
      const limit =
        Number.isFinite(parsedLimit) && parsedLimit >= 1
          ? Math.min(parsedLimit, bounds.maxEntries)
          : bounds.maxEntries;
      const cursor = options?.cursor;
      const names = await listDirectoryFiles(directory, scope, ownerId);
      const records: StoredRecord[] = [];
      for (const name of names) {
        let data: string;
        try {
          data = await readFile(
            join(ownerDirectory(directory, scope, ownerId), name),
            "utf8",
          );
        } catch {
          continue;
        }
        try {
          records.push(JSON.parse(data) as StoredRecord);
        } catch {
          // ignore corrupt entry
        }
      }
      records.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
      const start =
        cursor === undefined ? 0 : records.findIndex((r) => r.key > cursor);
      const from = start < 0 ? records.length : start;
      const page = records.slice(from, from + limit);
      const hasMore = from + limit < records.length;
      const nextCursor =
        page.length > 0 && hasMore ? page[page.length - 1].key : null;
      return {
        entries: page.map(toEntry),
        nextCursor,
        truncated: records.length > bounds.maxEntries || nextCursor !== null,
      };
    },
    async get(key) {
      const validatedKey = keyLengthBound(key, bounds.maxKeyLength);
      const record = await readRecord(directory, scope, ownerId, validatedKey);
      return record === null ? null : toEntry(record);
    },
    async set(input) {
      const validatedKey = keyLengthBound(input.key, bounds.maxKeyLength);
      const { bytes, serialized } = validateValue(
        input.value,
        bounds.maxValueBytes,
      );
      // Keep the value and its byte count stable while this call waits for a writer.
      const value: unknown = JSON.parse(serialized);
      const expectedRevision = input.expectedRevision;

      return withMutationLock(directory, scope, ownerId, async () => {
        const existing = await readRecord(
          directory,
          scope,
          ownerId,
          validatedKey,
        );
        const currentRevision = existing === null ? 0 : existing.revision;
        if (
          expectedRevision !== undefined &&
          expectedRevision !== currentRevision
        ) {
          throw new AgentDatabaseConflictError(
            `Revision mismatch for key ${JSON.stringify(validatedKey)}: expected ${expectedRevision}, current ${currentRevision}.`,
          );
        }

        const total = await totalBytes(directory, scope, ownerId);
        const existingBytes = existing === null ? 0 : existing.bytes;
        const projected = total - existingBytes + bytes;
        if (projected > bounds.maxTotalBytes) {
          throw new AgentDatabaseBoundExceededError(
            `Write would exceed the ${bounds.maxTotalBytes} byte total budget (projected ${projected}).`,
          );
        }
        if (existing === null) {
          const entryCount = (
            await listDirectoryFiles(directory, scope, ownerId)
          ).length;
          if (entryCount >= bounds.maxEntries) {
            throw new AgentDatabaseBoundExceededError(
              `Entry limit of ${bounds.maxEntries} reached for this scope and owner.`,
            );
          }
        }

        const record: StoredRecord = {
          key: validatedKey,
          value,
          revision: currentRevision + 1,
          updatedAt: new Date().toISOString(),
          bytes,
        };
        const recordSerialized = JSON.stringify(record);
        await writeRecord(directory, scope, ownerId, record, recordSerialized);
        return toEntry(record);
      });
    },
    async delete(input) {
      const validatedKey = keyLengthBound(input.key, bounds.maxKeyLength);
      const expectedRevision = input.expectedRevision;
      return withMutationLock(directory, scope, ownerId, async () => {
        const existing = await readRecord(
          directory,
          scope,
          ownerId,
          validatedKey,
        );
        if (existing === null) {
          throw new AgentDatabaseNotFoundError(
            `No record exists for key ${JSON.stringify(validatedKey)}.`,
          );
        }
        if (
          expectedRevision !== undefined &&
          expectedRevision !== existing.revision
        ) {
          throw new AgentDatabaseConflictError(
            `Revision mismatch for key ${JSON.stringify(validatedKey)}: expected ${expectedRevision}, current ${existing.revision}.`,
          );
        }
        await removeRecord(directory, scope, ownerId, validatedKey);
      });
    },
  };
}
