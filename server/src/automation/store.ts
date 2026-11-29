import type { WorkflowGraph } from "@openbot/shared/workflows";
import { and, desc, eq } from "drizzle-orm";
import type { Database } from "../db/client";
import { workflow, workflowRevision } from "../db/schema/automation";
import { validateGraph } from "./graph";

export class WorkflowNotFoundError extends Error {
  constructor(workflowId: string) {
    super(`Workflow "${workflowId}" was not found.`);
    this.name = "WorkflowNotFoundError";
  }
}

export class WorkflowRevisionConflictError extends Error {
  constructor(expectedRevision: number, actualRevision: number) {
    super(
      `This workflow has moved on since it was loaded: expected revision ${expectedRevision}, but it is now at ${actualRevision}.`,
    );
    this.name = "WorkflowRevisionConflictError";
  }
}

export class WorkflowVersionNotFoundError extends Error {
  constructor(workflowId: string, version: number) {
    super(`Workflow "${workflowId}" has no version ${version}.`);
    this.name = "WorkflowVersionNotFoundError";
  }
}

export class WorkflowVersionInUseError extends Error {
  constructor(version: number) {
    super(`Version ${version} is the current revision and cannot be deleted.`);
    this.name = "WorkflowVersionInUseError";
  }
}

export class WorkflowGraphInvalidError extends Error {
  constructor(errors: Array<{ nodeId?: string; code: string }>) {
    super(
      `The graph is not valid: ${errors.map((error) => error.code).join(", ")}.`,
    );
    this.name = "WorkflowGraphInvalidError";
  }
}

export interface CreateWorkflowInput {
  ownerUserId: string;
  name: string;
  description?: string | null;
}

export interface SaveWorkflowRevisionInput {
  workflowId: string;
  ownerUserId: string;
  expectedRevision: number;
  graph: WorkflowGraph;
}

export interface WorkflowRevisionResult {
  versionId: string;
  revision: number;
}

export interface RestoreWorkflowVersionInput {
  workflowId: string;
  ownerUserId: string;
  version: number;
}

export interface RestoreWorkflowVersionResult {
  graph: WorkflowGraph;
  versionId: string;
  revision: number;
}

export async function listWorkflows(database: Database, ownerUserId: string) {
  return database
    .select()
    .from(workflow)
    .where(eq(workflow.ownerUserId, ownerUserId))
    .orderBy(desc(workflow.createdAt));
}

export async function getWorkflow(
  database: Database,
  workflowId: string,
  ownerUserId: string,
) {
  const [row] = await database
    .select()
    .from(workflow)
    .where(
      and(eq(workflow.id, workflowId), eq(workflow.ownerUserId, ownerUserId)),
    )
    .limit(1);
  if (!row) throw new WorkflowNotFoundError(workflowId);
  return row;
}

export async function createWorkflow(
  database: Database,
  input: CreateWorkflowInput,
) {
  const id = crypto.randomUUID();
  const now = new Date();
  await database.insert(workflow).values({
    id,
    ownerUserId: input.ownerUserId,
    name: input.name,
    description: input.description ?? null,
    currentRevision: 0,
    status: "active",
    createdAt: now,
    updatedAt: now,
  });
  return { id, name: input.name, description: input.description ?? null };
}

function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; cause?: unknown };
  if (record.code === "23505") return true;
  if (record.cause && typeof record.cause === "object") {
    return (record.cause as { code?: unknown }).code === "23505";
  }
  return false;
}

