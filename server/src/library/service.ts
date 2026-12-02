import type { ResourceRef } from "@openbot/shared/resource-ref";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { AccessContext } from "../access/context";
import { PERSON_INITIATOR } from "../audit";
import { classifyAttachment } from "../channels/attachments";
import type { ActionActor, ComputerGateway } from "../computer/gateway";
import type { DownloadFileInput, ReadFileInput } from "../computer/schema";
import type { Database } from "../db/client";
import { libraryFolderEntries, libraryFolders } from "../db/schema/library";

export const SUPPORTED_MEDIA_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/ogg",
  "video/quicktime",
  "video/x-matroska",
  "audio/mpeg",
  "audio/wav",
  "audio/ogg",
  "audio/flac",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export const SUPPORTED_MEDIA_EXTENSIONS = new Set([
  ".mp4",
  ".webm",
  ".ogg",
  ".mov",
  ".mkv",
  ".mp3",
  ".wav",
  ".flac",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
]);

export interface MediaProvenance {
  source: "upload" | "import" | "capture";
  sourceRef: string;
  ingestedAt: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256?: string;
}

export interface MediaFileGrant {
  grantId: string;
  scope: "personal" | "company";
  ownerId: string;
  resourceRefId: string;
  grantedAt: string;
  expiresAt?: string;
}

export interface ProjectMediaEntry {
  entryId: string;
  projectId: string;
  entryType: "media";
  revision: number;
  provenance: MediaProvenance;
  fileGrants: MediaFileGrant[];
  createdAt: string;
  updatedAt: string;
}

export class MediaUnsupportedError extends Error {
  constructor(fileName: string, mimeType: string) {
    super(`Unsupported media file "${fileName}" (${mimeType})`);
    this.name = "MediaUnsupportedError";
  }
}

export class MediaStaleVersionError extends Error {
  constructor(entryId: string, expected: number, actual: number) {
    super(
      `Stale media version for "${entryId}": expected revision ${expected}, current is ${actual}`,
    );
    this.name = "MediaStaleVersionError";
  }
}

export class ProjectNotFoundError extends Error {
  constructor(projectId: string) {
    super(`Project "${projectId}" not found`);
    this.name = "ProjectNotFoundError";
  }
}

export function validateMediaFile(fileName: string, mimeType: string): void {
  const dot = fileName.lastIndexOf(".");
  const ext = dot >= 0 ? fileName.slice(dot).toLowerCase() : "";
  if (!SUPPORTED_MEDIA_EXTENSIONS.has(ext)) {
    throw new MediaUnsupportedError(fileName, mimeType);
  }
  if (!SUPPORTED_MEDIA_TYPES.has(mimeType)) {
    throw new MediaUnsupportedError(fileName, mimeType);
  }
}

export function buildMediaProvenance(
  source: MediaProvenance["source"],
  sourceRef: string,
  fileName: string,
  mimeType: string,
  sizeBytes: number,
  sha256?: string,
): MediaProvenance {
  return {
    source,
    sourceRef,
    ingestedAt: new Date().toISOString(),
    fileName,
    mimeType,
    sizeBytes,
    sha256,
  };
}

export async function createProject(
  database: Database,
  owner: LibraryOwner,
  name: string,
): Promise<{ id: string; name: string; revision: number }> {
  const [project] = await database
    .insert(libraryFolders)
    .values({
      name,
      parentId: null,
      ownerScope: owner.ownerScope,
      resourceRefId: owner.resourceRefId,
      revision: 1,
    })
    .returning();
  return { id: project.id, name: project.name, revision: project.revision };
}

export async function listProjects(
  database: Pick<Database, "select">,
  owner: LibraryOwner,
): Promise<
  Array<{
    id: string;
    name: string;
    revision: number;
    createdAt: string;
    updatedAt: string;
  }>
> {
  const projects = await database
    .select()
    .from(libraryFolders)
    .where(
      and(
        eq(libraryFolders.ownerScope, owner.ownerScope),
        eq(libraryFolders.resourceRefId, owner.resourceRefId),
      ),
    )
    .orderBy(desc(libraryFolders.createdAt));
  return projects.map((p) => ({
    id: p.id,
    name: p.name,
    revision: p.revision,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  }));
}

