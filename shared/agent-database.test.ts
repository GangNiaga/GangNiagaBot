import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type AgentDatabase,
  AgentDatabaseBoundExceededError,
  type AgentDatabaseBounds,
  AgentDatabaseConflictError,
  AgentDatabaseError,
  AgentDatabaseNotFoundError,
  type AgentDatabaseScope,
  AgentDatabaseTooLargeError,
  AgentDatabaseValidationError,
  createAgentDatabase,
} from "./agent-database";

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "agent-database-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function database(
  options: {
    scope?: AgentDatabaseScope;
    ownerId?: string;
    bounds?: Partial<AgentDatabaseBounds>;
  } = {},
): AgentDatabase {
  const { scope = "personal", ownerId = "sales-bot", bounds } = options;
  return createAgentDatabase({
    directory: join(root, scope, ownerId),
    scope,
    ownerId,
    bounds,
  });
}

describe("scoped write, read and list", () => {
  test("writes a record and reads it back with its revision", async () => {
    const db = database();
    const written = await db.set({ key: "notes", value: { text: "hello" } });
    expect(written.revision).toBe(1);
    expect(written.key).toBe("notes");
    expect(written.value).toEqual({ text: "hello" });
    expect(typeof written.updatedAt).toBe("string");
    expect(typeof written.bytes).toBe("number");

    const read = await db.get("notes");
    expect(read).toMatchObject({
      key: "notes",
      value: { text: "hello" },
      revision: 1,
    });
  });

  test("reads a missing key as null rather than throwing", async () => {
    const db = database();
    expect(await db.get("missing")).toBeNull();
  });

  test("lists records owned by this scope and owner only", async () => {
    const sales = database({ scope: "personal", ownerId: "sales-bot" });
    const support = database({ scope: "personal", ownerId: "support-bot" });
    await sales.set({ key: "sales-note", value: "sales" });
    await support.set({ key: "support-note", value: "support" });

    const salesList = await sales.list();
    expect(salesList.entries.map((e) => e.key)).toEqual(["sales-note"]);
    expect(salesList.truncated).toBe(false);

    const supportList = await support.list();
    expect(supportList.entries.map((e) => e.key)).toEqual(["support-note"]);
  });

  test("keeps personal and company scopes apart", async () => {
    const personal = database({ scope: "personal", ownerId: "sales-bot" });
    const company = database({ scope: "company", ownerId: "sales-bot" });
    await personal.set({ key: "shared-key", value: "personal" });
    await company.set({ key: "shared-key", value: "company" });

    expect((await personal.get("shared-key"))?.value).toBe("personal");
    expect((await company.get("shared-key"))?.value).toBe("company");
  });

  test("overwrites a record and bumps its revision", async () => {
    const db = database();
    const first = await db.set({ key: "counter", value: 1 });
    const second = await db.set({
      key: "counter",
      value: 2,
      expectedRevision: first.revision,
    });
    expect(second.revision).toBe(first.revision + 1);
    expect((await db.get("counter"))?.value).toBe(2);
  });

  test("lists with a cursor continues after the last returned key", async () => {
    const db = database();
    for (const n of [1, 2, 3]) await db.set({ key: `key-${n}`, value: n });
    const first = await db.list({ limit: 2 });
    expect(first.entries.map((e) => e.key)).toEqual(["key-1", "key-2"]);
    expect(first.nextCursor).toBe("key-2");

    const second = await db.list({
      cursor: first.nextCursor ?? undefined,
      limit: 2,
    });
    expect(second.entries.map((e) => e.key)).toEqual(["key-3"]);
    expect(second.nextCursor).toBeNull();
  });

  test("returns an empty list for an empty owner directory", async () => {
    const db = database();
    const listing = await db.list();
    expect(listing.entries).toEqual([]);
    expect(listing.nextCursor).toBeNull();
  });

  test("returns an empty page when the cursor is at or beyond the last key", async () => {
    const db = database();
    await db.set({ key: "a", value: 1 });
    await db.set({ key: "b", value: 2 });
    for (const cursor of ["b", "c"]) {
      expect(await db.list({ cursor, limit: 1 })).toEqual({
        entries: [],
        nextCursor: null,
        truncated: false,
      });
    }
  });
});

