import { randomUUID } from "node:crypto";
import { type SQL, sql } from "drizzle-orm";
import type { Database } from "../../db/client";
import {
  type Attachment,
  type CreateAttachmentInput,
  type CreateMessageInput,
  type CreateProjectInput,
  type CreateTaskInput,
  type Message,
  type Project,
  ProjectConflictError,
  ProjectNotFoundError,
  ProjectValidationError,
  type Task,
  type UpdateProjectInput,
  type UpdateTaskInput,
} from "./contracts";

const PROJECTS = "projects";
const PROJECT_TASKS = "project_tasks";
const PROJECT_MESSAGES = "project_messages";
const PROJECT_ATTACHMENTS = "project_attachments";

type ProjectRow = {
  id: string;
  owner_user_id: string;
  title: string;
  description: string | null;
  status: string;
  created_at: Date | string;
  updated_at: Date | string;
};

type TaskRow = {
  id: string;
  project_id: string;
  owner_user_id: string;
  title: string;
  description: string | null;
  status: string;
  created_at: Date | string;
  updated_at: Date | string;
};

type MessageRow = {
  id: string;
  project_id: string;
  task_id: string | null;
  owner_user_id: string;
  content: string;
  created_at: Date | string;
};

type AttachmentRow = {
  id: string;
  project_id: string;
  task_id: string | null;
  owner_user_id: string;
  name: string;
  mime_type: string | null;
  size: number | null;
  url: string | null;
  created_at: Date | string;
};

const asISO = (value: Date | string): string =>
  value instanceof Date ? value.toISOString() : String(value);

/*
 * Raw SQL execution helper. The `Database` type erases the type parameter on
 * `execute`, so each call is cast to the row shape it claims. Table names use
 * `sql.identifier` (properly quoted identifiers) rather than `sql.raw`, and
 * timestamps are passed as ISO strings to avoid driver-level date coercion.
 */
const initializedProjectDbs = new WeakMap<object, Promise<void>>();