export async function updateProject(
  database: Database,
  owner: LibraryOwner,
  projectId: string,
  name: string,
  expectedRevision: number,
): Promise<{ id: string; name: string; revision: number }> {
  const [project] = await database
    .update(libraryFolders)
    .set({
      name,
      revision: sql`${libraryFolders.revision} + 1`,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(libraryFolders.id, projectId),
        eq(libraryFolders.ownerScope, owner.ownerScope),
        eq(libraryFolders.resourceRefId, owner.resourceRefId),
        eq(libraryFolders.revision, expectedRevision),
      ),
    )
    .returning({
      id: libraryFolders.id,
      name: libraryFolders.name,
      revision: libraryFolders.revision,
    });
  if (!project) throw new ProjectNotFoundError(projectId);
  return project;
}

const mediaMetadataFallback = new Map<
  string,
  {
    provenance: MediaProvenance;
    fileGrants: MediaFileGrant[];
    updatedAt: string;
  }
>();
const ensuredMediaMetadataDbs = new WeakSet<object>();

export async function ensureLibraryMediaMetadataTable(
  database: unknown,
): Promise<boolean> {
  if (
    !database ||
    typeof database !== "object" ||
    !("execute" in database) ||
    typeof (database as { execute?: unknown }).execute !== "function"
  ) {
    return false;
  }
  if (!ensuredMediaMetadataDbs.has(database)) {
    await (database as Database).execute(sql`
      CREATE TABLE IF NOT EXISTS library_media_metadata (
        entry_id text PRIMARY KEY,
        provenance jsonb NOT NULL,
        file_grants jsonb NOT NULL DEFAULT '[]'::jsonb,
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    ensuredMediaMetadataDbs.add(database);
  }
  return true;
}

export async function ingestMedia(
  database: Database,
  owner: LibraryOwner,
  projectId: string,
  input: {
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    provenance: MediaProvenance;
    fileGrants?: MediaFileGrant[];
    expectedRevision?: number;
  },
): Promise<ProjectMediaEntry> {
  validateMediaFile(input.fileName, input.mimeType);

  const project = await findOwnedFolder(database, projectId, owner);
  if (!project) throw new ProjectNotFoundError(projectId);

  const entryId = `media-${crypto.randomUUID()}`;
  const revision = 1;
  const nowIso = new Date().toISOString();
  const fileGrants = input.fileGrants ?? [];

  await database.insert(libraryFolderEntries).values({
    folderId: projectId,
    entryId,
    entryType: "media",
    revision,
  });

  mediaMetadataFallback.set(entryId, {
    provenance: input.provenance,
    fileGrants,
    updatedAt: nowIso,
  });

  if (await ensureLibraryMediaMetadataTable(database)) {
    await database.execute(sql`
      INSERT INTO library_media_metadata (entry_id, provenance, file_grants, updated_at)
      VALUES (${entryId}, ${JSON.stringify(input.provenance)}::jsonb, ${JSON.stringify(fileGrants)}::jsonb, ${nowIso}::timestamptz)
      ON CONFLICT (entry_id) DO UPDATE
      SET provenance = EXCLUDED.provenance,
          file_grants = EXCLUDED.file_grants,
          updated_at = EXCLUDED.updated_at
    `);
  }

  return {
    entryId,
    projectId,
    entryType: "media",
    revision,
    provenance: input.provenance,
    fileGrants,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export async function inspectMedia(
  database: Pick<Database, "select">,
  owner: LibraryOwner,
  entryId: string,
): Promise<ProjectMediaEntry | null> {
  const [entry] = await database
    .select({ entry: libraryFolderEntries, folder: libraryFolders })
    .from(libraryFolderEntries)
    .innerJoin(
      libraryFolders,
      eq(libraryFolderEntries.folderId, libraryFolders.id),
    )
    .where(
      and(
        eq(libraryFolderEntries.entryId, entryId),
        eq(libraryFolderEntries.entryType, "media"),
        ownedFolder(owner),
      ),
    )
    .limit(1);
  if (!entry) return null;

  let stored = mediaMetadataFallback.get(entryId);
  if (await ensureLibraryMediaMetadataTable(database)) {
    const rows = (await (database as Database).execute(sql`
      SELECT provenance, file_grants, updated_at
      FROM library_media_metadata
      WHERE entry_id = ${entryId}
      LIMIT 1
    `)) as unknown as Array<{
      provenance: MediaProvenance | string;
      file_grants: MediaFileGrant[] | string;
      updated_at: Date | string;
    }>;
    if (rows[0]) {
      const prov =
        typeof rows[0].provenance === "string"
          ? (JSON.parse(rows[0].provenance) as MediaProvenance)
          : rows[0].provenance;
      const grants =
        typeof rows[0].file_grants === "string"
          ? (JSON.parse(rows[0].file_grants) as MediaFileGrant[])
          : rows[0].file_grants;
      const upd =
        rows[0].updated_at instanceof Date
          ? rows[0].updated_at.toISOString()
          : String(rows[0].updated_at);
      stored = { provenance: prov, fileGrants: grants, updatedAt: upd };
    }
  }

  return {
    entryId: entry.entry.entryId,
    projectId: entry.folder.id,
    entryType: entry.entry.entryType as "media",
    revision: entry.entry.revision,
    provenance: stored?.provenance ?? {
      source: "import",
      sourceRef: entry.entry.entryId,
      ingestedAt: entry.entry.createdAt.toISOString(),
      fileName: entry.entry.entryId,
      mimeType: "application/octet-stream",
      sizeBytes: 0,
    },
    fileGrants: stored?.fileGrants ?? [],
    createdAt: entry.entry.createdAt.toISOString(),
    updatedAt: stored?.updatedAt ?? entry.folder.updatedAt.toISOString(),
  };
}

export async function listMedia(
  database: Pick<Database, "select">,
  owner: LibraryOwner,
  projectId: string,
): Promise<ProjectMediaEntry[]> {
  const project = await findOwnedFolder(database, projectId, owner);
  if (!project) throw new ProjectNotFoundError(projectId);

  const entries = await database
    .select()
    .from(libraryFolderEntries)
    .where(
      and(
        eq(libraryFolderEntries.folderId, projectId),
        eq(libraryFolderEntries.entryType, "media"),
      ),
    )
    .orderBy(desc(libraryFolderEntries.createdAt));

  const metaByEntry = new Map<
    string,
    {
      provenance: MediaProvenance;
      fileGrants: MediaFileGrant[];
      updatedAt: string;
    }
  >();
  if (entries.length > 0 && (await ensureLibraryMediaMetadataTable(database))) {
    const idSql = sql.join(
      entries.map((e) => sql`${e.entryId}`),
      sql`, `,
    );
    const rows = (await (database as Database).execute(sql`
      SELECT entry_id, provenance, file_grants, updated_at
      FROM library_media_metadata
      WHERE entry_id IN (${idSql})
    `)) as unknown as Array<{
      entry_id: string;
      provenance: MediaProvenance | string;
      file_grants: MediaFileGrant[] | string;
      updated_at: Date | string;
    }>;
    for (const row of rows) {
      metaByEntry.set(row.entry_id, {
        provenance:
          typeof row.provenance === "string"
            ? (JSON.parse(row.provenance) as MediaProvenance)
            : row.provenance,
        fileGrants:
          typeof row.file_grants === "string"
            ? (JSON.parse(row.file_grants) as MediaFileGrant[])
            : row.file_grants,
        updatedAt:
          row.updated_at instanceof Date
            ? row.updated_at.toISOString()
            : String(row.updated_at),
      });
    }
  }

  return entries.map((e) => {
    const stored =
      metaByEntry.get(e.entryId) ?? mediaMetadataFallback.get(e.entryId);
    return {
      entryId: e.entryId,
      projectId,
      entryType: "media",
      revision: e.revision,
      provenance: stored?.provenance ?? {
        source: "import",
        sourceRef: e.entryId,
        ingestedAt: e.createdAt.toISOString(),
        fileName: e.entryId,
        mimeType: "application/octet-stream",
        sizeBytes: 0,
      },
      fileGrants: stored?.fileGrants ?? [],
      createdAt: e.createdAt.toISOString(),
      updatedAt: stored?.updatedAt ?? e.createdAt.toISOString(),
    };
  });
}

export type LibraryOwnerScope = "personal" | "company";

export interface LibraryOwner {
  ownerScope: LibraryOwnerScope;
  ownerId: string;
  resourceRefId: string;
  scopedUserId: string;
}

export function libraryOwnerFromAccessContext(
  accessContext: AccessContext,
): LibraryOwner {
  if (accessContext.scope.kind === "company") {
    const ownerId = accessContext.scope.companyId;
    return {
      ownerScope: "company",
      ownerId,
      resourceRefId: `lib-root-company-${ownerId}`,
      scopedUserId: `company:${ownerId}`,
    };
  }
  const ownerId = accessContext.scope.ownerUserId;
  return {
    ownerScope: "personal",
    ownerId,
    resourceRefId: `lib-root-${ownerId}`,
    scopedUserId: `personal:${ownerId}`,
  };
}

export class LibraryValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LibraryValidationError";
  }
}

export class LibraryNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LibraryNotFoundError";
  }
}

export class LibraryConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LibraryConflictError";
  }
}

interface UndoTokenPayload {
  fromFolderId: string | null;
  toFolderId: string;
  entryId: string;
  revision: number;
}

const UNDO_TOKEN_PREFIX = "undo1:";

export function encodeUndoToken(payload: {
  fromFolderId: string;
  toFolderId: string;
  entryId: string;
  revision: number;
}): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  return `${UNDO_TOKEN_PREFIX}${encoded}`;
}

export function decodeUndoToken(undoToken: string): UndoTokenPayload {
  if (typeof undoToken !== "string" || undoToken.length === 0) {
    throw new LibraryValidationError("Invalid undo token format");
  }

  if (undoToken.startsWith(UNDO_TOKEN_PREFIX)) {
    const raw = undoToken.slice(UNDO_TOKEN_PREFIX.length);
    if (raw.length === 0) {
      throw new LibraryValidationError("Invalid undo token format");
    }
    try {
      const parsed = JSON.parse(
        Buffer.from(raw, "base64url").toString("utf8"),
      ) as unknown;
      if (!parsed || typeof parsed !== "object") {
        throw new LibraryValidationError("Invalid undo token format");
      }
      const record = parsed as Record<string, unknown>;
      if (
        typeof record.fromFolderId !== "string" ||
        record.fromFolderId.length === 0 ||
        typeof record.toFolderId !== "string" ||
        record.toFolderId.length === 0 ||
        typeof record.entryId !== "string" ||
        record.entryId.length === 0 ||
        typeof record.revision !== "number" ||
        !Number.isInteger(record.revision) ||
        record.revision < 1
      ) {
        throw new LibraryValidationError("Invalid undo token format");
      }
      return {
        fromFolderId: record.fromFolderId,
        toFolderId: record.toFolderId,
        entryId: record.entryId,
        revision: record.revision,
      };
    } catch (error) {
      if (error instanceof LibraryValidationError) throw error;
      throw new LibraryValidationError("Invalid undo token format");
    }
  }

  // Legacy 4-part token fallback: undo-{folderId}-{entryId}-{revision}
  const parts = undoToken.split("-");
  if (
    parts.length !== 4 ||
    parts[0] !== "undo" ||
    !parts[1] ||
    !parts[2] ||
    !/^\d+$/.test(parts[3] ?? "")
  ) {
    throw new LibraryValidationError("Invalid undo token format");
  }
  const revisionStr = parts[3];
  if (!revisionStr) {
    throw new LibraryValidationError("Invalid undo token format");
  }
  const revision = Number.parseInt(revisionStr, 10);
  if (!Number.isSafeInteger(revision) || revision < 1) {
    throw new LibraryValidationError("Invalid undo token format");
  }
  const toFolderId = parts[1];
  const entryId = parts[2];
  if (!toFolderId || !entryId) {
    throw new LibraryValidationError("Invalid undo token format");
  }
  return {
    fromFolderId: null,
    toFolderId,
    entryId,
    revision,
  };
}

export async function findOwnedFolder(
  database: Pick<Database, "select">,
  folderId: string,
  owner: LibraryOwner,
) {
  const [folder] = await database
    .select()
    .from(libraryFolders)
    .where(
      and(
        eq(libraryFolders.id, folderId),
        eq(libraryFolders.ownerScope, owner.ownerScope),
        eq(libraryFolders.resourceRefId, owner.resourceRefId),
      ),
    )
    .limit(1);
  return folder ?? null;
}

type MoveContext = { accessContext: AccessContext; database: Database };

function ownedFolder(owner: LibraryOwner) {
  return and(
    eq(libraryFolders.ownerScope, owner.ownerScope),
    eq(libraryFolders.resourceRefId, owner.resourceRefId),
  );
}

type Relocation =
  | {
      kind: "move";
      entryId: string;
      parentId: string;
      expectedRevision: number;
    }
  | ({ kind: "undo" } & UndoTokenPayload);

async function relocateLibraryEntry(ctx: MoveContext, request: Relocation) {
  const owner = libraryOwnerFromAccessContext(ctx.accessContext);

  return ctx.database.transaction(async (tx) => {
    // Two sibling moves can each pass an ancestry check before either changes the tree.
    // Serialize this owner's relocations before reading the tree or locking individual rows.
    const lockKey = JSON.stringify([
      "library-move",
      owner.ownerScope,
      owner.resourceRefId,
    ]);
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`,
    );

    const entries = await tx
      .select({ entry: libraryFolderEntries, folder: libraryFolders })
      .from(libraryFolderEntries)
      .innerJoin(
        libraryFolders,
        eq(libraryFolderEntries.folderId, libraryFolders.id),
      )
      .where(
        and(
          eq(libraryFolderEntries.entryId, request.entryId),
          ownedFolder(owner),
        ),
      )
      .limit(2)
      .for("update");
    if (!entries.length)
      throw new LibraryNotFoundError("Library entry not found");
    if (entries.length > 1)
      throw new LibraryConflictError(
        "Library entry appears in multiple folders",
      );
    const { entry, folder } = entries[0];

    if (
      request.kind === "undo" &&
      (entry.revision !== request.revision ||
        entry.folderId !== request.toFolderId)
    ) {
      throw new LibraryConflictError(
        "Stale undo: the entry changed after this move",
      );
    }
    if (
      request.kind === "move" &&
      entry.revision !== request.expectedRevision
    ) {
      throw new LibraryConflictError(
        "Revision mismatch: the entry changed before this move",
      );
    }
    const parentId =
      request.kind === "move"
        ? request.parentId
        : (request.fromFolderId ?? folder.parentId ?? folder.id);

    const [target] = await tx
      .select({ id: libraryFolders.id })
      .from(libraryFolders)
      .where(and(eq(libraryFolders.id, parentId), ownedFolder(owner)))
      .for("update");
    if (!target) throw new LibraryNotFoundError("Target folder not found");
    if (request.kind === "move" && parentId === folder.id) {
      throw new LibraryConflictError("Entry already belongs to this folder");
    }

    if (entry.entryType === "folder") {
      // UNION deduplicates ancestors even if inherited folder data contains a loop.
      const ancestry = await tx.execute<{ id: string }>(sql`
        with recursive ancestors(id, parent_id) as (
          select id, parent_id from library_folders
          where id = ${parentId} and owner_scope = ${owner.ownerScope} and resource_ref_id = ${owner.resourceRefId}
          union
          select f.id, f.parent_id from library_folders f
          join ancestors a on a.parent_id = f.id
          where f.owner_scope = ${owner.ownerScope} and f.resource_ref_id = ${owner.resourceRefId}
        )
        select id from ancestors where id::text = ${entry.entryId} limit 1
      `);
      if (ancestry.length > 0)
        throw new LibraryConflictError(
          "Move would create a cycle in the folder hierarchy",
        );

      const [movedFolder] = await tx
        .update(libraryFolders)
        .set({
          parentId,
          revision: sql`${libraryFolders.revision} + 1`,
          updatedAt: new Date(),
        })
        .where(
          and(
            sql`${libraryFolders.id}::text = ${entry.entryId}`,
            eq(libraryFolders.parentId, entry.folderId),
            ownedFolder(owner),
          ),
        )
        .returning({ id: libraryFolders.id });
      if (!movedFolder)
        throw new LibraryConflictError("Folder placement has changed");
    }

    const [updated] = await tx
      .update(libraryFolderEntries)
      .set({
        folderId: parentId,
        revision: sql`${libraryFolderEntries.revision} + 1`,
      })
      .where(
        and(
          eq(libraryFolderEntries.folderId, folder.id),
          eq(libraryFolderEntries.entryId, request.entryId),
          eq(libraryFolderEntries.revision, entry.revision),
        ),
      )
      .returning({ revision: libraryFolderEntries.revision });
    if (!updated)
      throw new LibraryConflictError("Library entry changed during the move");

    await tx
      .update(libraryFolders)
      .set({
        revision: sql`${libraryFolders.revision} + 1`,
        updatedAt: new Date(),
      })
      .where(
        and(
          inArray(libraryFolders.id, [folder.id, parentId]),
          ownedFolder(owner),
        ),
      );
    return {
      fromFolderId: folder.id,
      toFolderId: parentId,
      entryId: entry.entryId,
      revision: updated.revision,
    };
  });
}