describe("parameterization and bounds", () => {
  test("rejects an empty key", async () => {
    const db = database();
    await expect(db.set({ key: "", value: "x" })).rejects.toThrow(
      AgentDatabaseValidationError,
    );
    await expect(db.set({ key: "   ", value: "x" })).rejects.toThrow(
      AgentDatabaseValidationError,
    );
  });

  test("rejects a key over the length bound", async () => {
    const db = database();
    await expect(db.set({ key: "a".repeat(201), value: "x" })).rejects.toThrow(
      AgentDatabaseValidationError,
    );
  });

  test("rejects a non-JSON-serializable value", async () => {
    const db = database();
    await expect(db.set({ key: "bad", value: undefined })).rejects.toThrow(
      AgentDatabaseValidationError,
    );
    await expect(db.set({ key: "bad", value: Symbol("s") })).rejects.toThrow(
      AgentDatabaseValidationError,
    );
  });

  test("rejects a value over the byte bound", async () => {
    const db = database({ bounds: { maxValueBytes: 8 } });
    await expect(db.set({ key: "big", value: "0123456789" })).rejects.toThrow(
      AgentDatabaseTooLargeError,
    );
  });

  test("rejects an invalid scope", () => {
    expect(() =>
      createAgentDatabase({
        directory: join(root, "x"),
        scope: "tenant" as AgentDatabaseScope,
        ownerId: "bot",
      }),
    ).toThrow(AgentDatabaseValidationError);
  });

  test("rejects an owner id that is not a plain name", () => {
    expect(() =>
      createAgentDatabase({
        directory: join(root, "x"),
        scope: "personal",
        ownerId: "../escape",
      }),
    ).toThrow(AgentDatabaseValidationError);
  });

  test("reports its bounds", async () => {
    const db = database();
    expect(db.bounds.maxKeyLength).toBe(200);
    expect(db.bounds.maxValueBytes).toBe(64 * 1024);
    expect(db.bounds.maxEntries).toBe(1000);
    expect(db.bounds.maxTotalBytes).toBe(10 * 1024 * 1024);
  });
});

describe("concurrency through expected revisions", () => {
  test("accepts only one of two writes with the same expected revision", async () => {
    const first = database();
    const second = database();
    const { revision } = await first.set({ key: "race", value: 0 });
    const results = await Promise.allSettled([
      first.set({ key: "race", value: 1, expectedRevision: revision }),
      second.set({ key: "race", value: 2, expectedRevision: revision }),
    ]);

    const committed = results.filter((result) => result.status === "fulfilled");
    expect(committed).toHaveLength(1);
    expect(
      results.find((result) => result.status === "rejected")?.reason,
    ).toBeInstanceOf(AgentDatabaseConflictError);
    expect(await first.get("race")).toEqual(committed[0]?.value);
    expect(committed[0]?.value.revision).toBe(revision + 1);
  });

  test("serializes a delete against a competing update of the same revision", async () => {
    const writer = database();
    const remover = database();
    const { revision } = await writer.set({ key: "race", value: 0 });
    const [update, deletion] = await Promise.allSettled([
      writer.set({ key: "race", value: 1, expectedRevision: revision }),
      remover.delete({ key: "race", expectedRevision: revision }),
    ]);

    if (update.status === "fulfilled") {
      expect(deletion.status).toBe("rejected");
      expect(deletion.status === "rejected" && deletion.reason).toBeInstanceOf(
        AgentDatabaseConflictError,
      );
      expect(await writer.get("race")).toEqual(update.value);
    } else {
      expect(update.reason).toBeInstanceOf(AgentDatabaseConflictError);
      expect(deletion.status).toBe("fulfilled");
      expect(await writer.get("race")).toBeNull();
    }
  });

  test("times out behind an old lock without removing it, while other owners can write", async () => {
    const lock = join(
      root,
      "personal",
      "sales-bot",
      "personal-sales-bot",
      ".mutation-lock",
    );
    await mkdir(lock, { recursive: true });
    await utimes(lock, 0, 0);
    const db = database();
    const writes = await Promise.allSettled([
      db.set({ key: "held", value: 1 }),
      database({ ownerId: "support-bot" }).set({
        key: "independent",
        value: 2,
      }),
    ]);

    expect(writes[0].status).toBe("rejected");
    expect(writes[0].status === "rejected" && writes[0].reason).toBeInstanceOf(
      AgentDatabaseError,
    );
    expect(writes[1]).toMatchObject({
      status: "fulfilled",
      value: { revision: 1 },
    });
    expect(await db.get("held")).toBeNull();
    await rm(lock, { recursive: true });
    expect(await db.set({ key: "recovered", value: 3 })).toMatchObject({
      revision: 1,
    });
  }, 10_000);

  test("refuses a set with a stale expected revision", async () => {
    const db = database();
    const first = await db.set({ key: "race", value: 1 });
    await db.set({ key: "race", value: 2 }); // revision now 2
    await expect(
      db.set({ key: "race", value: 3, expectedRevision: first.revision }),
    ).rejects.toThrow(AgentDatabaseConflictError);
    expect((await db.get("race"))?.value).toBe(2);
  });

  test("refuses a delete with a stale expected revision", async () => {
    const db = database();
    const first = await db.set({ key: "race", value: 1 });
    await db.set({ key: "race", value: 2 });
    await expect(
      db.delete({ key: "race", expectedRevision: first.revision }),
    ).rejects.toThrow(AgentDatabaseConflictError);
    expect(await db.get("race")).not.toBeNull();
  });

  test("accepts a set whose expected revision matches the current one", async () => {
    const db = database();
    const first = await db.set({ key: "race", value: 1 });
    const updated = await db.set({
      key: "race",
      value: 2,
      expectedRevision: first.revision,
    });
    expect(updated.revision).toBe(2);
  });
});

