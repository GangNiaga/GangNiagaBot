import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { and, eq } from "drizzle-orm";
import { Hono, type MiddlewareHandler } from "hono";
import type { AccessContext } from "../src/access/context";
import type { AppVariables, AuthenticatedActor } from "../src/auth/guards";
import { createDatabase, type Database } from "../src/db/client";
import {
  libraryFavorites,
  libraryFolderEntries,
  libraryFolders,
  libraryRecent,
} from "../src/db/schema/library";
import { createLibraryRoutes } from "../src/library/routes";
import {
  decodeUndoToken,
  encodeUndoToken,
  libraryOwnerFromAccessContext,
  moveLibraryEntry,
  undoLibraryMove,
} from "../src/library/service";

import { testDatabaseUrl } from "./support/database";

describe("Library Integration Tests", () => {
  let db: Database;

  beforeAll(async () => {
    db = createDatabase(testDatabaseUrl(), { max: 4 });
  });

  afterAll(() => db?.$client?.close?.());

  describe("Folder entry management", () => {
    test("should add entries to a folder", async () => {
      const folderId = crypto.randomUUID();
      const entryId = `test-entry-${Date.now()}`;

      // Create the folder first
      await db.insert(libraryFolders).values({
        id: folderId,
        name: "Test Folder",
        parentId: null,
        ownerScope: "personal",
        resourceRefId: "lib-root-user-1",
        revision: 1,
      });

      await db.insert(libraryFolderEntries).values({
        folderId,
        entryId,
        entryType: "file",
        revision: 1,
      });

      const entries = await db
        .select()
        .from(libraryFolderEntries)
        .where(eq(libraryFolderEntries.folderId, folderId));

      expect(entries.length).toBe(1);
      expect(entries[0].entryId).toBe(entryId);
    });

    test("should remove entries from a folder", async () => {
      const folderId = crypto.randomUUID();
      const entryId = `test-entry-${Date.now()}`;

      // Create the folder first
      await db.insert(libraryFolders).values({
        id: folderId,
        name: "Test Folder",
        parentId: null,
        ownerScope: "personal",
        resourceRefId: "lib-root-user-1",
        revision: 1,
      });

      await db.insert(libraryFolderEntries).values({
        folderId,
        entryId,
        entryType: "file",
        revision: 1,
      });

      // Remove the entry
      await db
        .delete(libraryFolderEntries)
        .where(
          and(
            eq(libraryFolderEntries.folderId, folderId),
            eq(libraryFolderEntries.entryId, entryId),
          ),
        );

      const remaining = await db
        .select()
        .from(libraryFolderEntries)
        .where(eq(libraryFolderEntries.folderId, folderId));

      expect(remaining.length).toBe(0);
    });
  });

  describe("Favorites and Recent", () => {
    test("should add and remove favorites", async () => {
      const userId = `user-${Date.now().toString()}`;
      const resourceRefId = `res-${Date.now().toString()}`;

      // Add favorite
      await db.insert(libraryFavorites).values({
        userId,
        resourceRefId,
      });

      // Query favorites
      const favorites = await db
        .select()
        .from(libraryFavorites)
        .where(eq(libraryFavorites.userId, userId));

      expect(favorites.length).toBe(1);
      expect(favorites[0].resourceRefId).toBe(resourceRefId);

      // Remove favorite
      await db
        .delete(libraryFavorites)
        .where(
          and(
            eq(libraryFavorites.userId, userId),
            eq(libraryFavorites.resourceRefId, resourceRefId),
          ),
        );

      const remaining = await db
        .select()
        .from(libraryFavorites)
        .where(eq(libraryFavorites.userId, userId));

      expect(remaining.length).toBe(0);
    });

    test("should add and remove recent", async () => {
      const userId = `user-${Date.now().toString()}`;
      const resourceRefId = `res-${Date.now().toString()}`;

      // Add recent
      await db.insert(libraryRecent).values({
        userId,
        resourceRefId,
      });

      // Query recent
      const recent = await db
        .select()
        .from(libraryRecent)
        .where(eq(libraryRecent.userId, userId));

      expect(recent.length).toBe(1);
      expect(recent[0].resourceRefId).toBe(resourceRefId);

      // Remove recent
      await db
        .delete(libraryRecent)
        .where(
          and(
            eq(libraryRecent.userId, userId),
            eq(libraryRecent.resourceRefId, resourceRefId),
          ),
        );

      const remaining = await db
        .select()
        .from(libraryRecent)
        .where(eq(libraryRecent.userId, userId));

      expect(remaining.length).toBe(0);
    });
  });
});

