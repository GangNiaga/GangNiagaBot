import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { Hono, type MiddlewareHandler } from "hono";
import type { AccessContext } from "../src/access/context";
import type { AppVariables, AuthenticatedActor } from "../src/auth/guards";
import { createDatabase, type Database } from "../src/db/client";
import { libraryFolderEntries, libraryFolders } from "../src/db/schema/library";
import { createLibraryRoutes } from "../src/library/routes";
import {
  createProject,
  ingestMedia,
  inspectMedia,
  type LibraryOwner,
  listMedia,
  listProjects,
  MediaUnsupportedError,
  ProjectNotFoundError,
  validateMediaFile,
} from "../src/library/service";

const actor: AuthenticatedActor = {
  id: "user-1",
  email: "u1@example.com",
  role: "user",
};

const personalCtx: AccessContext = {
  actor: { id: "user-1", email: "u1@example.com", role: "user" },
  scope: { kind: "personal", ownerUserId: "user-1" },
  requestId: "req-1",
};

const owner: LibraryOwner = {
  ownerScope: "personal",
  ownerId: "user-1",
  resourceRefId: "lib-root-user-1",
  scopedUserId: "personal:user-1",
};

describe("Library project and media service — validation (no DB)", () => {
  test("validateMediaFile rejects unsupported extensions", () => {
    expect(() => validateMediaFile("doc.txt", "text/plain")).toThrow(
      MediaUnsupportedError,
    );
    expect(() => validateMediaFile("video.MP4", "video/mp4")).not.toThrow();
    expect(() => validateMediaFile("clip.webm", "video/webm")).not.toThrow();
    expect(() => validateMediaFile("audio.wav", "audio/wav")).not.toThrow();
    expect(() => validateMediaFile("image.png", "image/png")).not.toThrow();
  });

  test("validateMediaFile rejects unsupported MIME types", () => {
    expect(() =>
      validateMediaFile("video.mp4", "application/octet-stream"),
    ).toThrow(MediaUnsupportedError);
  });
});

