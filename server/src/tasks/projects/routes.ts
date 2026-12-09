import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import type { AppVariables } from "../../auth/guards";
import type {
  Attachment,
  AttachmentsResponse,
  Message,
  MessagesResponse,
  ProjectResponse,
  ProjectStore,
  ProjectsResponse,
  TaskResponse,
  TasksResponse,
} from "./contracts";
import {
  ProjectConflictError,
  ProjectNotFoundError,
  ProjectValidationError,
} from "./contracts";
import { hasCeoEnvelopePrefix } from "./ceo-mandate";

const createProjectBodySchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).optional().nullable(),
  idempotencyKey: z.string().trim().min(1).optional(),
});

const updateProjectBodySchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
  status: z.enum(["open", "archived"]).optional(),
});

const createTaskBodySchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(1000).optional().nullable(),
  status: z.enum(["open", "completed"]).optional(),
  idempotencyKey: z.string().trim().min(1).optional(),
});

const updateTaskBodySchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  description: z.string().trim().max(1000).optional().nullable(),
  status: z.enum(["open", "completed"]).optional(),
});

const createMessageBodySchema = z.object({
  taskId: z.string().trim().min(1).optional().nullable(),
  content: z.string().trim().min(1).max(5000),
});

const createAttachmentBodySchema = z.object({
  taskId: z.string().trim().min(1).optional().nullable(),
  name: z.string().trim().min(1).max(255),
  mimeType: z.string().trim().max(100).optional().nullable(),
  size: z.number().int().nonnegative().optional().nullable(),
  url: z.string().trim().max(2000).optional().nullable(),
});

const paramIdSchema = z.string().min(1);

function parseId(value: string | undefined, param: string): string {
  const parsed = paramIdSchema.safeParse(value);
  if (!parsed.success) throw new ProjectValidationError(`Invalid ${param}.`);
  return parsed.data;
}

type MessageResponse = { message: Message };
type AttachmentResponse = { attachment: Attachment };