export async function saveWorkflowRevision(
  database: Database,
  input: SaveWorkflowRevisionInput,
): Promise<WorkflowRevisionResult> {
  const validation = validateGraph(input.graph);
  if (!validation.ok) {
    throw new WorkflowGraphInvalidError(validation.errors);
  }

  try {
    return await database.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(workflow)
        .where(
          and(
            eq(workflow.id, input.workflowId),
            eq(workflow.ownerUserId, input.ownerUserId),
          ),
        )
        .limit(1);
      if (!row) throw new WorkflowNotFoundError(input.workflowId);
      if (row.currentRevision !== input.expectedRevision) {
        throw new WorkflowRevisionConflictError(
          input.expectedRevision,
          row.currentRevision,
        );
      }

      const revision = row.currentRevision + 1;
      const versionId = crypto.randomUUID();
      await tx.insert(workflowRevision).values({
        id: versionId,
        workflowId: input.workflowId,
        version: revision,
        graph: JSON.stringify(input.graph),
        createdBy: input.ownerUserId,
      });
      await tx
        .update(workflow)
        .set({ currentRevision: revision, updatedAt: new Date() })
        .where(
          and(
            eq(workflow.id, input.workflowId),
            eq(workflow.ownerUserId, input.ownerUserId),
          ),
        );

      return { versionId, revision };
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      throw new WorkflowRevisionConflictError(
        input.expectedRevision,
        input.expectedRevision + 1,
      );
    }
    throw error;
  }
}

export async function listWorkflowVersions(
  database: Database,
  workflowId: string,
  ownerUserId: string,
) {
  await getWorkflow(database, workflowId, ownerUserId);
  return database
    .select()
    .from(workflowRevision)
    .where(eq(workflowRevision.workflowId, workflowId))
    .orderBy(desc(workflowRevision.version));
}

export async function restoreWorkflowVersion(
  database: Database,
  input: RestoreWorkflowVersionInput,
): Promise<RestoreWorkflowVersionResult> {
  return database.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(workflow)
      .where(
        and(
          eq(workflow.id, input.workflowId),
          eq(workflow.ownerUserId, input.ownerUserId),
        ),
      )
      .limit(1);
    if (!row) throw new WorkflowNotFoundError(input.workflowId);

    const [revision] = await tx
      .select()
      .from(workflowRevision)
      .where(
        and(
          eq(workflowRevision.workflowId, input.workflowId),
          eq(workflowRevision.version, input.version),
        ),
      )
      .limit(1);
    if (!revision) {
      throw new WorkflowVersionNotFoundError(input.workflowId, input.version);
    }

    const restoredRevision = row.currentRevision + 1;
    const versionId = crypto.randomUUID();
    await tx.insert(workflowRevision).values({
      id: versionId,
      workflowId: input.workflowId,
      version: restoredRevision,
      graph: revision.graph,
      createdBy: input.ownerUserId,
    });
    await tx
      .update(workflow)
      .set({ currentRevision: restoredRevision, updatedAt: new Date() })
      .where(
        and(
          eq(workflow.id, input.workflowId),
          eq(workflow.ownerUserId, input.ownerUserId),
        ),
      );

    return {
      graph: JSON.parse(revision.graph) as WorkflowGraph,
      versionId,
      revision: restoredRevision,
    };
  });
}

export async function deleteWorkflowVersion(
  database: Database,
  input: { workflowId: string; ownerUserId: string; version: number },
) {
  return database.transaction(async (tx) => {
    const [row] = await tx
      .select()
      .from(workflow)
      .where(
        and(
          eq(workflow.id, input.workflowId),
          eq(workflow.ownerUserId, input.ownerUserId),
        ),
      )
      .limit(1);
    if (!row) throw new WorkflowNotFoundError(input.workflowId);
    if (row.currentRevision === input.version) {
      throw new WorkflowVersionInUseError(input.version);
    }

    const [revision] = await tx
      .select()
      .from(workflowRevision)
      .where(
        and(
          eq(workflowRevision.workflowId, input.workflowId),
          eq(workflowRevision.version, input.version),
        ),
      )
      .limit(1);
    if (!revision) {
      throw new WorkflowVersionNotFoundError(input.workflowId, input.version);
    }

    await tx
      .delete(workflowRevision)
      .where(
        and(
          eq(workflowRevision.workflowId, input.workflowId),
          eq(workflowRevision.version, input.version),
        ),
      );
    return { success: true };
  });
}
