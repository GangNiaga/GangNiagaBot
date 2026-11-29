import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  AgentDatabaseBoundExceededError,
  AgentDatabaseConflictError,
  AgentDatabaseNotFoundError,
  type AgentDatabaseScope,
  AgentDatabaseTooLargeError,
  AgentDatabaseValidationError,
  createAgentDatabase,
} from "@openbot/shared/agent-database";

/**
 * Server-side verification of the shared agent database. This store is deliberately
 * independent of the application database: no `DATABASE_URL` or Postgres client is needed,
 * which is the F28 "no app DB access" boundary.
 */

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "agent-database-server-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function database(
  options: {
    scope?: AgentDatabaseScope;
    ownerId?: string;
    bounds?: { maxValueBytes?: number; maxEntries?: number };
  } = {},
): ReturnType<typeof createAgentDatabase> {
  const { scope = "personal", ownerId = "sales-bot", bounds } = options;
  return createAgentDatabase({
    directory: join(root, scope, ownerId),
    scope,
    ownerId,
    bounds,
  });
}

describe("server-scoped agent database", () => {
  test("writes, reads and lists within one owner scope", async () => {
    const db = database();
    const written = await db.set({ key: "profile", value: { name: "Sales" } });
    expect(written.revision).toBe(1);

    const read = await db.get("profile");
    expect(read?.value).toEqual({ name: "Sales" });

    const listing = await db.list();
    expect(listing.entries.map((entry) => entry.key)).toEqual(["profile"]);
  });

  test("isolates one owner from another on the same server", async () => {
    const sales = database({ scope: "personal", ownerId: "sales-bot" });
    const support = database({ scope: "personal", ownerId: "support-bot" });
    await sales.set({ key: "note", value: "sales" });
    await support.set({ key: "note", value: "support" });

    expect((await sales.get("note"))?.value).toBe("sales");
    expect((await support.get("note"))?.value).toBe("support");
  });

  test("isolates personal scope from company scope for the same owner id", async () => {
    const personal = database({ scope: "personal", ownerId: "acme" });
    const company = database({ scope: "company", ownerId: "acme" });
    await personal.set({ key: "shared", value: "personal" });
    await company.set({ key: "shared", value: "company" });

    expect((await personal.get("shared"))?.value).toBe("personal");
    expect((await company.get("shared"))?.value).toBe("company");
  });

  test("rejects stale revisions on concurrent writes", async () => {
    const db = database();
    const first = await db.set({ key: "counter", value: 1 });
    await db.set({ key: "counter", value: 2 });
    await expect(
      db.set({ key: "counter", value: 3, expectedRevision: first.revision }),
    ).rejects.toThrow(AgentDatabaseConflictError);
    expect((await db.get("counter"))?.value).toBe(2);
  });

  test("rejects a delete on a missing key", async () => {
    const db = database();
    await expect(db.delete({ key: "absent" })).rejects.toThrow(
      AgentDatabaseNotFoundError,
    );
  });

  test("rejects keys and values that break the bounds", async () => {
    const db = database({ bounds: { maxValueBytes: 8 } });
    await expect(db.set({ key: "", value: "x" })).rejects.toThrow(
      AgentDatabaseValidationError,
    );
    await expect(db.set({ key: "big", value: "0123456789" })).rejects.toThrow(
      AgentDatabaseTooLargeError,
    );
  });

  test("rejects an entry count past the bound", async () => {
    const db = database({ bounds: { maxEntries: 1 } });
    await db.set({ key: "a", value: "1" });
    await expect(db.set({ key: "b", value: "2" })).rejects.toThrow(
      AgentDatabaseBoundExceededError,
    );
  });

  test("does not require DATABASE_URL or a Postgres client", () => {
    const db = database();
    expect(db.scope).toBe("personal");
    expect(db.ownerId).toBe("sales-bot");
    expect(db.bounds.maxEntries).toBe(1000);
  });
});