describe("Library routes & service security", () => {
  const personalCtx: AccessContext = {
    actor: { id: "user-1", email: "u1@example.com", role: "user" },
    scope: { kind: "personal", ownerUserId: "user-1" },
    requestId: "req-1",
  };
  const companyCtx: AccessContext = {
    actor: { id: "user-1", email: "u1@example.com", role: "admin" },
    scope: { kind: "company", companyId: "comp-99" },
    requestId: "req-2",
  };

  test("libraryOwnerFromAccessContext uses company prefix for company scope", () => {
    expect(libraryOwnerFromAccessContext(personalCtx)).toEqual({
      ownerScope: "personal",
      ownerId: "user-1",
      resourceRefId: "lib-root-user-1",
      scopedUserId: "personal:user-1",
    });
    expect(libraryOwnerFromAccessContext(companyCtx)).toEqual({
      ownerScope: "company",
      ownerId: "comp-99",
      resourceRefId: "lib-root-company-comp-99",
      scopedUserId: "company:comp-99",
    });
  });

  test("undo token handles UUIDs with hyphens and legacy 4-part tokens", () => {
    const token = encodeUndoToken({
      fromFolderId: "550e8400-e29b-41d4-a716-446655440000",
      toFolderId: "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      entryId: "entry-with-hyphens-123",
      revision: 2,
    });
    expect(decodeUndoToken(token)).toEqual({
      fromFolderId: "550e8400-e29b-41d4-a716-446655440000",
      toFolderId: "6ba7b810-9dad-11d1-80b4-00c04fd430c8",
      entryId: "entry-with-hyphens-123",
      revision: 2,
    });

    expect(decodeUndoToken("undo-folderA-entry1-3")).toEqual({
      fromFolderId: null,
      toFolderId: "folderA",
      entryId: "entry1",
      revision: 3,
    });
  });

  test("routes verify parentId/folderId ownership and expose /search, /favorites, /recent", async () => {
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
            limit: async () => [],
            orderBy: () => ({
              limit: async () => [],
              thenFn: (resolve: (v: unknown[]) => void) => resolve([]),
            }),
          }),
          innerJoin: () => ({
            where: () => ({
              orderBy: () => ({
                limit: async () => [],
              }),
            }),
          }),
        }),
      }),
      insert: () => ({
        values: () => ({
          onConflictDoNothing: () => ({
            returning: async () => [
              { userId: "personal:user-1", resourceRefId: "res-1" },
            ],
          }),
          onConflictDoUpdate: () => ({
            returning: async () => [
              { userId: "personal:user-1", resourceRefId: "res-1" },
            ],
          }),
        }),
      }),
      delete: () => ({
        where: async () => [],
      }),
    } as unknown as Database;

    const app = new Hono<{ Variables: AppVariables }>();
    app.route(
      "/api/library",
      createLibraryRoutes({ database: fakeDb, requireUser }),
    );

    const badParentRes = await app.fetch(
      new Request("http://localhost/api/library/folders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Sub", parentId: "foreign-folder" }),
      }),
    );
    expect(badParentRes.status).toBe(404);

    const badEntryRes = await app.fetch(
      new Request("http://localhost/api/library/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          entryId: "e-1",
          entryType: "file",
          folderId: "foreign-folder",
        }),
      }),
    );
    expect(badEntryRes.status).toBe(404);

    const searchRes = await app.fetch(
      new Request("http://localhost/api/library/search?query=invoice"),
    );
    expect(searchRes.status).toBe(200);
    const searchBody = (await searchRes.json()) as { hits: unknown[] };
    expect(searchBody.hits).toEqual([]);

    const addFavRes = await app.fetch(
      new Request("http://localhost/api/library/favorites", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ resourceRefId: "res-1" }),
      }),
    );
    expect(addFavRes.status).toBe(201);

    const delFavRes = await app.fetch(
      new Request("http://localhost/api/library/favorites/res-1", {
        method: "DELETE",
      }),
    );
    expect(delFavRes.status).toBe(200);

    const addRecentRes = await app.fetch(
      new Request("http://localhost/api/library/recent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ resourceRefId: "res-1" }),
      }),
    );
    expect(addRecentRes.status).toBe(201);

    const delRecentRes = await app.fetch(
      new Request("http://localhost/api/library/recent/res-1", {
        method: "DELETE",
      }),
    );
    expect(delRecentRes.status).toBe(200);
  });
});

