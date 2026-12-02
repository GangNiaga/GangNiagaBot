import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import type { AppVariables } from "../src/auth/guards";
import type { Database } from "../src/db/client";
import { createLibraryRoutes } from "../src/library/routes";

const fakeActor = {
  id: "user-ret01",
  email: "owner@gangniaga.test",
  role: "admin" as const,
};

function buildTestApp() {
  const requireUser: MiddlewareHandler<{ Variables: AppVariables }> = async (
    c,
    next,
  ) => {
    c.set("actor", fakeActor);
    await next();
  };

  const fakeDb = {
    select: () => ({
      from: () => ({
        where: () => ({
          orderBy: async () => [],
        }),
      }),
    }),
  } as unknown as Database;

  const app = new Hono<{ Variables: AppVariables }>();
  app.route(
    "/api/library",
    createLibraryRoutes({
      database: fakeDb,
      requireUser,
    }),
  );
  return app;
}

describe("RET-01: Dedicated Creative Studio retirement (ADR 0006)", () => {
  test("retired Creative Studio endpoints return 410 Gone with ADR 0006 marker", async () => {
    const app = buildTestApp();
    const retiredCases: Array<[string, string]> = [
      ["GET", "/api/library/timelines?projectId=p1"],
      ["POST", "/api/library/timelines"],
      ["GET", "/api/library/timelines/t1"],
      ["POST", "/api/library/timelines/t1/edits"],
      ["GET", "/api/library/projects"],
      ["POST", "/api/library/projects"],
      ["GET", "/api/library/projects/p1/media"],
      ["POST", "/api/library/projects/p1/transcripts"],
      ["GET", "/api/library/projects/p1/scenes"],
      ["GET", "/api/library/media/entry-1"],
      ["GET", "/api/library/transcripts/tr-1"],
      ["POST", "/api/library/transcripts/tr-1/subtitles"],
      ["GET", "/api/library/scenes/sc-1"],
    ];

    for (const [method, path] of retiredCases) {
      const res = await app.request(path, {
        method,
        headers:
          method === "POST"
            ? { "Content-Type": "application/json" }
            : undefined,
        body: method === "POST" ? JSON.stringify({}) : undefined,
      });
      expect(res.status).toBe(410);
      const body = (await res.json()) as {
        code?: string;
        adr?: string;
        error?: string;
      };
      expect(body.code).toBe("creative_studio_retired");
      expect(body.adr).toBe("0006");
    }
  });

  test("shared Library folders and Slides export remain mounted and not retired", async () => {
    const app = buildTestApp();

    const foldersRes = await app.request("/api/library/folders");
    expect(foldersRes.status).toBe(200);
    const foldersBody = (await foldersRes.json()) as { folders?: unknown[] };
    expect(Array.isArray(foldersBody.folders)).toBe(true);

    // Invalid slide payload should hit validation (400), NOT 410 Gone
    const slidesRes = await app.request("/api/library/slides/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(slidesRes.status).not.toBe(410);
    expect(slidesRes.status).not.toBe(404);
  });

  test("StudioStage UI does not import retired Creative Studio panes", () => {
    const studioStagePath = resolve(
      import.meta.dir,
      "../../app/src/components/studio/studio-stage.tsx",
    );
    const source = readFileSync(studioStagePath, "utf8");
    expect(source).not.toContain("studio-projects-pane");
    expect(source).not.toContain("studio-scenes-pane");
    expect(source).not.toContain("studio-transcripts-pane");
    expect(source).not.toContain("StudioTemplatesPane");
  });
});