describe("Library project and media service — with PostgreSQL", () => {
  let db: Database | null = null;

  beforeAll(async () => {
    try {
      const { testDatabaseUrl } = await import("./support/database");
      db = createDatabase(testDatabaseUrl(), { max: 4 });
      await db
        .delete(libraryFolders)
        .where(eq(libraryFolders.resourceRefId, owner.resourceRefId));
    } catch {
      db = null;
    }
  });

  afterAll(async () => {
    if (!db) return;
    try {
      await db
        .delete(libraryFolders)
        .where(eq(libraryFolders.resourceRefId, owner.resourceRefId));
    } finally {
      await db.$client.close();
    }
  });

  test("createProject and listProjects round-trip", async () => {
    if (!db) return;
    const p1 = await createProject(db, owner, "Project Alpha");
    expect(p1.name).toBe("Project Alpha");
    expect(p1.revision).toBe(1);

    const p2 = await createProject(db, owner, "Project Beta");
    expect(p2.name).toBe("Project Beta");

    const listed = await listProjects(db, owner);
    expect(listed.map((p) => p.name).sort()).toEqual([
      "Project Alpha",
      "Project Beta",
    ]);
  });

  test("ingestMedia and listMedia round-trip", async () => {
    if (!db) return;
    const project = await createProject(db, owner, "Media Project");

    const media = await ingestMedia(db, owner, project.id, {
      fileName: "intro.mp4",
      mimeType: "video/mp4",
      sizeBytes: 123456,
      provenance: {
        source: "import",
        sourceRef: "studio://import/intro.mp4",
        ingestedAt: new Date().toISOString(),
        fileName: "intro.mp4",
        mimeType: "video/mp4",
        sizeBytes: 123456,
      },
    });

    expect(media.provenance.fileName).toBe("intro.mp4");
    expect(media.provenance.mimeType).toBe("video/mp4");
    expect(media.entryId).toContain("media-");
    expect(media.projectId).toBe(project.id);

    const listed = await listMedia(db, owner, project.id);
    expect(listed).toHaveLength(1);
    expect(listed[0].entryId).toBe(media.entryId);
  });

  test("ingestMedia rejects unsupported file type", async () => {
    if (!db) return;
    const project = await createProject(db, owner, "Reject Project");
    await expect(
      ingestMedia(db, owner, project.id, {
        fileName: "document.pdf",
        mimeType: "application/pdf",
        sizeBytes: 100,
        provenance: {
          source: "import",
          sourceRef: "studio://import/doc.pdf",
          ingestedAt: new Date().toISOString(),
          fileName: "document.pdf",
          mimeType: "application/pdf",
          sizeBytes: 100,
        },
      }),
    ).rejects.toThrow(MediaUnsupportedError);
  });

  test("ingestMedia rejects unknown project", async () => {
    if (!db) return;
    await expect(
      ingestMedia(db, owner, "00000000-0000-0000-0000-000000000000", {
        fileName: "video.mp4",
        mimeType: "video/mp4",
        sizeBytes: 100,
        provenance: {
          source: "import",
          sourceRef: "studio://import/video.mp4",
          ingestedAt: new Date().toISOString(),
          fileName: "video.mp4",
          mimeType: "video/mp4",
          sizeBytes: 100,
        },
      }),
    ).rejects.toThrow(ProjectNotFoundError);
  });

  test("inspectMedia returns media details", async () => {
    if (!db) return;
    const project = await createProject(db, owner, "Inspect Project");
    const media = await ingestMedia(db, owner, project.id, {
      fileName: "scene.mkv",
      mimeType: "video/x-matroska",
      sizeBytes: 999,
      provenance: {
        source: "capture",
        sourceRef: "studio://capture/scene.mkv",
        ingestedAt: new Date().toISOString(),
        fileName: "scene.mkv",
        mimeType: "video/x-matroska",
        sizeBytes: 999,
      },
    });

    const inspected = await inspectMedia(db, owner, media.entryId);
    expect(inspected).not.toBeNull();
    expect(inspected?.entryId).toBe(media.entryId);
    expect(inspected?.provenance.fileName).toBe("scene.mkv");
    expect(inspected?.provenance.source).toBe("capture");
  });

  test("inspectMedia returns null for missing entry", async () => {
    if (!db) return;
    const result = await inspectMedia(db, owner, "media-does-not-exist");
    expect(result).toBeNull();
  });

  test("listMedia throws ProjectNotFoundError for unknown project", async () => {
    if (!db) return;
    await expect(
      listMedia(db, owner, "00000000-0000-0000-0000-000000000000"),
    ).rejects.toThrow(ProjectNotFoundError);
  });
});

describe("Library project and media routes — with fake database", () => {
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
        returning: async () => [
          { id: "proj-1", name: "Created Project", revision: 1 },
        ],
      }),
    }),
    update: () => ({
      set: () => ({
        where: () => ({
          returning: async () => [
            { id: "proj-1", name: "Updated", revision: 2 },
          ],
        }),
      }),
    }),
    delete: () => ({
      where: async () => [],
    }),
  } as unknown as Database;

  test("projects CRUD HTTP routes are retired with 410 Gone under ADR 0006", async () => {
    const app = new Hono<{ Variables: AppVariables }>();
    app.route(
      "/api/library",
      createLibraryRoutes({
        database: fakeDb,
        requireUser,
        accessContextDeps: undefined,
      }),
    );

    const createRes = await app.request("/api/library/projects", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "Route Project" }),
    });
    expect(createRes.status).toBe(410);
    expect((await createRes.json()).code).toBe("creative_studio_retired");

    const listRes = await app.request("/api/library/projects", {
      method: "GET",
    });
    expect(listRes.status).toBe(410);
    expect((await listRes.json()).adr).toBe("0006");
  });

  test("media ingest HTTP route is retired with 410 Gone under ADR 0006", async () => {
    const app = new Hono<{ Variables: AppVariables }>();
    app.route(
      "/api/library",
      createLibraryRoutes({
        database: fakeDb,
        requireUser,
        accessContextDeps: undefined,
      }),
    );

    const ingestRes = await app.request("/api/library/projects/proj-1/media", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        fileName: "notes.txt",
        mimeType: "text/plain",
        sizeBytes: 100,
        source: "upload",
        sourceRef: "studio://upload/notes.txt",
      }),
    });
    expect(ingestRes.status).toBe(410);
    expect((await ingestRes.json()).code).toBe("creative_studio_retired");
  });
});
