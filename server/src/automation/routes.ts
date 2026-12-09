import type { WorkflowGraph } from "@openbot/shared/workflows";
import { Hono, type MiddlewareHandler } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { z } from "zod";
import type { AppVariables } from "../auth/guards";
import type { Database } from "../db/client";
import { validateGraph } from "./graph";
import type { AutomationRuntime } from "./runtime";
import {
  createWorkflow,
  deleteWorkflowVersion,
  getWorkflow,
  listWorkflows,
  listWorkflowVersions,
  restoreWorkflowVersion,
  saveWorkflowRevision,
  WorkflowGraphInvalidError,
  WorkflowNotFoundError,
  WorkflowRevisionConflictError,
  WorkflowVersionInUseError,
  WorkflowVersionNotFoundError,
} from "./store";

const graphNodeSchema = z.object({
  id: z.string().min(1),
  kind: z.string().min(1),
  config: z.record(z.string(), z.unknown()).optional().default({}),
  outputSchema: z.record(z.string(), z.unknown()).optional().default({}),
});

const graphEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  branch: z.string().optional(),
});

const graphSchema = z.object({
  nodes: z.array(graphNodeSchema),
  edges: z.array(graphEdgeSchema),
});

function parsePositiveVersionParam(raw: string): number | null {
  if (!/^\d+$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
}

const createWorkflowSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2_000).optional(),
});

const saveRevisionSchema = z.object({
  workflowId: z.string().trim().min(1).optional(),
  expectedRevision: z.number().int().min(0),
  graph: graphSchema,
});

const validateSchema = z.object({
  graph: graphSchema,
});

const startRunSchema = z.object({
  idempotencyKey: z.string().trim().min(1).max(200),
  input: z.record(z.string(), z.unknown()).optional().default({}),
  version: z.number().int().min(1).optional(),
});

const controlRunSchema = z.object({
  action: z.enum([
    "cancel",
    "retry",
    "reconcile",
    "resume",
    "pause",
    "continue",
  ]),
  stepId: z.string().min(1).optional(),
});

export interface AutomationRouteDeps {
  database: Database;
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>;
  runtime?: AutomationRuntime;
}

function statusFor(error: unknown): ContentfulStatusCode {
  if (error instanceof WorkflowNotFoundError) return 404;
  if (error instanceof WorkflowVersionNotFoundError) return 404;
  if (error instanceof WorkflowRevisionConflictError) return 409;
  if (error instanceof WorkflowVersionInUseError) return 409;
  if (error instanceof WorkflowGraphInvalidError) return 400;
  return 500;
}

