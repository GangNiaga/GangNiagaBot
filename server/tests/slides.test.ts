import { describe, expect, test } from "bun:test";
import { Hono, type MiddlewareHandler } from "hono";
import type { AccessContextVariables } from "../src/access/context";
import type { AppVariables, AuthenticatedActor } from "../src/auth/guards";
import type { Database } from "../src/db/client";
import { libraryFolders } from "../src/db/schema/library";
import { createLibraryRoutes } from "../src/library/routes";
import {
  generatePptx,
  generateSlideArtifact,
  openSlideArtifact,
  registerSlideArtifact,
  SlideArtifactNotFoundError,
  slideArtifactStore,
} from "../src/library/slides";

function makeDatabase(entries: Map<string, { folderId: string }>): Database {
  return {
    select: () =>
      ({
        from: (_table: unknown) => {
          const rows = Array.from(entries.values()).map((e) => ({
            id: e.folderId,
            folderId: e.folderId,
            entryId: e.folderId,
            entryType: "file",
            revision: 1,
          }));
          return {
            where: (_condition: unknown) => {
              return {
                limit: (n: number) => {
                  const match = rows.slice(0, n);
                  return Promise.resolve(match);
                },
              };
            },
          };
        },
      }) as unknown,
    insert: () =>
      ({
        values: () => ({
          returning: () => Promise.resolve([{ id: "inserted" }]),
        }),
      }) as unknown,
    delete: () =>
      ({
        where: () => Promise.resolve({}),
      }) as unknown,
    transaction: async (fn: (tx: Database) => Promise<unknown>) =>
      fn(makeDatabase(entries) as unknown as Database),
    $client: { close: () => undefined },
  } as unknown as Database;
}

function makeStore(
  artifacts: Map<string, { bytes: Uint8Array; name: string }>,
) {
  return {
    readArtifact: async (artifactId: string) => {
      return artifacts.get(artifactId) ?? null;
    },
  };
}

describe("Slide artifact library integration", () => {
  test("openSlideArtifact returns stored bytes for a registered entry", async () => {
    const artifactId = "slide-artifact-1";
    const entries = new Map([[artifactId, { folderId: "folder-1" }]]);
    const artifacts = new Map([
      [artifactId, { bytes: new Uint8Array([0x50, 0x4b]), name: "deck.pptx" }],
    ]);

    const db = makeDatabase(entries);
    const store = makeStore(artifacts);

    const result = await openSlideArtifact({ database: db, store }, artifactId);

    expect(result.name).toBe("deck.pptx");
    expect(result.bytes).toEqual(new Uint8Array([0x50, 0x4b]));
  });

  test("openSlideArtifact throws when entry is not in library", async () => {
    const entries = new Map();
    const artifacts = new Map();
    const db = makeDatabase(entries);
    const store = makeStore(artifacts);

    await expect(
      openSlideArtifact({ database: db, store }, "missing-artifact"),
    ).rejects.toThrow(SlideArtifactNotFoundError);
  });

  test("openSlideArtifact throws when artifact bytes are missing", async () => {
    const artifactId = "slide-artifact-no-bytes";
    const entries = new Map([[artifactId, { folderId: "folder-1" }]]);
    const artifacts = new Map();
    const db = makeDatabase(entries);
    const store = makeStore(artifacts);

    await expect(
      openSlideArtifact({ database: db, store }, artifactId),
    ).rejects.toThrow(SlideArtifactNotFoundError);
  });

  test("registerSlideArtifact rejects duplicate registration", async () => {
    const artifactId = "slide-artifact-dup";
    const entries = new Map([[artifactId, { folderId: "folder-1" }]]);
    const db = makeDatabase(entries);

    await expect(
      registerSlideArtifact(
        { database: db, store: makeStore(new Map()) },
        { folderId: "folder-1", artifactId, name: "deck.pptx" },
      ),
    ).rejects.toThrow(/already registered/);
  });
});

describe("Slide artifact generation", () => {
  test("generatePptx returns a valid OPC ZIP with PPTX parts", async () => {
    const bytes = await generatePptx({
      title: "Q3 Review",
      slides: [{ title: "Opening", body: "Welcome.", notes: "Speak now." }],
    });

    expect(bytes.length).toBeGreaterThan(0);
    // ZIP magic.
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    // End of central directory record.
    const tail = bytes.slice(bytes.length - 22);
    expect(tail[0]).toBe(0x50);
    expect(tail[1]).toBe(0x4b);
    expect(tail[2]).toBe(0x05);
    expect(tail[3]).toBe(0x06);

    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("[Content_Types].xml");
    expect(text).toContain("ppt/presentation.xml");
    expect(text).toContain("ppt/slides/slide1.xml");
    expect(text).toContain("ppt/notesSlides/notes1.xml");
    expect(text).toContain("presentationml.presentation");
  });

  test("generatePptx includes image and notes part references when provided", async () => {
    const bytes = await generatePptx({
      title: "Deck",
      slides: [
        {
          title: "S1",
          body: "Body",
          notes: "Note",
          imageUrl: "data:image/png;base64,iVBORw0KGgo=",
        },
      ],
    });

    const text = new TextDecoder().decode(bytes);
    expect(text).toContain("ppt/media/image1.png");
    expect(text).toContain("Note");
  });

  test("generateSlideArtifact round-trips through openSlideArtifact", async () => {
    const created = await generateSlideArtifact({
      title: "Round Trip",
      slides: [{ title: "S1", body: "Body" }],
    });

    expect(created.name).toBe("Round_Trip.pptx");
    expect(created.bytes.length).toBeGreaterThan(0);

    const db = makeDatabase(
      new Map([[created.artifactId, { folderId: "folder-1" }]]),
    );
    const opened = await openSlideArtifact(
      { database: db, store: slideArtifactStore },
      created.artifactId,
    );

    expect(opened.name).toBe(created.name);
    expect(opened.bytes).toEqual(created.bytes);
  });
});