export async function moveLibraryEntry(
  ctx: MoveContext,
  input: { entryId: string; parentId: string; expectedRevision: number },
): Promise<{ revision: number; undoToken: string }> {
  const moved = await relocateLibraryEntry(ctx, { kind: "move", ...input });
  return { revision: moved.revision, undoToken: encodeUndoToken(moved) };
}

export async function undoLibraryMove(
  ctx: MoveContext,
  { undoToken }: { undoToken: string },
): Promise<{ revision: number }> {
  const restored = await relocateLibraryEntry(ctx, {
    kind: "undo",
    ...decodeUndoToken(undoToken),
  });
  return { revision: restored.revision };
}

/**
 * Open a library resource by delegating to existing authorized gateways.
 *
 * - Library metadata does NOT grant file access
 * - Folders organise, they never grant access
 * - Delegates to computer gateway for computer-file resources
 * - Delegates to channel system for attachment/message resources
 * - Returns 403 if no authorized gateway is available or access is denied
 */
export interface OpenLibraryResourceDeps {
  accessContext: AccessContext;
  database: Database;
  computerGateway?: ComputerGateway;
  readAttachmentForActor?: (
    database: Database,
    actorId: string,
    attachmentId: string,
  ) => Promise<{ name: string; mimeType: string; bytes: Uint8Array } | null>;
}