describe("delete behaviour", () => {
  test("deletes an existing record", async () => {
    const db = database();
    await db.set({ key: "gone", value: "x" });
    await db.delete({ key: "gone" });
    expect(await db.get("gone")).toBeNull();
  });

  test("throws NotFoundError for a missing key on delete", async () => {
    const db = database();
    await expect(db.delete({ key: "missing" })).rejects.toThrow(
      AgentDatabaseNotFoundError,
    );
  });

  test("requires the current revision to delete", async () => {
    const db = database();
    await db.set({ key: "gone", value: "x" });
    await expect(
      db.delete({ key: "gone", expectedRevision: 999 }),
    ).rejects.toThrow(AgentDatabaseConflictError);
    expect(await db.get("gone")).not.toBeNull();
  });
});

describe("entry and total bounds", () => {
  test.each([{ maxEntries: 1 }, { maxTotalBytes: 3 }])(
    "enforces %j across concurrent inserts from independent instances",
    async (bounds) => {
      const left = database({ bounds });
      const right = database({ bounds });
      const results = await Promise.allSettled([
        left.set({ key: "a", value: "1" }),
        right.set({ key: "b", value: "2" }),
      ]);

      expect(
        results.filter((result) => result.status === "fulfilled"),
      ).toHaveLength(1);
      expect(
        results.find((result) => result.status === "rejected")?.reason,
      ).toBeInstanceOf(AgentDatabaseBoundExceededError);
      const stored = await Promise.all([left.get("a"), right.get("b")]);
      expect(stored.filter((record) => record !== null)).toHaveLength(1);
    },
  );

  test("rejects writes past the entry limit", async () => {
    const db = database({ bounds: { maxEntries: 2 } });
    await db.set({ key: "a", value: "1" });
    await db.set({ key: "b", value: "2" });
    await expect(db.set({ key: "c", value: "3" })).rejects.toThrow(
      AgentDatabaseBoundExceededError,
    );
  });

  test("allows overwriting an existing key at the entry limit", async () => {
    const db = database({ bounds: { maxEntries: 1 } });
    await db.set({ key: "only", value: "1" });
    const updated = await db.set({ key: "only", value: "2" });
    expect(updated.revision).toBe(2);
    expect((await db.list()).entries).toHaveLength(1);
  });
});