describe("Slide artifact routes", () => {
  const actor: AuthenticatedActor = {
    id: "user-1",
    email: "u1@example.com",
    role: "user",
  };

  function makeRouteDatabase({
    folders,
    entries,
  }: {
    folders: Array<{
      id: string;
      ownerScope: string;
      resourceRefId: string;
    }>;
    entries: Array<{
      folderId: string;
      entryId: string;
      entryType: string;
      revision: number;
    }>;
  }): Database {
    const storedEntries = [...entries];
    return {
      select: () =>
        ({
          from: (table: unknown) => {
            const data = table === libraryFolders ? folders : storedEntries;
            return {
              where: () => ({
                limit: (n: number) => Promise.resolve(data.slice(0, n)),
              }),
            };
          },
        }) as unknown,
      insert: () => ({
        values: (values: {
          folderId: string;
          entryId: string;
          entryType: string;
          revision: number;
        }) => {
          storedEntries.push({
            folderId: values.folderId,
            entryId: values.entryId,
            entryType: values.entryType,
            revision: values.revision,
          });
          return {
            returning: () => Promise.resolve([{ id: "inserted" }]),
          };
        },
      }),
      $client: { close: () => undefined },
    } as unknown as Database;
  }

  function makeApp(database: Database) {
    const requireUser: MiddlewareHandler<{ Variables: AppVariables }> = async (
      context,
      next,
    ) => {
      context.set("actor", actor);
      await next();
    };
    const router = createLibraryRoutes({
      database,
      requireUser,
      accessContextDeps: {
        resolveRequestedScope: () => ({
          kind: "personal",
          ownerUserId: "user-1",
        }),
      },
    });
    const app = new Hono<{ Variables: AccessContextVariables }>();
    app.route("/api/library", router);
    return app;
  }

  const personalFolder = {
    id: "folder-1",
    ownerScope: "personal",
    resourceRefId: "lib-root-user-1",
  };

  test("export generates PPTX bytes and stores them under an artifact id", async () => {
    const app = makeApp(makeRouteDatabase({ folders: [], entries: [] }));
    const response = await app.request("/api/library/slides/export", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: "Q3 Review",
        slides: [{ title: "Opening", body: "Welcome." }],
      }),
    });

    expect(response.status).toBe(200);
    const json = await response.json();
    expect(typeof json.artifactId).toBe("string");
    expect(json.name).toBe("Q3_Review.pptx");
    expect(typeof json.bytesBase64).toBe("string");

    const bytes = Uint8Array.from(atob(json.bytesBase64), (c) =>
      c.charCodeAt(0),
    );
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
  });

  test("export rejects an empty deck", async () => {
    const app = makeApp(makeRouteDatabase({ folders: [], entries: [] }));
    const response = await app.request("/api/library/slides/export", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title: "Empty", slides: [] }),
    });
    expect(response.status).toBe(400);
  });

  test("register refuses a folder outside the caller's library scope", async () => {
    const app = makeApp(makeRouteDatabase({ folders: [], entries: [] }));
    const response = await app.request("/api/library/slides/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        folderId: "missing",
        artifactId: "artifact-1",
        name: "deck.pptx",
      }),
    });
    expect(response.status).toBe(404);
  });

  test("register stores the artifact entry and rejects duplicates", async () => {
    const _artifactId = "artifact-register-1";
    const app = makeApp(
      makeRouteDatabase({
        folders: [personalFolder],
        entries: [],
      }),
    );

    const created = await generateSlideArtifact({
      title: "Reg",
      slides: [{ title: "S1" }],
    });

    const first = await app.request("/api/library/slides/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        folderId: personalFolder.id,
        artifactId: created.artifactId,
        name: created.name,
      }),
    });
    expect(first.status).toBe(200);

    const duplicate = await app.request("/api/library/slides/register", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        folderId: personalFolder.id,
        artifactId: created.artifactId,
        name: created.name,
      }),
    });
    expect(duplicate.status).toBe(409);
  });

  test("open returns the stored PPTX bytes and 404s when missing", async () => {
    const artifactId = "artifact-open-1";
    slideArtifactStore.writeArtifact(artifactId, {
      bytes: new Uint8Array([1, 2, 3]),
      name: "deck.pptx",
    });

    const foundApp = makeApp(
      makeRouteDatabase({
        folders: [],
        entries: [
          {
            folderId: "folder-1",
            entryId: artifactId,
            entryType: "file",
            revision: 1,
          },
        ],
      }),
    );
    const found = await foundApp.request(
      `/api/library/slides/${artifactId}/open`,
    );
    expect(found.status).toBe(200);
    expect(found.headers.get("content-type")).toContain(
      "presentationml.presentation",
    );
    const foundBytes = new Uint8Array(await found.arrayBuffer());
    expect(foundBytes).toEqual(new Uint8Array([1, 2, 3]));

    const missingApp = makeApp(makeRouteDatabase({ folders: [], entries: [] }));
    const missing = await missingApp.request(
      `/api/library/slides/does-not-exist/open`,
    );
    expect(missing.status).toBe(404);
  });
});