async function ensureProjectsSchema(database: Database): Promise<void> {
  let pending = initializedProjectDbs.get(database);
  if (!pending) {
    pending = (async () => {
      await database.execute(sql`
        CREATE TABLE IF NOT EXISTS "projects" (
          "id" text PRIMARY KEY NOT NULL,
          "owner_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "title" text NOT NULL,
          "description" text,
          "idempotency_key" text,
          "status" text NOT NULL DEFAULT 'open',
          "created_at" timestamptz NOT NULL DEFAULT now(),
          "updated_at" timestamptz NOT NULL DEFAULT now()
        )
      `);
      await database.execute(sql`
        ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "idempotency_key" text
      `);
      await database.execute(sql`
        ALTER TABLE "projects" ADD COLUMN IF NOT EXISTS "status" text NOT NULL DEFAULT 'open'
      `);
      await database.execute(sql`
        CREATE INDEX IF NOT EXISTS "projects_owner_idx" ON "projects" ("owner_user_id")
      `);
      await database.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS "projects_idempotency_key_idx"
        ON "projects" ("owner_user_id", "idempotency_key")
      `);
      await database.execute(sql`
        CREATE TABLE IF NOT EXISTS "project_tasks" (
          "id" text PRIMARY KEY NOT NULL,
          "project_id" text NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
          "owner_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "title" text NOT NULL,
          "description" text,
          "status" text NOT NULL DEFAULT 'open',
          "idempotency_key" text,
          "created_at" timestamptz NOT NULL DEFAULT now(),
          "updated_at" timestamptz NOT NULL DEFAULT now()
        )
      `);
      await database.execute(sql`
        CREATE INDEX IF NOT EXISTS "project_tasks_project_idx" ON "project_tasks" ("project_id")
      `);
      await database.execute(sql`
        CREATE INDEX IF NOT EXISTS "project_tasks_owner_idx" ON "project_tasks" ("owner_user_id")
      `);
      await database.execute(sql`
        CREATE UNIQUE INDEX IF NOT EXISTS "project_tasks_idempotency_key_idx"
        ON "project_tasks" ("owner_user_id", "idempotency_key")
      `);
      await database.execute(sql`
        CREATE TABLE IF NOT EXISTS "project_messages" (
          "id" text PRIMARY KEY NOT NULL,
          "project_id" text NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
          "task_id" text REFERENCES "project_tasks"("id") ON DELETE CASCADE,
          "owner_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "content" text NOT NULL,
          "created_at" timestamptz NOT NULL DEFAULT now()
        )
      `);
      await database.execute(sql`
        CREATE INDEX IF NOT EXISTS "project_messages_project_idx" ON "project_messages" ("project_id")
      `);
      await database.execute(sql`
        CREATE INDEX IF NOT EXISTS "project_messages_task_idx" ON "project_messages" ("task_id")
      `);
      await database.execute(sql`
        CREATE INDEX IF NOT EXISTS "project_messages_owner_idx" ON "project_messages" ("owner_user_id")
      `);
      await database.execute(sql`
        CREATE TABLE IF NOT EXISTS "project_attachments" (
          "id" text PRIMARY KEY NOT NULL,
          "project_id" text NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
          "task_id" text REFERENCES "project_tasks"("id") ON DELETE CASCADE,
          "owner_user_id" text NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
          "name" text NOT NULL,
          "mime_type" text,
          "size" integer,
          "url" text,
          "created_at" timestamptz NOT NULL DEFAULT now()
        )
      `);
      await database.execute(sql`
        CREATE INDEX IF NOT EXISTS "project_attachments_project_idx" ON "project_attachments" ("project_id")
      `);
      await database.execute(sql`
        CREATE INDEX IF NOT EXISTS "project_attachments_task_idx" ON "project_attachments" ("task_id")
      `);
      await database.execute(sql`
        CREATE INDEX IF NOT EXISTS "project_attachments_owner_idx" ON "project_attachments" ("owner_user_id")
      `);
    })();
    initializedProjectDbs.set(database, pending);
  }
  await pending;
}

const run = async <T>(database: Database, query: SQL): Promise<T[]> => {
  await ensureProjectsSchema(database);
  return database.execute(query) as unknown as Promise<T[]>;
};

const projectOf = (row: ProjectRow): Project => ({
  id: row.id,
  ownerUserId: row.owner_user_id,
  title: row.title,
  description: row.description,
  status: row.status as "open" | "archived",
  createdAt: asISO(row.created_at),
  updatedAt: asISO(row.updated_at),
});

const taskOf = (row: TaskRow): Task => ({
  id: row.id,
  projectId: row.project_id,
  ownerUserId: row.owner_user_id,
  title: row.title,
  description: row.description,
  status: row.status as "open" | "completed",
  createdAt: asISO(row.created_at),
  updatedAt: asISO(row.updated_at),
});

const messageOf = (row: MessageRow): Message => ({
  id: row.id,
  projectId: row.project_id,
  taskId: row.task_id,
  ownerUserId: row.owner_user_id,
  content: row.content,
  createdAt: asISO(row.created_at),
});

const attachmentOf = (row: AttachmentRow): Attachment => ({
  id: row.id,
  projectId: row.project_id,
  taskId: row.task_id,
  ownerUserId: row.owner_user_id,
  name: row.name,
  mimeType: row.mime_type,
  size: row.size,
  url: row.url,
  createdAt: asISO(row.created_at),
});

/** Require that the actor owns the row, otherwise the row is the same as none. */
const owned = (owner: string) => sql`owner_user_id = ${owner}`;

/** Find one project by id and owner, or throw. */
async function findProject(
  database: Database,
  owner: string,
  id: string,
): Promise<ProjectRow> {
  const [row] = await run<ProjectRow>(
    database,
    sql`
    SELECT id, owner_user_id, title, description, status, created_at, updated_at
    FROM ${sql.identifier(PROJECTS)}
    WHERE ${owned(owner)} AND id = ${id}
    LIMIT 1
  `,
  );
  if (!row) throw new ProjectNotFoundError();
  return row;
}

/** Find one task by id and owner, or throw. */
async function findTask(
  database: Database,
  owner: string,
  projectId: string,
  taskId: string,
): Promise<TaskRow> {
  const [row] = await run<TaskRow>(
    database,
    sql`
    SELECT id, project_id, owner_user_id, title, description, status, created_at, updated_at
    FROM ${sql.identifier(PROJECT_TASKS)}
    WHERE ${owned(owner)} AND project_id = ${projectId} AND id = ${taskId}
    LIMIT 1
  `,
  );
  if (!row) throw new ProjectNotFoundError("task");
  return row;
}

export type ProjectStore = ReturnType<typeof createProjectStore>;

export function createProjectStore(
  database: Database,
  options: { now?: () => Date } = {},
) {
  const now = options.now ?? (() => new Date());

  /*
   * Create a project. When an idempotency key is given, a repeat call returns the
   * existing project instead of inserting a duplicate. The unique index on
   * (owner_user_id, idempotency_key) is the backstop against a race.
   */
  async function createProject(
    owner: string,
    input: CreateProjectInput,
  ): Promise<Project> {
    if (input.idempotencyKey) {
      const existing = await run<ProjectRow>(
        database,
        sql`
        SELECT id, owner_user_id, title, description, status, created_at, updated_at
        FROM ${sql.identifier(PROJECTS)}
        WHERE owner_user_id = ${owner} AND idempotency_key = ${input.idempotencyKey}
        ORDER BY created_at DESC
        LIMIT 1
      `,
      );
      if (existing.length > 0) return projectOf(existing[0]);
    }

    const id = randomUUID();
    const at = now();
    try {
      await run<never>(
        database,
        sql`
        INSERT INTO ${sql.identifier(PROJECTS)}
          (id, owner_user_id, title, description, idempotency_key, created_at, updated_at)
        VALUES (${id}, ${owner}, ${input.title}, ${input.description ?? null},
                ${input.idempotencyKey ?? null}, ${at.toISOString()}, ${at.toISOString()})
      `,
      );
    } catch {
      /*
       * A concurrent insert won the unique-key race. Return the one that exists.
       */
      const existing = await run<ProjectRow>(
        database,
        sql`
        SELECT id, owner_user_id, title, description, status, created_at, updated_at
        FROM ${sql.identifier(PROJECTS)}
        WHERE owner_user_id = ${owner} AND idempotency_key = ${input.idempotencyKey ?? null}
        ORDER BY created_at DESC
        LIMIT 1
      `,
      );
      if (existing.length > 0) return projectOf(existing[0]);
      throw new ProjectConflictError("The project could not be created.");
    }
    return {
      id,
      ownerUserId: owner,
      title: input.title,
      description: input.description ?? null,
      status: "open",
      createdAt: at.toISOString(),
      updatedAt: at.toISOString(),
    };
  }

  /** Get one project, only for its owner. */
  async function getProject(owner: string, id: string): Promise<Project> {
    return projectOf(await findProject(database, owner, id));
  }

  /** The owner's projects, newest first. */
  async function listProjects(owner: string): Promise<Project[]> {
    const rows = await run<ProjectRow>(
      database,
      sql`
      SELECT id, owner_user_id, title, description, status, created_at, updated_at
      FROM ${sql.identifier(PROJECTS)}
      WHERE ${owned(owner)}
      ORDER BY updated_at DESC, id DESC
    `,
    );
    return rows.map(projectOf);
  }

  /** Update one project, only for its owner. Unknown fields are left alone. */
  async function updateProject(
    owner: string,
    id: string,
    input: UpdateProjectInput,
  ): Promise<Project> {
    await findProject(database, owner, id);
    const sets: Array<SQL> = [];
    if (input.title !== undefined) sets.push(sql`title = ${input.title}`);
    if (input.description !== undefined)
      sets.push(sql`description = ${input.description}`);
    if (input.status !== undefined) sets.push(sql`status = ${input.status}`);
    sets.push(sql`updated_at = ${now().toISOString()}`);
    if (sets.length === 0)
      throw new ProjectValidationError("Nothing to update.");
    await run<never>(
      database,
      sql`
      UPDATE ${sql.identifier(PROJECTS)}
      SET ${sql.join(sets, sql`, `)}
      WHERE ${owned(owner)} AND id = ${id}
    `,
    );
    return projectOf(await findProject(database, owner, id));
  }

  /*
   * Create a task inside a project, only for the project's owner. Idempotency works
   * the same way as createProject.
   */
  async function createTask(
    owner: string,
    projectId: string,
    input: CreateTaskInput,
  ): Promise<Task> {
    // The project must exist and belong to the owner.
    await findProject(database, owner, projectId);

    if (input.idempotencyKey) {
      const existing = await run<TaskRow>(
        database,
        sql`
        SELECT id, project_id, owner_user_id, title, description, status, created_at, updated_at
        FROM ${sql.identifier(PROJECT_TASKS)}
        WHERE owner_user_id = ${owner} AND project_id = ${projectId} AND idempotency_key = ${input.idempotencyKey}
        ORDER BY created_at DESC
        LIMIT 1
      `,
      );
      if (existing.length > 0) return taskOf(existing[0]);
    }

    const id = randomUUID();
    const at = now();
    try {
      await run<never>(
        database,
        sql`
        INSERT INTO ${sql.identifier(PROJECT_TASKS)}
          (id, project_id, owner_user_id, title, description, status, idempotency_key, created_at, updated_at)
        VALUES (${id}, ${projectId}, ${owner}, ${input.title},
                ${input.description ?? null}, ${input.status ?? "open"},
                ${input.idempotencyKey ?? null}, ${at.toISOString()}, ${at.toISOString()})
      `,
      );
    } catch {
      const existing = await run<TaskRow>(
        database,
        sql`
        SELECT id, project_id, owner_user_id, title, description, status, created_at, updated_at
        FROM ${sql.identifier(PROJECT_TASKS)}
        WHERE owner_user_id = ${owner} AND project_id = ${projectId} AND idempotency_key = ${input.idempotencyKey ?? null}
        ORDER BY created_at DESC
        LIMIT 1
      `,
      );
      if (existing.length > 0) return taskOf(existing[0]);
      throw new ProjectConflictError("The task could not be created.");
    }
    return {
      id,
      projectId,
      ownerUserId: owner,
      title: input.title,
      description: input.description ?? null,
      status: input.status ?? "open",
      createdAt: at.toISOString(),
      updatedAt: at.toISOString(),
    };
  }

  /** Get one task, only for its owner's project. */
  async function getTask(
    owner: string,
    projectId: string,
    taskId: string,
  ): Promise<Task> {
    return taskOf(await findTask(database, owner, projectId, taskId));
  }

  /** The owner's tasks in a project, newest first. */
  async function listTasks(owner: string, projectId: string): Promise<Task[]> {
    await findProject(database, owner, projectId);
    const rows = await run<TaskRow>(
      database,
      sql`
      SELECT id, project_id, owner_user_id, title, description, status, created_at, updated_at
      FROM ${sql.identifier(PROJECT_TASKS)}
      WHERE owner_user_id = ${owner} AND project_id = ${projectId}
      ORDER BY updated_at DESC, id DESC
    `,
    );
    return rows.map(taskOf);
  }

  /** Update one task, only for its owner. */
  async function updateTask(
    owner: string,
    projectId: string,
    taskId: string,
    input: UpdateTaskInput,
  ): Promise<Task> {
    await findTask(database, owner, projectId, taskId);
    const sets: Array<SQL> = [];
    if (input.title !== undefined) sets.push(sql`title = ${input.title}`);
    if (input.description !== undefined)
      sets.push(sql`description = ${input.description}`);
    if (input.status !== undefined) sets.push(sql`status = ${input.status}`);
    sets.push(sql`updated_at = ${now().toISOString()}`);
    if (sets.length === 0)
      throw new ProjectValidationError("Nothing to update.");
    await run<never>(
      database,
      sql`
      UPDATE ${sql.identifier(PROJECT_TASKS)}
      SET ${sql.join(sets, sql`, `)}
      WHERE ${owned(owner)} AND project_id = ${projectId} AND id = ${taskId}
    `,
    );
    return taskOf(await findTask(database, owner, projectId, taskId));
  }

  /*
   * Create a message scoped to a project, optionally to one of its tasks, only for the
   * project's owner.
   */
  async function createMessage(
    owner: string,
    projectId: string,
    input: CreateMessageInput,
  ): Promise<Message> {
    await findProject(database, owner, projectId);
    if (input.taskId !== null && input.taskId !== undefined) {
      await findTask(database, owner, projectId, input.taskId);
    }
    const id = randomUUID();
    const at = now();
    await run<never>(
      database,
      sql`
      INSERT INTO ${sql.identifier(PROJECT_MESSAGES)}
        (id, project_id, task_id, owner_user_id, content, created_at)
      VALUES (${id}, ${projectId}, ${input.taskId ?? null}, ${owner},
              ${input.content}, ${at.toISOString()})
    `,
    );
    return {
      id,
      projectId,
      taskId: input.taskId ?? null,
      ownerUserId: owner,
      content: input.content,
      createdAt: at.toISOString(),
    };
  }

  /** The owner's messages in a project, optionally filtered to one task, newest first. */
  async function listMessages(
    owner: string,
    projectId: string,
    taskId?: string | null,
  ): Promise<Message[]> {
    await findProject(database, owner, projectId);
    if (taskId !== null && taskId !== undefined)
      await findTask(database, owner, projectId, taskId);
    const rows = await run<MessageRow>(
      database,
      sql`
      SELECT id, project_id, task_id, owner_user_id, content, created_at
      FROM ${sql.identifier(PROJECT_MESSAGES)}
      WHERE owner_user_id = ${owner} AND project_id = ${projectId}
        AND ${
          taskId === undefined
            ? sql`TRUE`
            : taskId === null
              ? sql`task_id IS NULL`
              : sql`task_id = ${taskId}`
        }
      ORDER BY created_at DESC, id DESC
    `,
    );
    return rows.map(messageOf);
  }

  /*
   * Create an attachment scoped to a project, optionally to one of its tasks, only for the
   * project's owner.
   */
  async function createAttachment(
    owner: string,
    projectId: string,
    input: CreateAttachmentInput,
  ): Promise<Attachment> {
    await findProject(database, owner, projectId);
    if (input.taskId !== null && input.taskId !== undefined) {
      await findTask(database, owner, projectId, input.taskId);
    }
    const id = randomUUID();
    const at = now();
    await run<never>(
      database,
      sql`
      INSERT INTO ${sql.identifier(PROJECT_ATTACHMENTS)}
        (id, project_id, task_id, owner_user_id, name, mime_type, size, url, created_at)
      VALUES (${id}, ${projectId}, ${input.taskId ?? null}, ${owner},
              ${input.name}, ${input.mimeType ?? null},
              ${input.size ?? null}, ${input.url ?? null}, ${at.toISOString()})
    `,
    );
    return {
      id,
      projectId,
      taskId: input.taskId ?? null,
      ownerUserId: owner,
      name: input.name,
      mimeType: input.mimeType ?? null,
      size: input.size ?? null,
      url: input.url ?? null,
      createdAt: at.toISOString(),
    };
  }

  /** The owner's attachments in a project, optionally filtered to one task, newest first. */
  async function listAttachments(
    owner: string,
    projectId: string,
    taskId?: string | null,
  ): Promise<Attachment[]> {
    await findProject(database, owner, projectId);
    if (taskId !== null && taskId !== undefined)
      await findTask(database, owner, projectId, taskId);
    const rows = await run<AttachmentRow>(
      database,
      sql`
      SELECT id, project_id, task_id, owner_user_id, name, mime_type, size, url, created_at
      FROM ${sql.identifier(PROJECT_ATTACHMENTS)}
      WHERE owner_user_id = ${owner} AND project_id = ${projectId}
        AND ${
          taskId === undefined
            ? sql`TRUE`
            : taskId === null
              ? sql`task_id IS NULL`
              : sql`task_id = ${taskId}`
        }
      ORDER BY created_at DESC, id DESC
    `,
    );
    return rows.map(attachmentOf);
  }

  return {
    createProject,
    getProject,
    listProjects,
    updateProject,
    createTask,
    getTask,
    listTasks,
    updateTask,
    createMessage,
    listMessages,
    createAttachment,
    listAttachments,
  };
}