export async function openLibraryResource(
  deps: OpenLibraryResourceDeps,
  ref: ResourceRef,
  intent: "read" | "download",
): Promise<Response> {
  const { accessContext, database, computerGateway, readAttachmentForActor } =
    deps;
  const kind = ref.kind;
  const actorId = accessContext.actor.id;

  if (kind === "computer-file") {
    if (!computerGateway) {
      return new Response(
        JSON.stringify({
          error: "Computer gateway not configured",
        }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      );
    }

    const computerId = ref.computerId;
    const path = ref.path;

    // Get the computer seat for this actor
    const seat = await computerGateway.seatFor(computerId, actorId);

    // Create action actor from access context
    const actionActor: ActionActor = {
      id: actorId,
      userId: accessContext.actor.id,
      initiator: PERSON_INITIATOR,
    };

    if (intent === "read") {
      const input: ReadFileInput = { path };
      const result = await computerGateway.readFile(seat, actionActor, input);
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    } else {
      const input: DownloadFileInput = { path };
      const result = await computerGateway.downloadFile(
        seat,
        actionActor,
        input,
      );
      return new Response(result.body, {
        status: 200,
        headers: {
          "Content-Type": "application/octet-stream",
          "Content-Disposition": `attachment; filename="${result.name}"`,
          "Content-Length": String(result.bytes),
        },
      });
    }
  }

  if (kind === "attachment") {
    if (!readAttachmentForActor) {
      return new Response(
        JSON.stringify({
          error: "Attachment reader not configured",
        }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      );
    }

    const attachmentData = await readAttachmentForActor(
      database,
      actorId,
      ref.attachmentId,
    );

    if (!attachmentData) {
      return new Response(JSON.stringify({ error: "No such attachment." }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    const attachmentKind = classifyAttachment(attachmentData.mimeType);
    const isImage = attachmentKind === "image";

    const bodyBytes = new Uint8Array(
      attachmentData.bytes.buffer as ArrayBuffer,
      attachmentData.bytes.byteOffset,
      attachmentData.bytes.byteLength,
    );
    return new Response(bodyBytes, {
      status: 200,
      headers: {
        "Content-Type": attachmentData.mimeType,
        "X-Content-Type-Options": "nosniff",
        "Content-Disposition": isImage
          ? "inline"
          : `attachment; filename="${attachmentData.name}"`,
        "Cache-Control": "private, no-cache",
        ETag: `"${ref.attachmentId}"`,
      },
    });
  }

  if (kind === "message" || kind === "group-message") {
    // Message access goes through the channel system
    // For now, return 403 with guidance - message opening is handled by channel routes
    return new Response(
      JSON.stringify({
        error:
          "Library metadata does not grant message access. Use the channel system for message operations.",
      }),
      {
        status: 403,
        headers: { "Content-Type": "application/json" },
      },
    );
  }

  return new Response(
    JSON.stringify({
      error: "Unknown resource type in library",
    }),
    {
      status: 403,
      headers: { "Content-Type": "application/json" },
    },
  );
}