describe("Library move/undo with real PostgreSQL fixture", () => {
  let db: Database;
  const userId = `move-test-${crypto.randomUUID()}`;
  const resourceRefId = `lib-root-${userId}`;
  const personalCtx: AccessContext = {
    actor: { id: userId, email: "u1@example.com", role: "user" },
    scope: { kind: "personal", ownerUserId: userId },
    requestId: "req-1",
  };

  beforeAll(async () => {
    db = createDatabase(testDatabaseUrl(), { max: 4 });
  });

  afterAll(async () => {
    if (!db) return;
    try {
      await db
        .delete(libraryFolders)
        .where(eq(libraryFolders.resourceRefId, resourceRefId));
    } finally {
      await db.$client.close();
    }
  });

  async function folder(name: string, parentId?: string) {
    const [record] = await db
      .insert(libraryFolders)
      .values({
        name,
        parentId,
        ownerScope: "personal",
        resourceRefId,
      })
      .returning();
    return record.id;
  }

  async function addEntry(
    folderId: string,
    entryId: string,
    entryType: "folder" | "file",
  ) {
    await db
      .insert(libraryFolderEntries)
      .values({ folderId, entryId, entryType });
  }

  test("concurrent moves of one revision have one winner and racing undos have one winner", async () => {
    const [source, first, second] = await Promise.all(
      ["Source", "First", "Second"].map((name) => folder(name)),
    );
    const entryId = crypto.randomUUID();
    await addEntry(source, entryId, "file");
    const ctx = { accessContext: personalCtx, database: db };
    const moves = await Promise.allSettled(
      [first, second].map((parentId) =>
        moveLibraryEntry(ctx, { entryId, parentId, expectedRevision: 1 }),
      ),
    );
    expect(
      moves.filter((m) => m.status === "rejected").map((m) => m.reason.name),
    ).toEqual(["LibraryConflictError"]);
    const winner = moves.find((m) => m.status === "fulfilled");
    expect(winner).toBeDefined();
    if (!winner) throw new Error("Expected one successful move");
    const undo = { undoToken: winner.value.undoToken };
    const undos = await Promise.allSettled([
      undoLibraryMove(ctx, undo),
      undoLibraryMove(ctx, undo),
    ]);
    expect(
      undos
        .filter((u) => u.status === "fulfilled")
        .map((u) => u.value.revision),
    ).toEqual([3]);
    expect(
      undos.filter((u) => u.status === "rejected").map((u) => u.reason.name),
    ).toEqual(["LibraryConflictError"]);
    await moveLibraryEntry(ctx, {
      entryId,
      parentId: decodeUndoToken(undo.undoToken).toFolderId,
      expectedRevision: 3,
    });
    await expect(undoLibraryMove(ctx, undo)).rejects.toThrow(/Stale undo/);
  });

  test("moving a folder persists its parent and undo refuses a newly introduced cycle", async () => {
    const root = await folder("Root");
    const original = await folder("Original", root);
    const movedFolder = await folder("Moved", original);
    const destination = await folder("Destination", root);
    await addEntry(root, original, "folder");
    await addEntry(original, movedFolder, "folder");
    const ctx = { accessContext: personalCtx, database: db };
    const moved = await moveLibraryEntry(ctx, {
      entryId: movedFolder,
      parentId: destination,
      expectedRevision: 1,
    });
    const [persisted] = await db
      .select()
      .from(libraryFolders)
      .where(eq(libraryFolders.id, movedFolder));
    expect(persisted.parentId).toBe(destination);
    await moveLibraryEntry(ctx, {
      entryId: original,
      parentId: movedFolder,
      expectedRevision: 1,
    });
    await expect(
      undoLibraryMove(ctx, { undoToken: moved.undoToken }),
    ).rejects.toThrow(/cycle/i);
    const [after] = await db
      .select()
      .from(libraryFolders)
      .where(eq(libraryFolders.id, movedFolder));
    expect(after.parentId).toBe(destination);
  });

  test("stale move and undo return 409 through the HTTP routes", async () => {
    const [source, destination] = await Promise.all([
      folder("Source"),
      folder("Destination"),
    ]);
    const entryId = crypto.randomUUID();
    await addEntry(source, entryId, "file");
    const app = new Hono<{ Variables: AppVariables }>();
    app.route(
      "/api/library",
      createLibraryRoutes({
        database: db,
        requireUser: async (context, next) => {
          context.set("actor", personalCtx.actor);
          await next();
        },
      }),
    );
    const post = (path: string, body: unknown) =>
      app.request(`/api/library/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
    const move = await post("entries/move", {
      entryId,
      parentId: destination,
      expectedRevision: 1,
    });
    expect(move.status).toBe(200);
    const result = (await move.json()) as { undoToken: string };
    expect(
      (
        await post("entries/move", {
          entryId,
          parentId: source,
          expectedRevision: 1,
        })
      ).status,
    ).toBe(409);
    expect((await post("undo", { undoToken: result.undoToken })).status).toBe(
      200,
    );
    expect((await post("undo", { undoToken: result.undoToken })).status).toBe(
      409,
    );
  });

  test("reciprocal folder moves cannot commit a cycle", async () => {
    const root = await folder("Root");
    const [left, right] = await Promise.all([
      folder("Left", root),
      folder("Right", root),
    ]);
    await addEntry(root, left, "folder");
    await addEntry(root, right, "folder");
    const ctx = { accessContext: personalCtx, database: db };
    const outcomes = await Promise.allSettled([
      moveLibraryEntry(ctx, {
        entryId: left,
        parentId: right,
        expectedRevision: 1,
      }),
      moveLibraryEntry(ctx, {
        entryId: right,
        parentId: left,
        expectedRevision: 1,
      }),
    ]);
    expect(outcomes.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(
      outcomes.filter((r) => r.status === "rejected").map((r) => r.reason.name),
    ).toEqual(["LibraryConflictError"]);
  });

  test("moveLibraryEntry and undoLibraryMove work atomically with transaction", async () => {
    // Create a root folder
    const [rootFolder] = await db
      .insert(libraryFolders)
      .values({
        name: "Root",
        parentId: null,
        ownerScope: "personal",
        resourceRefId,
        revision: 1,
      })
      .returning();

    // Create a child folder
    const [childFolder] = await db
      .insert(libraryFolders)
      .values({
        name: "Child",
        parentId: rootFolder.id,
        ownerScope: "personal",
        resourceRefId,
        revision: 1,
      })
      .returning();

    // Add an entry to the root folder
    const entryId = `test-entry-${Date.now()}`;
    await db.insert(libraryFolderEntries).values({
      folderId: rootFolder.id,
      entryId,
      entryType: "file",
      revision: 1,
    });

    // Move the entry to the child folder
    const moved = await moveLibraryEntry(
      { accessContext: personalCtx, database: db },
      { entryId, parentId: childFolder.id, expectedRevision: 1 },
    );

    expect(moved.revision).toBe(2);
    expect(moved.undoToken).toBeDefined();

    // Verify the entry was moved
    const [movedEntry] = await db
      .select()
      .from(libraryFolderEntries)
      .where(
        and(
          eq(libraryFolderEntries.entryId, entryId),
          eq(libraryFolderEntries.folderId, childFolder.id),
        ),
      )
      .limit(1);

    expect(movedEntry).toBeDefined();
    expect(movedEntry.revision).toBe(2);

    // Undo the move
    const undone = await undoLibraryMove(
      { accessContext: personalCtx, database: db },
      { undoToken: moved.undoToken },
    );

    expect(undone.revision).toBe(3);

    // Verify the entry was moved back
    const [restoredEntry] = await db
      .select()
      .from(libraryFolderEntries)
      .where(
        and(
          eq(libraryFolderEntries.entryId, entryId),
          eq(libraryFolderEntries.folderId, rootFolder.id),
        ),
      )
      .limit(1);

    expect(restoredEntry).toBeDefined();
    expect(restoredEntry.revision).toBe(3);
  });

  test("moveLibraryEntry rejects concurrent modification with revision conflict", async () => {
    // Create a root folder
    const [rootFolder] = await db
      .insert(libraryFolders)
      .values({
        name: "Root",
        parentId: null,
        ownerScope: "personal",
        resourceRefId,
        revision: 1,
      })
      .returning();

    // Create a child folder
    const [childFolder] = await db
      .insert(libraryFolders)
      .values({
        name: "Child",
        parentId: rootFolder.id,
        ownerScope: "personal",
        resourceRefId,
        revision: 1,
      })
      .returning();

    // Add an entry
    const entryId = `test-entry-${Date.now()}`;
    await db.insert(libraryFolderEntries).values({
      folderId: rootFolder.id,
      entryId,
      entryType: "file",
      revision: 1,
    });

    // First move succeeds (to child folder)
    const _moved = await moveLibraryEntry(
      { accessContext: personalCtx, database: db },
      { entryId, parentId: childFolder.id, expectedRevision: 1 },
    );

    // Second move with stale revision should fail
    await expect(
      moveLibraryEntry(
        { accessContext: personalCtx, database: db },
        { entryId, parentId: rootFolder.id, expectedRevision: 1 },
      ),
    ).rejects.toThrow(/Revision mismatch/);
  });

  test("undoLibraryMove rejects stale undo token", async () => {
    // Create a root folder
    const [rootFolder] = await db
      .insert(libraryFolders)
      .values({
        name: "Root",
        parentId: null,
        ownerScope: "personal",
        resourceRefId,
        revision: 1,
      })
      .returning();

    // Create a child folder
    const [childFolder] = await db
      .insert(libraryFolders)
      .values({
        name: "Child",
        parentId: rootFolder.id,
        ownerScope: "personal",
        resourceRefId,
        revision: 1,
      })
      .returning();

    // Add an entry
    const entryId = `test-entry-${Date.now()}`;
    await db.insert(libraryFolderEntries).values({
      folderId: rootFolder.id,
      entryId,
      entryType: "file",
      revision: 1,
    });

    // Move the entry to child folder
    const moved = await moveLibraryEntry(
      { accessContext: personalCtx, database: db },
      { entryId, parentId: childFolder.id, expectedRevision: 1 },
    );

    // Move it again (incrementing revision) - back to root
    await moveLibraryEntry(
      { accessContext: personalCtx, database: db },
      { entryId, parentId: rootFolder.id, expectedRevision: 2 },
    );

    // Try to undo with the old token - should fail
    await expect(
      undoLibraryMove(
        { accessContext: personalCtx, database: db },
        { undoToken: moved.undoToken },
      ),
    ).rejects.toThrow(/Stale undo/);
  });

  test("moveLibraryEntry prevents cycle in folder hierarchy", async () => {
    // Create folder hierarchy: root -> child
    const [rootFolder] = await db
      .insert(libraryFolders)
      .values({
        name: "Root",
        parentId: null,
        ownerScope: "personal",
        resourceRefId,
        revision: 1,
      })
      .returning();

    const [childFolder] = await db
      .insert(libraryFolders)
      .values({
        name: "Child",
        parentId: rootFolder.id,
        ownerScope: "personal",
        resourceRefId,
        revision: 1,
      })
      .returning();

    // Add folder entry for root folder (in root folder)
    await db.insert(libraryFolderEntries).values({
      folderId: rootFolder.id,
      entryId: rootFolder.id,
      entryType: "folder",
      revision: 1,
    });

    // Try to move root folder into child folder (creating a cycle: root -> child -> root) - should fail
    await expect(
      moveLibraryEntry(
        { accessContext: personalCtx, database: db },
        {
          entryId: rootFolder.id,
          parentId: childFolder.id,
          expectedRevision: 1,
        },
      ),
    ).rejects.toThrow(/cycle/i);
  });
});