export function createProjectRoutes(
  store: ProjectStore,
  requireUser: MiddlewareHandler<{ Variables: AppVariables }>,
) {
  const routes = new Hono<{ Variables: AppVariables }>();
  routes.use("*", requireUser, bodyLimit({ maxSize: 8_192 }));

  routes.onError((error, context) => {
    if (error instanceof ProjectNotFoundError)
      return context.json({ error: error.message }, 404);
    if (error instanceof ProjectConflictError)
      return context.json({ error: error.message }, 409);
    if (error instanceof ProjectValidationError)
      return context.json({ error: error.message }, 400);
    console.error(
      JSON.stringify({
        type: "projects-route-error",
        error: error instanceof Error ? error.name : "UnknownError",
        context: { route: context.req.path },
        timestamp: new Date().toISOString(),
      }),
    );
    return context.json(
      { error: "Couldn't complete your request. Try again." },
      503,
    );
  });

  /* ------------------------------------------------------------------ */
  /* Projects                                                           */
  /* ------------------------------------------------------------------ */

  routes.get("/", async (context) =>
    context.json<ProjectsResponse>({
      projects: await store.listProjects(context.var.actor.id),
    }),
  );

  routes.post("/", async (context) => {
    const raw = await context.req.json().catch(() => null);
    const parsed = createProjectBodySchema.safeParse(raw);
    if (!parsed.success)
      return context.json(
        { error: "Invalid project payload.", details: parsed.error.issues },
        400,
      );
    return context.json<ProjectResponse>({
      project: await store.createProject(context.var.actor.id, parsed.data),
    });
  });

  routes.get("/:id", async (context) =>
    context.json<ProjectResponse>({
      project: await store.getProject(
        context.var.actor.id,
        parseId(context.req.param("id"), "project"),
      ),
    }),
  );

  routes.patch("/:id", async (context) => {
    const id = parseId(context.req.param("id"), "project");
    await store.getProject(context.var.actor.id, id);
    const raw = await context.req.json().catch(() => null);
    const parsed = updateProjectBodySchema.safeParse(raw);
    if (!parsed.success)
      return context.json(
        {
          error: "Invalid project update payload.",
          details: parsed.error.issues,
        },
        400,
      );
    return context.json<ProjectResponse>({
      project: await store.updateProject(context.var.actor.id, id, parsed.data),
    });
  });

  /* ------------------------------------------------------------------ */
  /* Tasks                                                              */
  /* ------------------------------------------------------------------ */

  routes.get("/:projectId/tasks", async (context) =>
    context.json<TasksResponse>({
      tasks: await store.listTasks(
        context.var.actor.id,
        parseId(context.req.param("projectId"), "project"),
      ),
    }),
  );

  routes.post("/:projectId/tasks", async (context) => {
    const projectId = parseId(context.req.param("projectId"), "project");
    await store.getProject(context.var.actor.id, projectId);
    const raw = await context.req.json().catch(() => null);
    const parsed = createTaskBodySchema.safeParse(raw);
    if (!parsed.success)
      return context.json(
        { error: "Invalid task payload.", details: parsed.error.issues },
        400,
      );
    return context.json<TaskResponse>({
      task: await store.createTask(
        context.var.actor.id,
        projectId,
        parsed.data,
      ),
    });
  });

  routes.get("/:projectId/tasks/:taskId", async (context) =>
    context.json<TaskResponse>({
      task: await store.getTask(
        context.var.actor.id,
        parseId(context.req.param("projectId"), "project"),
        parseId(context.req.param("taskId"), "task"),
      ),
    }),
  );

  routes.patch("/:projectId/tasks/:taskId", async (context) => {
    const projectId = parseId(context.req.param("projectId"), "project");
    const taskId = parseId(context.req.param("taskId"), "task");
    await store.getTask(context.var.actor.id, projectId, taskId);
    const raw = await context.req.json().catch(() => null);
    const parsed = updateTaskBodySchema.safeParse(raw);
    if (!parsed.success)
      return context.json(
        { error: "Invalid task update payload.", details: parsed.error.issues },
        400,
      );
    return context.json<TaskResponse>({
      task: await store.updateTask(
        context.var.actor.id,
        projectId,
        taskId,
        parsed.data,
      ),
    });
  });

  /* ------------------------------------------------------------------ */
  /* Messages                                                           */
  /* ------------------------------------------------------------------ */

  routes.get("/:projectId/messages", async (context) =>
    context.json<MessagesResponse>({
      messages: await store.listMessages(
        context.var.actor.id,
        parseId(context.req.param("projectId"), "project"),
        undefined,
      ),
    }),
  );

  routes.post("/:projectId/messages", async (context) => {
    const projectId = parseId(context.req.param("projectId"), "project");
    await store.getProject(context.var.actor.id, projectId);
    const raw = await context.req.json().catch(() => null);
    const parsed = createMessageBodySchema.safeParse(raw);
    if (!parsed.success)
      return context.json(
        { error: "Invalid message payload.", details: parsed.error.issues },
        400,
      );
    if (hasCeoEnvelopePrefix(parsed.data.content))
      return context.json(
        { error: "Reserved governance message prefix is not allowed." },
        400,
      );
    return context.json<MessageResponse>({
      message: await store.createMessage(
        context.var.actor.id,
        projectId,
        parsed.data,
      ),
    });
  });

  routes.get("/:projectId/tasks/:taskId/messages", async (context) =>
    context.json<MessagesResponse>({
      messages: await store.listMessages(
        context.var.actor.id,
        parseId(context.req.param("projectId"), "project"),
        context.req.param("taskId"),
      ),
    }),
  );

  routes.post("/:projectId/tasks/:taskId/messages", async (context) => {
    const projectId = parseId(context.req.param("projectId"), "project");
    const taskId = parseId(context.req.param("taskId"), "task");
    await store.getTask(context.var.actor.id, projectId, taskId);
    const raw = await context.req.json().catch(() => null);
    const parsed = createMessageBodySchema.safeParse(raw);
    if (!parsed.success)
      return context.json(
        { error: "Invalid message payload.", details: parsed.error.issues },
        400,
      );
    if (hasCeoEnvelopePrefix(parsed.data.content))
      return context.json(
        { error: "Reserved governance message prefix is not allowed." },
        400,
      );
    return context.json<MessageResponse>({
      message: await store.createMessage(context.var.actor.id, projectId, {
        ...parsed.data,
        taskId,
      }),
    });
  });

  /* ------------------------------------------------------------------ */
  /* Attachments                                                        */
  /* ------------------------------------------------------------------ */

  routes.get("/:projectId/attachments", async (context) =>
    context.json<AttachmentsResponse>({
      attachments: await store.listAttachments(
        context.var.actor.id,
        parseId(context.req.param("projectId"), "project"),
        undefined,
      ),
    }),
  );

  routes.post("/:projectId/attachments", async (context) => {
    const projectId = parseId(context.req.param("projectId"), "project");
    await store.getProject(context.var.actor.id, projectId);
    const raw = await context.req.json().catch(() => null);
    const parsed = createAttachmentBodySchema.safeParse(raw);
    if (!parsed.success)
      return context.json(
        { error: "Invalid attachment payload.", details: parsed.error.issues },
        400,
      );
    return context.json<AttachmentResponse>({
      attachment: await store.createAttachment(
        context.var.actor.id,
        projectId,
        parsed.data,
      ),
    });
  });

  routes.get("/:projectId/tasks/:taskId/attachments", async (context) =>
    context.json<AttachmentsResponse>({
      attachments: await store.listAttachments(
        context.var.actor.id,
        parseId(context.req.param("projectId"), "project"),
        context.req.param("taskId"),
      ),
    }),
  );

  routes.post("/:projectId/tasks/:taskId/attachments", async (context) => {
    const projectId = parseId(context.req.param("projectId"), "project");
    const taskId = parseId(context.req.param("taskId"), "task");
    await store.getTask(context.var.actor.id, projectId, taskId);
    const raw = await context.req.json().catch(() => null);
    const parsed = createAttachmentBodySchema.safeParse(raw);
    if (!parsed.success)
      return context.json(
        { error: "Invalid attachment payload.", details: parsed.error.issues },
        400,
      );
    return context.json<AttachmentResponse>({
      attachment: await store.createAttachment(
        context.var.actor.id,
        projectId,
        { ...parsed.data, taskId },
      ),
    });
  });

  return routes;
}