export function createAutomationRoutes(deps: AutomationRouteDeps) {
  const { database, requireUser, runtime } = deps;
  const routes = new Hono<{ Variables: AppVariables }>();

  routes.use("*", requireUser);

  routes.get("/workflows", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);
    const workflows = await listWorkflows(database, actor.id);
    return context.json({ workflows });
  });

  routes.post("/workflows", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);

    const body = await context.req.json().catch(() => null);
    const parsed = createWorkflowSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        { error: "A workflow needs a name.", details: parsed.error.issues },
        400,
      );
    }

    const created = await createWorkflow(database, {
      ownerUserId: actor.id,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
    });
    return context.json(created, 201);
  });

  routes.get("/workflows/:workflowId", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);

    try {
      const row = await getWorkflow(
        database,
        context.req.param("workflowId"),
        actor.id,
      );
      return context.json({ workflow: row });
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        statusFor(error),
      );
    }
  });

  routes.get("/workflows/:workflowId/revisions", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);

    try {
      const versions = await listWorkflowVersions(
        database,
        context.req.param("workflowId"),
        actor.id,
      );
      return context.json({ versions });
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        statusFor(error),
      );
    }
  });

  routes.post("/workflows/:workflowId/revisions", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);

    const body = await context.req.json().catch(() => null);
    const parsed = saveRevisionSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        {
          error: "The revision could not be read.",
          details: parsed.error.issues,
        },
        400,
      );
    }

    const workflowId = context.req.param("workflowId");
    if (
      parsed.data.workflowId !== undefined &&
      parsed.data.workflowId !== workflowId
    ) {
      return context.json(
        {
          error:
            "The workflow in the body and the workflow in the path differ.",
        },
        400,
      );
    }

    try {
      const result = await saveWorkflowRevision(database, {
        workflowId,
        ownerUserId: actor.id,
        expectedRevision: parsed.data.expectedRevision,
        graph: parsed.data.graph as unknown as WorkflowGraph,
      });
      return context.json(result, 201);
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        statusFor(error),
      );
    }
  });

  routes.post(
    "/workflows/:workflowId/revisions/:version/restore",
    async (context) => {
      const actor = context.var.actor;
      if (!actor) return context.json({ error: "Unauthorized" }, 401);

      const version = parsePositiveVersionParam(context.req.param("version"));
      if (version === null) {
        return context.json({ error: "The version is not a number." }, 400);
      }

      try {
        const result = await restoreWorkflowVersion(database, {
          workflowId: context.req.param("workflowId"),
          ownerUserId: actor.id,
          version,
        });
        return context.json(result);
      } catch (error) {
        return context.json(
          { error: (error as Error).message },
          statusFor(error),
        );
      }
    },
  );

  routes.post(
    "/workflows/:workflowId/revisions/:version/delete",
    async (context) => {
      const actor = context.var.actor;
      if (!actor) return context.json({ error: "Unauthorized" }, 401);

      const version = parsePositiveVersionParam(context.req.param("version"));
      if (version === null) {
        return context.json({ error: "The version is not a number." }, 400);
      }

      try {
        const result = await deleteWorkflowVersion(database, {
          workflowId: context.req.param("workflowId"),
          ownerUserId: actor.id,
          version,
        });
        return context.json(result);
      } catch (error) {
        return context.json(
          { error: (error as Error).message },
          statusFor(error),
        );
      }
    },
  );

  routes.post("/workflows/:workflowId/run", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);
    if (!runtime) {
      return context.json(
        { error: "Workflow execution is not configured." },
        503,
      );
    }

    const body = await context.req.json().catch(() => null);
    const parsed = startRunSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        {
          error: "A run requires an idempotency key.",
          details: parsed.error.issues,
        },
        400,
      );
    }

    const workflowId = context.req.param("workflowId");
    try {
      const row = await getWorkflow(database, workflowId, actor.id);
      const versionId = parsed.data.version ?? row.currentRevision;
      if (versionId < 1) {
        return context.json(
          { error: "Save a workflow revision before running it." },
          400,
        );
      }
      const started = await runtime.executor.startWorkflow({
        workflowId,
        versionId,
        input: parsed.data.input,
        idempotencyKey: parsed.data.idempotencyKey,
      });
      return context.json({ runId: started.runId, workflowId, versionId }, 202);
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        statusFor(error),
      );
    }
  });

  routes.get("/workflows/:workflowId/runs/:runId", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);
    if (!runtime) {
      return context.json(
        { error: "Workflow execution is not configured." },
        503,
      );
    }

    const workflowId = context.req.param("workflowId");
    const runId = context.req.param("runId");
    try {
      await getWorkflow(database, workflowId, actor.id);
      const run = await runtime.store.getRun(runId);
      if (!run || run.workflowId !== workflowId) {
        return context.json({ error: "Workflow run was not found." }, 404);
      }
      const view = await runtime.projector.projectWorkflowRun(runId);
      return context.json({ run: view });
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        statusFor(error),
      );
    }
  });

  routes.post("/workflows/:workflowId/runs/:runId/control", async (context) => {
    const actor = context.var.actor;
    if (!actor) return context.json({ error: "Unauthorized" }, 401);
    if (!runtime) {
      return context.json(
        { error: "Workflow execution is not configured." },
        503,
      );
    }

    const body = await context.req.json().catch(() => null);
    const parsed = controlRunSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        {
          error: "The control action could not be read.",
          details: parsed.error.issues,
        },
        400,
      );
    }

    const workflowId = context.req.param("workflowId");
    const runId = context.req.param("runId");
    try {
      await getWorkflow(database, workflowId, actor.id);
      const run = await runtime.store.getRun(runId);
      if (!run || run.workflowId !== workflowId) {
        return context.json({ error: "Workflow run was not found." }, 404);
      }
      const result = await runtime.executor.controlWorkflow({
        runId,
        stepId: parsed.data.stepId,
        action: parsed.data.action,
      });
      return context.json(result, result.accepted ? 200 : 409);
    } catch (error) {
      return context.json(
        { error: (error as Error).message },
        statusFor(error),
      );
    }
  });

  routes.post("/validate", async (context) => {
    const body = await context.req.json().catch(() => null);
    const parsed = validateSchema.safeParse(body);
    if (!parsed.success) {
      return context.json(
        { error: "The graph could not be read.", details: parsed.error.issues },
        400,
      );
    }

    const result = validateGraph(parsed.data.graph as unknown as WorkflowGraph);
    return context.json(result, result.ok ? 200 : 400);
  });

  return routes;
}
