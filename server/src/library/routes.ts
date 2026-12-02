import {
  parseResourceRef,
  type ResourceRef,
} from "@openbot/shared/resource-ref";
import { and, desc, eq, ilike } from "drizzle-orm";
import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { z } from "zod";
import type { AccessContext } from "../access/context";
import {
  type AccessContextResolverDeps,
  type AccessContextVariables,
  accessErrorStatus,
  createAccessContextResolver,
} from "../access/context";
import type { AppVariables } from "../auth/guards";
import { readAttachmentForActor } from "../channels/attachments";
import type { ComputerGateway } from "../computer/gateway";
import type { Database } from "../db/client";
import {
  libraryFavorites,
  libraryFolderEntries,
  libraryFolders,
  libraryRecent,
} from "../db/schema/library";
import {
  confirmExtractedFields,
  ExtractionNotFoundError,
  ExtractionRevisionConflictError,
  readExtractedFields,
} from "./document-fields";
import {
  BoundedJobs,
  detectScenes,
  inspectScene,
  listScenes,
  SceneValidationError,
} from "./scenes";
import {
  buildMediaProvenance,
  createProject,
  findOwnedFolder,
  ingestMedia,
  inspectMedia,
  LibraryConflictError,
  LibraryNotFoundError,
  LibraryValidationError,
  libraryOwnerFromAccessContext,
  listMedia,
  listProjects,
  MediaUnsupportedError,
  moveLibraryEntry,
  type OpenLibraryResourceDeps,
  openLibraryResource,
  ProjectNotFoundError,
  undoLibraryMove,
  updateProject,
  validateMediaFile,
} from "./service";
import {
  generateSlideArtifact,
  openSlideArtifact,
  registerSlideArtifact,
  slideArtifactStore,
} from "./slides";
import { generateSubtitles, type SubtitleFormat } from "./subtitles";
import {
  applyEditBatch,
  createTimeline,
  deleteTimeline,
  type EditBatchInput,
  inspectTimeline,
  listTimelines,
  renameTimeline,
  TimelineConflictError,
  TimelineNotFoundError,
  TimelineValidationError,
  undoTimelineEdit,
} from "./timeline";
import {
  editTranscript,
  importTranscript,
  inspectTranscript,
  listTranscripts,
  TranscriptConflictError,
  TranscriptNotFoundError,
  TranscriptValidationError,
} from "./transcripts";

export interface LibraryRouteDeps {
  database: Database;
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>;
  accessContextDeps?: AccessContextResolverDeps;
  computerGateway?: ComputerGateway;
}

const createFolderSchema = z.object({
  name: z.string().trim().min(1).max(200),
  parentId: z.string().trim().min(1).optional(),
});

const createEntrySchema = z.object({
  entryId: z.string().trim().min(1).max(500),
  entryType: z.enum(["file", "folder"]),
  folderId: z.string().trim().min(1),
});

const moveEntrySchema = z.object({
  entryId: z.string().trim().min(1),
  parentId: z.string().trim().min(1),
  expectedRevision: z.number().int().min(1),
});

const undoSchema = z.object({
  undoToken: z.string().trim().min(1),
});

const resourceEntryRefSchema = z
  .object({
    resourceRefId: z.string().trim().min(1).max(500).optional(),
    entryId: z.string().trim().min(1).max(500).optional(),
  })
  .refine(
    (data) =>
      typeof data.resourceRefId === "string" ||
      typeof data.entryId === "string",
    { message: "Either resourceRefId or entryId is required." },
  );

const confirmFieldsSchema = z.object({
  expectedSourceRevision: z.string().trim().min(1).max(200),
  fields: z.record(z.string(), z.string()),
});

const slideExportSchema = z.object({
  title: z.string().trim().min(1).max(200).optional().default("Untitled"),
  slides: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(200),
        body: z.string().max(4000).optional(),
        notes: z.string().max(4000).optional(),
        imageUrl: z.string().url().optional().or(z.literal("")),
      }),
    )
    .min(1)
    .max(50),
});

const slideRegisterSchema = z.object({
  folderId: z.string().trim().min(1).max(500),
  artifactId: z.string().trim().min(1).max(500),
  name: z.string().trim().min(1).max(200),
});

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function toLibrarySearchRef(rawId: string): ResourceRef {
  try {
    const parsed = parseResourceRef(JSON.parse(rawId));
    if (parsed) return parsed;
  } catch {
    // Plain ID string — wrap in attachment ref shape for governed open handling
  }
  return { kind: "attachment", attachmentId: rawId };
}

function libraryErrorStatus(error: unknown): ContentfulStatusCode {
  if (error instanceof LibraryValidationError) return 400;
  if (error instanceof LibraryNotFoundError) return 404;
  if (error instanceof LibraryConflictError) return 409;
  if (error instanceof Error && error.message.includes("Stale")) return 409;
  return 500;
}

