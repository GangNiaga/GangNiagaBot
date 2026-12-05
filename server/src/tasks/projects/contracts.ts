/*
 * Shapes for project and project-scoped task management. Dates are ISO strings, as JSON carries
 * them. Every entity is owned by one person; another person's entity is the same as none.
 */

export type ProjectStatus = "open" | "archived";
export type TaskStatus = "open" | "completed";

/** One project, owned by one person. */
export type Project = {
  id: string;
  ownerUserId: string;
  title: string;
  description: string | null;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
};

/** One task inside a project. */
export type Task = {
  id: string;
  projectId: string;
  ownerUserId: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  createdAt: string;
  updatedAt: string;
};

/** A message scoped to a project, optionally to one of its tasks. */
export type Message = {
  id: string;
  projectId: string;
  taskId: string | null;
  ownerUserId: string;
  content: string;
  createdAt: string;
};

/** An attachment scoped to a project, optionally to one of its tasks. */
export type Attachment = {
  id: string;
  projectId: string;
  taskId: string | null;
  ownerUserId: string;
  name: string;
  mimeType: string | null;
  size: number | null;
  url: string | null;
  createdAt: string;
};

/** POST /api/projects body. */
export type CreateProjectInput = {
  title: string;
  description?: string | null;
  /** Idempotency key: repeat calls with the same key return the existing project. */
  idempotencyKey?: string;
};

/** PATCH /api/projects/:id body. */
export type UpdateProjectInput = {
  title?: string;
  description?: string | null;
  status?: ProjectStatus;
};

/** POST /api/projects/:projectId/tasks body. */
export type CreateTaskInput = {
  title: string;
  description?: string | null;
  status?: TaskStatus;
  /** Idempotency key: repeat calls with the same key return the existing task. */
  idempotencyKey?: string;
};

/** PATCH /api/projects/:projectId/tasks/:taskId body. */
export type UpdateTaskInput = {
  title?: string;
  description?: string | null;
  status?: TaskStatus;
};

/** POST /api/projects/:projectId/messages body. */
export type CreateMessageInput = {
  taskId?: string | null;
  content: string;
  /** Server-only: concurrent writes to the same logical record keep the first row. */
  internalDedupeKey?: string;
};

/** POST /api/projects/:projectId/attachments body. */
export type CreateAttachmentInput = {
  taskId?: string | null;
  name: string;
  mimeType?: string | null;
  size?: number | null;
  url?: string | null;
};

/** GET /api/projects response. */
export type ProjectsResponse = { projects: Project[] };

/** GET /api/projects/:id response. */
export type ProjectResponse = { project: Project };

/** GET /api/projects/:projectId/tasks response. */
export type TasksResponse = { tasks: Task[] };

/** GET /api/projects/:projectId/tasks/:taskId response. */
export type TaskResponse = { task: Task };

/** GET /api/projects/:projectId/messages response. */
export type MessagesResponse = { messages: Message[] };

/** GET /api/projects/:projectId/attachments response. */
export type AttachmentsResponse = { attachments: Attachment[] };

/** The project store, as routes call it. */
export type ProjectStore = ReturnType<
  typeof import("./store").createProjectStore
>;

/** A request about a project or task that its state or ownership refuses. */
export class ProjectNotFoundError extends Error {
  constructor(resource = "project") {
    super(`Couldn't find that ${resource}.`);
    this.name = "ProjectNotFoundError";
  }
}

/** A request refused because the caller does not own the project or task. */
export class ProjectOwnershipError extends Error {
  constructor() {
    super("This project or task belongs to somebody else.");
    this.name = "ProjectOwnershipError";
  }
}

/** A request refused because it would duplicate an existing idempotent creation. */
export class ProjectConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectConflictError";
  }
}

/** Input failed validation. */
export class ProjectValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProjectValidationError";
  }
}