export function createLibraryRoutes(deps: LibraryRouteDeps) {
  const { database, requireUser, accessContextDeps } = deps;
  const router = new Hono<{ Variables: AccessContextVariables }>();

  // Resolve access context for library operations
  const accessContextResolver = createAccessContextResolver(accessContextDeps);

  router.use("/*", requireUser, async (context, next) => {
    try {
      const accessContext = await accessContextResolver(context);
      context.set("accessContext", accessContext);
      await next();
    } catch (error) {
      if (error instanceof Error) {
        const status = accessErrorStatus(error) ?? 403;
        return context.json(
          {
            error: error.message,
            reason: (error as { reason?: string }).reason ?? "access_denied",
          },
          status,
        );
      }
      throw error;
    }
  });

  // ADR 0006 (RET-01): Dedicated Creative Studio endpoints (F94–F99) are retired.
  // Preserve shared Library, resource open, slides, and document extraction endpoints.
  for (const retiredPath of [
    "/timelines",
    "/timelines/*",
    "/projects",
    "/projects/*",
    "/media/:entryId",
    "/transcripts/*",
    "/scenes/*",
  ]) {
    router.all(retiredPath, (context) =>
      context.json(
        {
          error:
            "Dedicated Creative Studio endpoints are retired under ADR 0006.",
          code: "creative_studio_retired",
          adr: "0006",
        },
        410,
      ),
    );
  }

  /**
   * GET /api/library/folders - List all folders for the authenticated scope
   */
  router.get("/folders", async (context) => {
    const owner = libraryOwnerFromAccessContext(context.var.accessContext);

    const folders = await database
      .select()
      .from(libraryFolders)
      .where(
        and(
          eq(libraryFolders.ownerScope, owner.ownerScope),
          eq(libraryFolders.resourceRefId, owner.resourceRefId),
        ),
      )
      .orderBy(desc(libraryFolders.createdAt));

    return context.json({ folders });
  });

  /**
   * POST /api/library/folders - Create a new folder
   */
  router.post("/folders", async (context) => {
    const rawBody = await context.req.json().catch(() => null);
    const parsed = createFolderSchema.safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        { error: "Invalid folder payload.", details: parsed.error.issues },
        400,
      );
    }

    const owner = libraryOwnerFromAccessContext(context.var.accessContext);

    if (parsed.data.parentId) {
      const parentFolder = await findOwnedFolder(
        database,
        parsed.data.parentId,
        owner,
      );
      if (!parentFolder) {
        return context.json(
          { error: "Parent folder not found in your library scope." },
          404,
        );
      }
    }

    const [folder] = await database
      .insert(libraryFolders)
      .values({
        name: parsed.data.name,
        parentId: parsed.data.parentId,
        ownerScope: owner.ownerScope,
        resourceRefId: owner.resourceRefId,
        revision: 1,
      })
      .returning();

    return context.json({ folder });
  });

  /**
   * POST /api/library/entries - Add an entry to a folder owned by the caller
   */
  router.post("/entries", async (context) => {
    const rawBody = await context.req.json().catch(() => null);
    const parsed = createEntrySchema.safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        {
          error: "Invalid library entry payload.",
          details: parsed.error.issues,
        },
        400,
      );
    }

    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const folder = await findOwnedFolder(database, parsed.data.folderId, owner);
    if (!folder) {
      return context.json(
        { error: "Folder not found in your library scope." },
        404,
      );
    }

    await database.insert(libraryFolderEntries).values({
      folderId: parsed.data.folderId,
      entryId: parsed.data.entryId,
      entryType: parsed.data.entryType,
      revision: 1,
    });

    return context.json({ success: true });
  });

  /**
   * POST /api/library/entries/move - Move a library entry to a new parent
   */
  router.post("/entries/move", async (context) => {
    const rawBody = await context.req.json().catch(() => null);
    const parsed = moveEntrySchema.safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        { error: "Invalid move payload.", details: parsed.error.issues },
        400,
      );
    }

    const accessContext = context.var.accessContext;

    try {
      const result = await moveLibraryEntry(
        { accessContext, database },
        parsed.data,
      );

      return context.json(result);
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        libraryErrorStatus(error),
      );
    }
  });

  /**
   * POST /api/library/undo - Undo a library move
   */
  router.post("/undo", async (context) => {
    const rawBody = await context.req.json().catch(() => null);
    const parsed = undoSchema.safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        { error: "Invalid undo payload.", details: parsed.error.issues },
        400,
      );
    }

    const accessContext = context.var.accessContext;

    try {
      const result = await undoLibraryMove(
        { accessContext, database },
        parsed.data,
      );

      return context.json(result);
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        libraryErrorStatus(error),
      );
    }
  });

  /**
   * GET /api/library/search - Search library folders and entries scoped to (ownerScope, ownerId)
   */
  router.get("/search", async (context) => {
    const rawQuery = context.req.query("query") ?? context.req.query("q") ?? "";
    const trimmedQuery = rawQuery.trim();
    if (trimmedQuery.length === 0) {
      return context.json(
        {
          hits: [],
          nextCursor: null,
          unavailableSources: ["Query must not be empty or whitespace"],
        },
        400,
      );
    }
    if (trimmedQuery.length > 512) {
      return context.json(
        {
          hits: [],
          nextCursor: null,
          unavailableSources: [
            "Query exceeds maximum length of 512 characters",
          ],
        },
        400,
      );
    }

    const cursorParam = context.req.query("cursor");
    if (cursorParam !== undefined && cursorParam !== null) {
      return context.json(
        {
          hits: [],
          nextCursor: null,
          unavailableSources: [
            "Cursor pagination is not supported for library search",
          ],
        },
        400,
      );
    }

    const limitParam = context.req.query("limit");
    let limit = 20;
    if (limitParam !== undefined) {
      if (
        !/^\d+$/.test(limitParam) ||
        (limitParam.length > 1 && limitParam.startsWith("0"))
      ) {
        return context.json(
          {
            hits: [],
            nextCursor: null,
            unavailableSources: [
              "Limit must be a finite integer between 1 and 50",
            ],
          },
          400,
        );
      }
      const parsedLimit = Number.parseInt(limitParam, 10);
      if (parsedLimit < 1 || parsedLimit > 50) {
        return context.json(
          {
            hits: [],
            nextCursor: null,
            unavailableSources: [
              "Limit must be a finite integer between 1 and 50",
            ],
          },
          400,
        );
      }
      limit = parsedLimit;
    }

    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const pattern = `%${escapeLikePattern(trimmedQuery)}%`;

    const matchingFolders = await database
      .select()
      .from(libraryFolders)
      .where(
        and(
          eq(libraryFolders.ownerScope, owner.ownerScope),
          eq(libraryFolders.resourceRefId, owner.resourceRefId),
          ilike(libraryFolders.name, pattern),
        ),
      )
      .orderBy(desc(libraryFolders.updatedAt))
      .limit(limit);

    const remaining = Math.max(0, limit - matchingFolders.length);
    const matchingEntries =
      remaining > 0
        ? await database
            .select({
              entry: libraryFolderEntries,
              folderName: libraryFolders.name,
            })
            .from(libraryFolderEntries)
            .innerJoin(
              libraryFolders,
              eq(libraryFolderEntries.folderId, libraryFolders.id),
            )
            .where(
              and(
                eq(libraryFolders.ownerScope, owner.ownerScope),
                eq(libraryFolders.resourceRefId, owner.resourceRefId),
                ilike(libraryFolderEntries.entryId, pattern),
              ),
            )
            .orderBy(desc(libraryFolderEntries.createdAt))
            .limit(remaining)
        : [];

    const hits = [
      ...matchingFolders.map((folder) => ({
        ref: toLibrarySearchRef(folder.id),
        title: folder.name,
        snippet: `Folder (${owner.ownerScope})`,
        sourceRevision: String(folder.revision),
      })),
      ...matchingEntries.map(({ entry, folderName }) => ({
        ref: toLibrarySearchRef(entry.entryId),
        title: entry.entryId,
        snippet: `Entry in folder "${folderName}"`,
        sourceRevision: String(entry.revision),
      })),
    ];

    return context.json({
      hits,
      nextCursor: null,
      unavailableSources: [],
    });
  });

  /**
   * GET /api/library/favorites - List favorites scoped to (ownerScope, ownerId)
   */
  router.get("/favorites", async (context) => {
    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const favorites = await database
      .select()
      .from(libraryFavorites)
      .where(eq(libraryFavorites.userId, owner.scopedUserId))
      .orderBy(desc(libraryFavorites.addedAt));

    return context.json({ favorites });
  });

  /**
   * POST /api/library/favorites - Add a favorite scoped to (ownerScope, ownerId)
   */
  router.post("/favorites", async (context) => {
    const rawBody = await context.req.json().catch(() => null);
    const parsed = resourceEntryRefSchema.safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        { error: "Invalid favorite payload.", details: parsed.error.issues },
        400,
      );
    }

    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const resourceRefId =
      parsed.data.resourceRefId ?? parsed.data.entryId ?? "";

    const [inserted] = await database
      .insert(libraryFavorites)
      .values({
        userId: owner.scopedUserId,
        resourceRefId,
      })
      .onConflictDoNothing()
      .returning();

    return context.json(
      {
        favorite: inserted ?? {
          userId: owner.scopedUserId,
          resourceRefId,
        },
      },
      201,
    );
  });

  /**
   * DELETE /api/library/favorites/:entryId - Remove a favorite scoped to (ownerScope, ownerId)
   */
  router.delete("/favorites/:entryId", async (context) => {
    const entryId = context.req.param("entryId").trim();
    if (!entryId) {
      return context.json({ error: "entryId is required." }, 400);
    }

    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    await database
      .delete(libraryFavorites)
      .where(
        and(
          eq(libraryFavorites.userId, owner.scopedUserId),
          eq(libraryFavorites.resourceRefId, entryId),
        ),
      );

    return context.json({ success: true });
  });

  /**
   * GET /api/library/recent - List recent entries scoped to (ownerScope, ownerId)
   */
  router.get("/recent", async (context) => {
    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const recent = await database
      .select()
      .from(libraryRecent)
      .where(eq(libraryRecent.userId, owner.scopedUserId))
      .orderBy(desc(libraryRecent.accessedAt))
      .limit(50);

    return context.json({ recent });
  });

  /**
   * POST /api/library/recent - Record a recent entry scoped to (ownerScope, ownerId)
   */
  router.post("/recent", async (context) => {
    const rawBody = await context.req.json().catch(() => null);
    const parsed = resourceEntryRefSchema.safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        {
          error: "Invalid recent entry payload.",
          details: parsed.error.issues,
        },
        400,
      );
    }

    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const resourceRefId =
      parsed.data.resourceRefId ?? parsed.data.entryId ?? "";
    const now = new Date();

    const [row] = await database
      .insert(libraryRecent)
      .values({
        userId: owner.scopedUserId,
        resourceRefId,
        accessedAt: now,
      })
      .onConflictDoUpdate({
        target: [libraryRecent.userId, libraryRecent.resourceRefId],
        set: { accessedAt: now },
      })
      .returning();

    return context.json(
      {
        recent: row ?? {
          userId: owner.scopedUserId,
          resourceRefId,
          accessedAt: now,
        },
      },
      201,
    );
  });

  /**
   * DELETE /api/library/recent/:entryId - Remove a recent entry scoped to (ownerScope, ownerId)
   */
  router.delete("/recent/:entryId", async (context) => {
    const entryId = context.req.param("entryId").trim();
    if (!entryId) {
      return context.json({ error: "entryId is required." }, 400);
    }

    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    await database
      .delete(libraryRecent)
      .where(
        and(
          eq(libraryRecent.userId, owner.scopedUserId),
          eq(libraryRecent.resourceRefId, entryId),
        ),
      );

    return context.json({ success: true });
  });

  /**
   * GET /api/library/timelines - List all timelines for a project
   */
  router.get("/timelines", async (context) => {
    const rawProjectId = context.req.query("projectId");
    if (!rawProjectId || rawProjectId.trim().length === 0) {
      return context.json(
        { error: "projectId query parameter is required." },
        400,
      );
    }
    const projectId = rawProjectId.trim();
    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const project = await findOwnedFolder(database, projectId, owner);
    if (!project) {
      return context.json(
        { error: "Project not found in your library scope." },
        404,
      );
    }
    const timelinesList = await listTimelines(database, projectId);
    return context.json({ timelines: timelinesList });
  });

  /**
   * POST /api/library/timelines - Create a new timeline in a project
   */
  router.post("/timelines", async (context) => {
    const rawBody = await context.req.json().catch(() => null);
    const parsed = z
      .object({
        projectId: z.string().trim().min(1),
        name: z.string().trim().min(1).max(200),
      })
      .safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        { error: "Invalid timeline payload.", details: parsed.error.issues },
        400,
      );
    }
    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const project = await findOwnedFolder(
      database,
      parsed.data.projectId,
      owner,
    );
    if (!project) {
      return context.json(
        { error: "Project not found in your library scope." },
        404,
      );
    }
    try {
      const timeline = await createTimeline(
        database,
        parsed.data.projectId,
        parsed.data.name,
      );
      return context.json({ timeline }, 201);
    } catch (error) {
      if (error instanceof TimelineValidationError) {
        return context.json({ error: error.message }, 400);
      }
      return context.json({ error: (error as Error).message }, 500);
    }
  });

  /**
   * GET /api/library/timelines/:timelineId - Inspect a single timeline
   */
  router.get("/timelines/:timelineId", async (context) => {
    const timelineId = context.req.param("timelineId").trim();
    if (!timelineId) {
      return context.json({ error: "timelineId is required." }, 400);
    }
    const timeline = await inspectTimeline(database, timelineId);
    if (!timeline) {
      return context.json({ error: "Timeline not found." }, 404);
    }
    return context.json({ timeline });
  });

  /**
   * PATCH /api/library/timelines/:timelineId - Rename a timeline
   */
  router.patch("/timelines/:timelineId", async (context) => {
    const timelineId = context.req.param("timelineId").trim();
    if (!timelineId) {
      return context.json({ error: "timelineId is required." }, 400);
    }
    const rawBody = await context.req.json().catch(() => null);
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(200),
        expectedRevision: z.number().int().min(1),
      })
      .safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        {
          error: "Invalid timeline rename payload.",
          details: parsed.error.issues,
        },
        400,
      );
    }
    try {
      const timeline = await renameTimeline(
        database,
        timelineId,
        parsed.data.name,
        parsed.data.expectedRevision,
      );
      return context.json({ timeline });
    } catch (error) {
      if (error instanceof TimelineNotFoundError) {
        return context.json({ error: error.message }, 404);
      }
      if (error instanceof TimelineConflictError) {
        return context.json({ error: error.message }, 409);
      }
      if (error instanceof TimelineValidationError) {
        return context.json({ error: error.message }, 400);
      }
      return context.json({ error: (error as Error).message }, 500);
    }
  });

  /**
   * DELETE /api/library/timelines/:timelineId - Delete a timeline
   */
  router.delete("/timelines/:timelineId", async (context) => {
    const timelineId = context.req.param("timelineId").trim();
    if (!timelineId) {
      return context.json({ error: "timelineId is required." }, 400);
    }
    const rawBody = await context.req.json().catch(() => null);
    const parsed = z
      .object({
        expectedRevision: z.number().int().min(1),
      })
      .safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        {
          error: "Invalid timeline delete payload.",
          details: parsed.error.issues,
        },
        400,
      );
    }
    try {
      const result = await deleteTimeline(
        database,
        timelineId,
        parsed.data.expectedRevision,
      );
      return context.json(result);
    } catch (error) {
      if (error instanceof TimelineNotFoundError) {
        return context.json({ error: error.message }, 404);
      }
      if (error instanceof TimelineConflictError) {
        return context.json({ error: error.message }, 409);
      }
      return context.json({ error: (error as Error).message }, 500);
    }
  });

  /**
   * POST /api/library/timelines/:timelineId/edits - Apply an atomic edit batch
   */
  router.post("/timelines/:timelineId/edits", async (context) => {
    const timelineId = context.req.param("timelineId").trim();
    if (!timelineId) {
      return context.json({ error: "timelineId is required." }, 400);
    }
    const rawBody = await context.req.json().catch(() => null);
    const parsed = z
      .object({
        expectedRevision: z.number().int().min(1),
        operations: z.array(
          z.discriminatedUnion("kind", [
            z.object({
              kind: z.literal("add"),
              clip: z.object({
                trackId: z.string().trim().min(1),
                trackKind: z.enum(["video", "audio", "title"]),
                startTime: z.number().nonnegative(),
                duration: z.number().positive(),
                sourceRef: z.string().trim().min(1),
                sourceIn: z.number().nonnegative().optional(),
                sourceOut: z.number().nonnegative().optional(),
                volume: z.number().min(0).max(1).optional(),
                fadeIn: z.number().nonnegative().optional(),
                fadeOut: z.number().nonnegative().optional(),
                keyframes: z
                  .array(z.object({ time: z.number(), value: z.number() }))
                  .optional(),
                title: z.string().optional(),
              }),
            }),
            z.object({
              kind: z.literal("trim"),
              clipId: z.string().trim().min(1),
              startTime: z.number().nonnegative(),
              duration: z.number().positive(),
            }),
            z.object({
              kind: z.literal("move"),
              clipId: z.string().trim().min(1),
              trackId: z.string().trim().min(1),
              startTime: z.number().nonnegative(),
            }),
            z.object({
              kind: z.literal("lift"),
              clipId: z.string().trim().min(1),
            }),
            z.object({
              kind: z.literal("ripple"),
              clipId: z.string().trim().min(1),
              delta: z.number(),
            }),
          ]),
        ),
        dryRun: z.boolean().optional(),
      })
      .safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        { error: "Invalid edit batch payload.", details: parsed.error.issues },
        400,
      );
    }
    const input: EditBatchInput = {
      timelineId,
      expectedRevision: parsed.data.expectedRevision,
      operations: parsed.data.operations,
      dryRun: parsed.data.dryRun ?? false,
    };
    try {
      const result = await applyEditBatch(database, input);
      return context.json(result);
    } catch (error) {
      if (error instanceof TimelineNotFoundError) {
        return context.json({ error: error.message }, 404);
      }
      if (error instanceof TimelineConflictError) {
        return context.json({ error: error.message }, 409);
      }
      if (error instanceof TimelineValidationError) {
        return context.json({ error: error.message }, 400);
      }
      return context.json({ error: (error as Error).message }, 500);
    }
  });

  /**
   * POST /api/library/timelines/:timelineId/undo - Undo the last edit
   */
  router.post("/timelines/:timelineId/undo", async (context) => {
    const timelineId = context.req.param("timelineId").trim();
    if (!timelineId) {
      return context.json({ error: "timelineId is required." }, 400);
    }
    const rawBody = await context.req.json().catch(() => null);
    const parsed = z
      .object({
        undoToken: z.string().trim().min(1),
      })
      .safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        { error: "Invalid undo payload.", details: parsed.error.issues },
        400,
      );
    }
    try {
      const result = await undoTimelineEdit(database, {
        undoToken: parsed.data.undoToken,
      });
      return context.json(result);
    } catch (error) {
      if (error instanceof TimelineNotFoundError) {
        return context.json({ error: error.message }, 404);
      }
      if (error instanceof TimelineConflictError) {
        return context.json({ error: error.message }, 409);
      }
      if (error instanceof TimelineValidationError) {
        return context.json({ error: error.message }, 400);
      }
      return context.json({ error: (error as Error).message }, 500);
    }
  });

  /**
   * POST /api/library/resources/open - Open a library resource
   *
   * Delegates to existing authorized gateways:
   * - computer-file -> computer gateway readFile/downloadFile
   * - attachment -> channel attachment reader
   * - message/group-message -> channel system (returns 403 with guidance)
   */
  router.post("/resources/open", async (context) => {
    const body = (await context.req.json().catch(() => null)) as {
      ref?: unknown;
      intent?: "read" | "download";
    } | null;

    const ref = parseResourceRef(body?.ref);
    if (!ref || (body?.intent !== "read" && body?.intent !== "download")) {
      return context.json(
        { error: "Invalid resource reference or intent." },
        400,
      );
    }

    const accessContext = context.var.accessContext as AccessContext;

    const openDeps: OpenLibraryResourceDeps = {
      accessContext,
      database,
      computerGateway: deps.computerGateway,
      readAttachmentForActor,
    };

    const intent = body.intent ?? "read";
    const response = await openLibraryResource(openDeps, ref, intent);

    return new Response(response.body, {
      status: response.status,
      headers: response.headers,
    });
  });

  /**
   * POST /api/library/slides/export - Generate a real, editable .pptx deck from
   * slide data. The bytes are persisted under a generated artifactId so they can
   * be attached to the library and opened later.
   */
  router.post("/slides/export", async (context) => {
    const rawBody = await context.req.json().catch(() => null);
    const parsed = slideExportSchema.safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        {
          error: "Invalid slide export payload.",
          details: parsed.error.issues,
        },
        400,
      );
    }

    const { artifactId, bytes, name } = await generateSlideArtifact({
      title: parsed.data.title,
      slides: parsed.data.slides,
    });

    return context.json({
      artifactId,
      name,
      bytesBase64: Buffer.from(bytes).toString("base64"),
    });
  });

  /**
   * POST /api/library/slides/register - Register a generated slide artifact as a
   * library file entry under a folder owned by the caller.
   */
  router.post("/slides/register", async (context) => {
    const rawBody = await context.req.json().catch(() => null);
    const parsed = slideRegisterSchema.safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        {
          error: "Invalid slide register payload.",
          details: parsed.error.issues,
        },
        400,
      );
    }

    const accessContext = context.var.accessContext;
    const owner = libraryOwnerFromAccessContext(accessContext);
    const folder = await findOwnedFolder(database, parsed.data.folderId, owner);
    if (!folder) {
      return context.json(
        { error: "Folder not found in your library scope." },
        404,
      );
    }

    try {
      await registerSlideArtifact(
        { database, store: slideArtifactStore },
        {
          folderId: parsed.data.folderId,
          artifactId: parsed.data.artifactId,
          name: parsed.data.name,
        },
      );
      return context.json({ success: true });
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        libraryErrorStatus(error),
      );
    }
  });

  /**
   * GET /api/library/slides/:artifactId/open - Return the PPTX bytes for a
   * generated slide artifact that is registered in the caller's library.
   */
  router.get("/slides/:artifactId/open", async (context) => {
    const artifactId = context.req.param("artifactId").trim();
    if (!artifactId) {
      return context.json({ error: "artifactId is required." }, 400);
    }

    try {
      const stored = await openSlideArtifact(
        { database, store: slideArtifactStore },
        artifactId,
      );
      const safeName = stored.name.replace(/[\r\n"]+/g, " ");
      const bodyBytes = new Uint8Array(
        stored.bytes.buffer as ArrayBuffer,
        stored.bytes.byteOffset,
        stored.bytes.byteLength,
      );
      return new Response(bodyBytes, {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.presentationml.presentation",
          "Content-Disposition": `attachment; filename="${safeName}"`,
          "Content-Length": String(stored.bytes.length),
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, no-cache",
        },
      });
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        libraryErrorStatus(error),
      );
    }
  });

  /**
   * GET /api/library/documents/:extractionId/fields - Read the extracted fields for review
   */
  router.get("/documents/:extractionId/fields", async (context) => {
    const accessContext = context.var.accessContext;
    try {
      const result = await readExtractedFields(
        database,
        context.req.param("extractionId"),
        accessContext.actor.id,
      );
      return context.json(result);
    } catch (error) {
      if (error instanceof ExtractionNotFoundError) {
        return context.json({ error: error.message }, 404);
      }
      return context.json({ error: (error as Error).message }, 500);
    }
  });

  /**
   * POST /api/library/documents/:extractionId/confirm - Confirm edited extracted fields
   */
  router.post("/documents/:extractionId/confirm", async (context) => {
    const accessContext = context.var.accessContext;
    const body = await context.req.json().catch(() => null);
    const parsed = confirmFieldsSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        {
          error: "The confirmation could not be read.",
          details: parsed.error.issues,
        },
        400,
      );
    }

    try {
      const result = await confirmExtractedFields(
        database,
        {
          extractionId: context.req.param("extractionId"),
          expectedSourceRevision: parsed.data.expectedSourceRevision,
          fields: parsed.data.fields,
        },
        accessContext.actor.id,
      );
      return context.json(result);
    } catch (error) {
      if (error instanceof ExtractionNotFoundError) {
        return context.json({ error: error.message }, 404);
      }
      if (error instanceof ExtractionRevisionConflictError) {
        return context.json({ error: error.message }, 409);
      }
      return context.json({ error: (error as Error).message }, 500);
    }
  });

  /**
   * POST /api/library/projects - Create a new project (folder)
   */
  router.post("/projects", async (context) => {
    const rawBody = await context.req.json().catch(() => null);
    const parsed = createFolderSchema.safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        { error: "Invalid project payload.", details: parsed.error.issues },
        400,
      );
    }

    const owner = libraryOwnerFromAccessContext(context.var.accessContext);

    if (parsed.data.parentId) {
      const parentFolder = await findOwnedFolder(
        database,
        parsed.data.parentId,
        owner,
      );
      if (!parentFolder) {
        return context.json(
          { error: "Parent folder not found in your library scope." },
          404,
        );
      }
    }

    const project = await createProject(database, owner, parsed.data.name);
    return context.json({ project }, 201);
  });

  /**
   * GET /api/library/projects - List all projects scoped to the caller
   */
  router.get("/projects", async (context) => {
    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const projects = await listProjects(database, owner);
    return context.json({ projects });
  });

  /**
   * PATCH /api/library/projects/:projectId - Update a project name
   */
  router.patch("/projects/:projectId", async (context) => {
    const projectId = context.req.param("projectId").trim();
    if (!projectId) {
      return context.json({ error: "projectId is required." }, 400);
    }

    const rawBody = await context.req.json().catch(() => null);
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(200),
        expectedRevision: z.number().int().min(1),
      })
      .safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        {
          error: "Invalid project update payload.",
          details: parsed.error.issues,
        },
        400,
      );
    }

    const owner = libraryOwnerFromAccessContext(context.var.accessContext);

    try {
      const project = await updateProject(
        database,
        owner,
        projectId,
        parsed.data.name,
        parsed.data.expectedRevision,
      );
      return context.json({ project });
    } catch (error) {
      if (error instanceof ProjectNotFoundError) {
        return context.json({ error: error.message }, 404);
      }
      if (error instanceof Error && error.message.includes("revision")) {
        return context.json({ error: error.message }, 409);
      }
      return context.json({ error: (error as Error).message }, 500);
    }
  });

  /**
   * POST /api/library/projects/:projectId/media - Ingest media into a project
   */
  router.post("/projects/:projectId/media", async (context) => {
    const projectId = context.req.param("projectId").trim();
    if (!projectId) {
      return context.json({ error: "projectId is required." }, 400);
    }

    const rawBody = await context.req.json().catch(() => null);
    const parsed = z
      .object({
        fileName: z.string().trim().min(1).max(500),
        mimeType: z.string().trim().min(1),
        sizeBytes: z.number().int().nonnegative(),
        source: z.enum(["upload", "import", "capture"]),
        sourceRef: z.string().trim().min(1),
        sha256: z.string().optional(),
        fileGrants: z
          .array(
            z.object({
              grantId: z.string().trim().min(1),
              scope: z.enum(["personal", "company"]),
              ownerId: z.string().trim().min(1),
              resourceRefId: z.string().trim().min(1),
              grantedAt: z.string().datetime().optional(),
              expiresAt: z.string().datetime().optional(),
            }),
          )
          .optional(),
      })
      .safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        {
          error: "Invalid media ingest payload.",
          details: parsed.error.issues,
        },
        400,
      );
    }

    const owner = libraryOwnerFromAccessContext(context.var.accessContext);

    try {
      validateMediaFile(parsed.data.fileName, parsed.data.mimeType);

      const provenance = buildMediaProvenance(
        parsed.data.source,
        parsed.data.sourceRef,
        parsed.data.fileName,
        parsed.data.mimeType,
        parsed.data.sizeBytes,
        parsed.data.sha256,
      );

      const media = await ingestMedia(database, owner, projectId, {
        fileName: parsed.data.fileName,
        mimeType: parsed.data.mimeType,
        sizeBytes: parsed.data.sizeBytes,
        provenance,
        fileGrants: parsed.data.fileGrants?.map((g) => ({
          grantId: g.grantId,
          scope: g.scope,
          ownerId: g.ownerId,
          resourceRefId: g.resourceRefId,
          grantedAt: g.grantedAt ?? new Date().toISOString(),
          expiresAt: g.expiresAt,
        })),
      });
      return context.json({ media }, 201);
    } catch (error) {
      if (error instanceof MediaUnsupportedError) {
        return context.json({ error: error.message }, 415);
      }
      if (error instanceof ProjectNotFoundError) {
        return context.json({ error: error.message }, 404);
      }
      return context.json({ error: (error as Error).message }, 500);
    }
  });

  /**
   * GET /api/library/projects/:projectId/media - List media in a project
   */
  router.get("/projects/:projectId/media", async (context) => {
    const projectId = context.req.param("projectId").trim();
    if (!projectId) {
      return context.json({ error: "projectId is required." }, 400);
    }

    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const media = await listMedia(database, owner, projectId);
    return context.json({ media });
  });

  /**
   * GET /api/library/media/:entryId - Inspect a single media item
   */
  router.get("/media/:entryId", async (context) => {
    const entryId = context.req.param("entryId").trim();
    if (!entryId) {
      return context.json({ error: "entryId is required." }, 400);
    }

    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const media = await inspectMedia(database, owner, entryId);
    if (!media) {
      return context.json({ error: "Media item not found." }, 404);
    }
    return context.json({ media });
  });

  /**
   * GET /api/library/projects/:projectId/transcripts - List transcripts for a project
   */
  router.get("/projects/:projectId/transcripts", async (context) => {
    const projectId = context.req.param("projectId").trim();
    if (!projectId) {
      return context.json({ error: "projectId is required." }, 400);
    }
    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const project = await findOwnedFolder(database, projectId, owner);
    if (!project) {
      return context.json(
        { error: "Project not found in your library scope." },
        404,
      );
    }
    const transcriptsList = await listTranscripts(database, { projectId });
    return context.json({ transcripts: transcriptsList });
  });

  /**
   * POST /api/library/projects/:projectId/transcripts - Import a transcript for a project
   */
  router.post("/projects/:projectId/transcripts", async (context) => {
    const projectId = context.req.param("projectId").trim();
    if (!projectId) {
      return context.json({ error: "projectId is required." }, 400);
    }
    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const project = await findOwnedFolder(database, projectId, owner);
    if (!project) {
      return context.json(
        { error: "Project not found in your library scope." },
        404,
      );
    }
    const rawBody = await context.req.json().catch(() => null);
    const parsed = z
      .object({
        mediaEntryId: z.string().trim().min(1).optional(),
        transcript: z.string().trim().min(1).max(200000),
        words: z
          .array(
            z
              .object({
                word: z.string().trim().min(1).max(100),
                start: z.number().finite().nonnegative(),
                end: z.number().finite().nonnegative(),
              })
              .superRefine((value, ctx) => {
                if (value.end <= value.start) {
                  ctx.addIssue({
                    code: "custom",
                    message: "end must be greater than start",
                  });
                }
              }),
          )
          .max(10000, "words array exceeds maximum length")
          .optional(),
        segments: z
          .array(
            z.object({
              text: z.string().trim().min(1).max(4000),
              start: z.number().finite().nonnegative(),
              end: z
                .number()
                .finite()
                .nonnegative()
                .refine((val) => val > 0, "end must be greater than start"),
              words: z
                .array(
                  z.object({
                    word: z.string().trim().min(1).max(100),
                    start: z.number().finite().nonnegative(),
                    end: z.number().finite().nonnegative(),
                  }),
                )
                .optional(),
            }),
          )
          .max(1000, "segments array exceeds maximum length")
          .optional(),
        status: z.enum(["pending", "completed", "failed"]).optional(),
        sensitive: z.boolean().default(false),
        consentGranted: z.boolean().default(false),
      })
      .safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        {
          error: "Invalid transcript import payload.",
          details: parsed.error.issues,
        },
        400,
      );
    }
    try {
      const transcript = await importTranscript(database, {
        projectId,
        mediaEntryId: parsed.data.mediaEntryId ?? undefined,
        transcript: parsed.data.transcript,
        words: parsed.data.words,
        segments: parsed.data.segments,
        status: parsed.data.status,
        sensitive: parsed.data.sensitive,
        consentGranted: parsed.data.consentGranted,
      });
      return context.json({ transcript }, 201);
    } catch (error) {
      if (error instanceof TranscriptValidationError) {
        return context.json({ error: error.message }, 400);
      }
      return context.json({ error: (error as Error).message }, 500);
    }
  });

  /**
   * GET /api/library/transcripts/:transcriptId - Inspect a single transcript
   */
  router.get("/transcripts/:transcriptId", async (context) => {
    const transcriptId = context.req.param("transcriptId").trim();
    if (!transcriptId) {
      return context.json({ error: "transcriptId is required." }, 400);
    }
    const transcript = await inspectTranscript(database, { transcriptId });
    if (!transcript) {
      return context.json({ error: "Transcript not found." }, 404);
    }
    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const project = await findOwnedFolder(
      database,
      transcript.projectId,
      owner,
    );
    if (!project) {
      return context.json({ error: "Transcript not found." }, 404);
    }
    return context.json({ transcript });
  });

  /**
   * PATCH /api/library/transcripts/:transcriptId - Edit a transcript (revision-guarded)
   */
  router.patch("/transcripts/:transcriptId", async (context) => {
    const transcriptId = context.req.param("transcriptId").trim();
    if (!transcriptId) {
      return context.json({ error: "transcriptId is required." }, 400);
    }
    const rawBody = await context.req.json().catch(() => null);
    const parsed = z
      .object({
        transcript: z.string().trim().min(1).max(200000),
        words: z
          .array(
            z.object({
              word: z.string().trim().min(1).max(100),
              start: z.number().finite().nonnegative(),
              end: z
                .number()
                .finite()
                .nonnegative()
                .refine((val) => val > 0, "end must be greater than start"),
            }),
          )
          .max(10000, "words array exceeds maximum length")
          .optional(),
        segments: z
          .array(
            z.object({
              text: z.string().trim().min(1).max(4000),
              start: z.number().finite().nonnegative(),
              end: z
                .number()
                .finite()
                .nonnegative()
                .refine((val) => val > 0, "end must be greater than start"),
              words: z
                .array(
                  z.object({
                    word: z.string().trim().min(1).max(100),
                    start: z.number().finite().nonnegative(),
                    end: z.number().finite().nonnegative(),
                  }),
                )
                .optional(),
            }),
          )
          .max(1000, "segments array exceeds maximum length")
          .optional(),
        status: z.enum(["pending", "completed", "failed"]).optional(),
        expectedRevision: z.number().int().min(1),
      })
      .safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        {
          error: "Invalid transcript edit payload.",
          details: parsed.error.issues,
        },
        400,
      );
    }
    try {
      const transcript = await inspectTranscript(database, { transcriptId });
      if (!transcript) {
        return context.json({ error: "Transcript not found." }, 404);
      }
      const owner = libraryOwnerFromAccessContext(context.var.accessContext);
      const project = await findOwnedFolder(
        database,
        transcript.projectId,
        owner,
      );
      if (!project) {
        return context.json({ error: "Transcript not found." }, 404);
      }
      const updated = await editTranscript(database, {
        transcriptId,
        transcript: parsed.data.transcript,
        words: parsed.data.words,
        segments: parsed.data.segments,
        status: parsed.data.status,
        expectedRevision: parsed.data.expectedRevision,
      });
      return context.json({ transcript: updated });
    } catch (error) {
      if (error instanceof TranscriptNotFoundError) {
        return context.json({ error: error.message }, 404);
      }
      if (error instanceof TranscriptConflictError) {
        return context.json({ error: error.message }, 409);
      }
      if (error instanceof TranscriptValidationError) {
        return context.json({ error: error.message }, 400);
      }
      return context.json({ error: (error as Error).message }, 500);
    }
  });

  /**
   * POST /api/library/transcripts/:transcriptId/subtitles - Generate subtitles from a transcript
   */
  router.post("/transcripts/:transcriptId/subtitles", async (context) => {
    const transcriptId = context.req.param("transcriptId").trim();
    if (!transcriptId) {
      return context.json({ error: "transcriptId is required." }, 400);
    }
    const transcript = await inspectTranscript(database, { transcriptId });
    if (!transcript) {
      return context.json({ error: "Transcript not found." }, 404);
    }
    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const project = await findOwnedFolder(
      database,
      transcript.projectId,
      owner,
    );
    if (!project) {
      return context.json({ error: "Transcript not found." }, 404);
    }
    const rawBody = await context.req.json().catch(() => null);
    const parsed = z
      .object({
        format: z.enum(["srt", "vtt"]).optional(),
      })
      .safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        { error: "Invalid subtitle payload.", details: parsed.error.issues },
        400,
      );
    }
    const format: SubtitleFormat = parsed.data.format ?? "srt";
    try {
      const subtitles = generateSubtitles(transcript.segments, format);
      return context.json({ subtitles });
    } catch (error) {
      return context.json(
        { error: (error as Error).message || "Could not generate subtitles." },
        400,
      );
    }
  });

  /**
   * POST /api/library/projects/:projectId/scenes - Detect scenes for a media entry
   */
  router.post("/projects/:projectId/scenes", async (context) => {
    const projectId = context.req.param("projectId").trim();
    if (!projectId) {
      return context.json({ error: "projectId is required." }, 400);
    }
    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const project = await findOwnedFolder(database, projectId, owner);
    if (!project) {
      return context.json(
        { error: "Project not found in your library scope." },
        404,
      );
    }
    const rawBody = await context.req.json().catch(() => null);
    const parsed = z
      .object({
        mediaEntryId: z.string().trim().min(1),
        scenes: z
          .array(
            z.object({
              start: z.number().finite().nonnegative(),
              end: z
                .number()
                .finite()
                .nonnegative()
                .refine((val) => val > 0, "end must be greater than start"),
              label: z.string().trim().max(200).optional(),
              thumbnail: z
                .string()
                .trim()
                .max(65535)
                .optional()
                .refine(
                  (val) =>
                    val === undefined ||
                    /^data:[\w/.-]+;base64,/.test(val) ||
                    /^https?:\/\//i.test(val),
                  "thumbnail must be a data URL, HTTP URL, or undefined",
                ),
            }),
          )
          .max(1000, "scenes array exceeds maximum length of 1000"),
      })
      .safeParse(rawBody);
    if (!parsed.success) {
      return context.json(
        {
          error: "Invalid scene detection payload.",
          details: parsed.error.issues,
        },
        400,
      );
    }
    const boundedJobs = new BoundedJobs({
      maxConcurrent: 2,
      ttlMs: 5 * 60 * 1000,
    });
    try {
      const claimResult = boundedJobs.claim(
        "media.detect-scenes",
        libraryOwnerFromAccessContext(context.var.accessContext).scopedUserId ??
          "unknown",
      );
      if (!claimResult) {
        return context.json(
          { error: "Scene detection at capacity: too many concurrent jobs." },
          429,
        );
      }
      const created = await detectScenes(database, {
        projectId,
        mediaEntryId: parsed.data.mediaEntryId,
        scenes: parsed.data.scenes,
      });
      return context.json({ scenes: created }, 201);
    } catch (error) {
      if (error instanceof SceneValidationError) {
        return context.json({ error: error.message }, 400);
      }
      return context.json(
        { error: error instanceof Error ? error.message : String(error) },
        500,
      );
    }
  });

  /**
   * GET /api/library/projects/:projectId/scenes - List scenes for a project
   */
  router.get("/projects/:projectId/scenes", async (context) => {
    const projectId = context.req.param("projectId").trim();
    if (!projectId) {
      return context.json({ error: "projectId is required." }, 400);
    }
    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const project = await findOwnedFolder(database, projectId, owner);
    if (!project) {
      return context.json(
        { error: "Project not found in your library scope." },
        404,
      );
    }
    const mediaEntryId = context.req.query("mediaEntryId") ?? undefined;
    const scenesList = await listScenes(database, {
      projectId,
      mediaEntryId,
    });
    return context.json({ scenes: scenesList });
  });

  /**
   * GET /api/library/scenes/:sceneId - Inspect a single scene
   */
  router.get("/scenes/:sceneId", async (context) => {
    const sceneId = context.req.param("sceneId").trim();
    if (!sceneId) {
      return context.json({ error: "sceneId is required." }, 400);
    }
    const scene = await inspectScene(database, sceneId);
    if (!scene) {
      return context.json({ error: "Scene not found." }, 404);
    }
    const owner = libraryOwnerFromAccessContext(context.var.accessContext);
    const project = await findOwnedFolder(database, scene.projectId, owner);
    if (!project) {
      return context.json({ error: "Scene not found." }, 404);
    }
    return context.json({ scene });
  });

  return router;
}
