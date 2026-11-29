import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { MiddlewareHandler } from "hono";
import { Hono } from "hono";
import type { AppVariables } from "../src/auth/guards";
import { createDatabase } from "../src/db/client";
import { users } from "../src/db/schema/core";
import { createProjectRoutes } from "../src/tasks/projects/routes";
import { createProjectStore } from "../src/tasks/projects/store";
import { TEST_POOL, testDatabaseUrl } from "./support/database";

const database = createDatabase(testDatabaseUrl(), TEST_POOL);
const suite = randomUUID().slice(0, 8);
const people: string[] = [];

beforeAll(async () => {
  await database.execute(sql`
    CREATE TABLE IF NOT EXISTS projects (
      id text PRIMARY KEY,
      owner_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title text NOT NULL,
      description text,
      idempotency_key text,
      status text NOT NULL DEFAULT 'open',
      created_at timestamp with time zone NOT NULL DEFAULT now(),
      updated_at timestamp with time zone NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS projects_owner_idx ON projects(owner_user_id);
    CREATE UNIQUE INDEX IF NOT EXISTS projects_idempotency_key_idx
      ON projects(owner_user_id, idempotency_key);

    CREATE TABLE IF NOT EXISTS project_tasks (
      id text PRIMARY KEY,
      project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      owner_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title text NOT NULL,
      description text,
      status text NOT NULL DEFAULT 'open',
      idempotency_key text,
      created_at timestamp with time zone NOT NULL DEFAULT now(),
      updated_at timestamp with time zone NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS project_tasks_project_idx ON project_tasks(project_id);
    CREATE INDEX IF NOT EXISTS project_tasks_owner_idx ON project_tasks(owner_user_id);
    CREATE UNIQUE INDEX IF NOT EXISTS project_tasks_idempotency_key_idx
      ON project_tasks(owner_user_id, idempotency_key);

    CREATE TABLE IF NOT EXISTS project_messages (
      id text PRIMARY KEY,
      project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      task_id text REFERENCES project_tasks(id) ON DELETE CASCADE,
      owner_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content text NOT NULL,
      created_at timestamp with time zone NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS project_messages_project_idx ON project_messages(project_id);
    CREATE INDEX IF NOT EXISTS project_messages_task_idx ON project_messages(task_id);
    CREATE INDEX IF NOT EXISTS project_messages_owner_idx ON project_messages(owner_user_id);

    CREATE TABLE IF NOT EXISTS project_attachments (
      id text PRIMARY KEY,
      project_id text NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      task_id text REFERENCES project_tasks(id) ON DELETE CASCADE,
      owner_user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name text NOT NULL,
      mime_type text,
      size integer,
      url text,
      created_at timestamp with time zone NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS project_attachments_project_idx ON project_attachments(project_id);
    CREATE INDEX IF NOT EXISTS project_attachments_task_idx ON project_attachments(task_id);
    CREATE INDEX IF NOT EXISTS project_attachments_owner_idx ON project_attachments(owner_user_id);
  `);
});

const requireUser: MiddlewareHandler<{ Variables: AppVariables }> = async (
  context,
  next,
) => {
  const id = context.req.header("x-test-user") ?? "";
  context.set("actor", {
    id,
    email: `${id}@example.test`,
    name: "Project Test Person",
    role: "user",
  });
  await next();
};

const app = new Hono<{ Variables: AppVariables }>();
app.route(
  "/api/projects",
  createProjectRoutes(createProjectStore(database), requireUser),
);

const call = (user: string, path: string, method = "GET", body?: unknown) =>
  app.request(`/api/projects${path}`, {
    method,
    headers: { "x-test-user": user, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

async function seedPerson() {
  const id = `projects-${suite}-${randomUUID()}`;
  await database.insert(users).values({ id, email: `${id}@example.test` });
  people.push(id);
  return id;
}

async function countProjects(owner: string) {
  const [row] = await database.execute<{ count: string }>(sql`
    SELECT count(*)::text AS count FROM projects WHERE owner_user_id = ${owner}
  `);
  return Number(row.count);
}

const ownerList = () =>
  people.length > 0
    ? sql.join(
        people.map((p) => sql`${p}`),
        sql`, `,
      )
    : sql`NULL`;

afterAll(async () => {
  await database.execute(
    sql`DELETE FROM project_attachments WHERE owner_user_id IN (${ownerList()})`,
  );
  await database.execute(
    sql`DELETE FROM project_messages WHERE owner_user_id IN (${ownerList()})`,
  );
  await database.execute(
    sql`DELETE FROM project_tasks WHERE owner_user_id IN (${ownerList()})`,
  );
  await database.execute(
    sql`DELETE FROM projects WHERE owner_user_id IN (${ownerList()})`,
  );
  if (people.length > 0) {
    await database.delete(users).where(sql`${users.id} IN (${ownerList()})`);
  }
  await database.$client.close();
});

describe("projects", () => {
  test("create, list, get, update and archive a project", async () => {
    const owner = await seedPerson();

    const created = await call(owner, "", "POST", {
      title: "The spec project",
      description: "All the spec work.",
    });
    expect(created.status).toBe(200);
    const project = (await created.json()) as {
      project: { id: string; title: string };
    };
    expect(project.project.title).toBe("The spec project");

    const listed = await call(owner, "", "GET");
    expect(listed.status).toBe(200);
    const { projects } = (await listed.json()) as {
      projects: { id: string }[];
    };
    expect(projects).toHaveLength(1);
    expect(projects[0].id).toBe(project.project.id);

    const got = await call(owner, `/${project.project.id}`, "GET");
    expect(got.status).toBe(200);
    const { project: gotProject } = (await got.json()) as {
      project: { id: string; title: string; status: string };
    };
    expect(gotProject.id).toBe(project.project.id);
    expect(gotProject.status).toBe("open");

    const updated = await call(owner, `/${project.project.id}`, "PATCH", {
      title: "Renamed",
      status: "archived",
    });
    expect(updated.status).toBe(200);
    const { project: updatedProject } = (await updated.json()) as {
      project: { title: string; status: string };
    };
    expect(updatedProject.title).toBe("Renamed");
    expect(updatedProject.status).toBe("archived");

    expect(await countProjects(owner)).toBe(1);
  });

  test("another person's project is answered like no project", async () => {
    const owner = await seedPerson();
    const stranger = await seedPerson();

    const created = await call(owner, "", "POST", { title: "Mine" });
    const { project } = (await created.json()) as { project: { id: string } };

    for (const [path, method] of [
      [`/${project.id}`, "GET"],
      [`/${project.id}`, "PATCH"],
    ] as const) {
      const response = await call(stranger, path, method);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        error: "Couldn't find that project.",
      });
    }

    const listed = await call(stranger, "", "GET");
    expect(await listed.json()).toEqual({ projects: [] });
  });

  test("create with idempotency key dedupes repeat calls", async () => {
    const owner = await seedPerson();

    const first = await call(owner, "", "POST", {
      title: "Idempotent",
      idempotencyKey: "key-one",
    });
    expect(first.status).toBe(200);
    const id = ((await first.json()) as { project: { id: string } }).project.id;

    const second = await call(owner, "", "POST", {
      title: "Different title",
      idempotencyKey: "key-one",
    });
    expect(second.status).toBe(200);
    expect(
      ((await second.json()) as { project: { id: string } }).project.id,
    ).toBe(id);

    expect(await countProjects(owner)).toBe(1);
  });

  test("validation errors are refused with 400", async () => {
    const owner = await seedPerson();

    const empty = await call(owner, "", "POST", { title: "" });
    expect(empty.status).toBe(400);

    const badPatch = await call(owner, "/does-not-exist", "PATCH", {
      title: "",
    });
    expect(badPatch.status).toBe(404);
  });

  test("unknown project is 404", async () => {
    const owner = await seedPerson();
    const response = await call(owner, `/${randomUUID()}`, "GET");
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: "Couldn't find that project.",
    });
  });
});

describe("tasks", () => {
  test("create, list, get and update a task inside a project", async () => {
    const owner = await seedPerson();
    const { project } = (await (
      await call(owner, "", "POST", { title: "Project for tasks" })
    ).json()) as { project: { id: string } };

    const created = await call(owner, `/${project.id}/tasks`, "POST", {
      title: "Write the spec",
      status: "open",
    });
    expect(created.status).toBe(200);
    const task = (await created.json()) as {
      task: { id: string; title: string; status: string };
    };
    expect(task.task.title).toBe("Write the spec");
    expect(task.task.status).toBe("open");

    const listed = await call(owner, `/${project.id}/tasks`, "GET");
    expect(await listed.json()).toMatchObject({
      tasks: [{ id: task.task.id, title: "Write the spec" }],
    });

    const got = await call(
      owner,
      `/${project.id}/tasks/${task.task.id}`,
      "GET",
    );
    expect(await got.json()).toMatchObject({
      task: { id: task.task.id, status: "open" },
    });

    const updated = await call(
      owner,
      `/${project.id}/tasks/${task.task.id}`,
      "PATCH",
      { status: "completed" },
    );
    expect(await updated.json()).toMatchObject({
      task: { id: task.task.id, status: "completed" },
    });
  });

  test("task idempotency key dedupes", async () => {
    const owner = await seedPerson();
    const { project } = (await (
      await call(owner, "", "POST", { title: "P" })
    ).json()) as { project: { id: string } };

    const first = await call(owner, `/${project.id}/tasks`, "POST", {
      title: "T",
      idempotencyKey: "task-key",
    });
    const id = ((await first.json()) as { task: { id: string } }).task.id;

    const second = await call(owner, `/${project.id}/tasks`, "POST", {
      title: "Changed",
      idempotencyKey: "task-key",
    });
    expect(((await second.json()) as { task: { id: string } }).task.id).toBe(
      id,
    );
    const listed = await call(owner, `/${project.id}/tasks`, "GET");
    expect(await listed.json()).toMatchObject({ tasks: [{ id }] });
  });

  test("a task belongs to its project and is invisible to strangers", async () => {
    const owner = await seedPerson();
    const stranger = await seedPerson();
    const { project } = (await (
      await call(owner, "", "POST", { title: "P" })
    ).json()) as { project: { id: string } };
    const { task } = (await (
      await call(owner, `/${project.id}/tasks`, "POST", { title: "T" })
    ).json()) as { task: { id: string } };

    const response = await call(
      stranger,
      `/${project.id}/tasks/${task.id}`,
      "GET",
    );
    expect(response.status).toBe(404);
  });
});

describe("messages and attachments", () => {
  test("create and list messages scoped to a project and a task", async () => {
    const owner = await seedPerson();
    const { project } = (await (
      await call(owner, "", "POST", { title: "P" })
    ).json()) as { project: { id: string } };
    const { task } = (await (
      await call(owner, `/${project.id}/tasks`, "POST", { title: "T" })
    ).json()) as { task: { id: string } };

    const posted = await call(
      owner,
      `/${project.id}/tasks/${task.id}/messages`,
      "POST",
      { content: "Hello from the task." },
    );
    expect(posted.status).toBe(200);
    const message = (await posted.json()) as {
      message: { id: string; content: string; taskId: string | null };
    };
    expect(message.message.content).toBe("Hello from the task.");
    expect(message.message.taskId).toBe(task.id);

    const listed = await call(
      owner,
      `/${project.id}/tasks/${task.id}/messages`,
      "GET",
    );
    expect(await listed.json()).toMatchObject({
      messages: [{ id: message.message.id, content: "Hello from the task." }],
    });

    const projectMessages = await call(owner, `/${project.id}/messages`, "GET");
    expect(await projectMessages.json()).toMatchObject({
      messages: [{ id: message.message.id }],
    });
  });

  test("create and list attachments scoped to a project and a task", async () => {
    const owner = await seedPerson();
    const { project } = (await (
      await call(owner, "", "POST", { title: "P" })
    ).json()) as { project: { id: string } };
    const { task } = (await (
      await call(owner, `/${project.id}/tasks`, "POST", { title: "T" })
    ).json()) as { task: { id: string } };

    const posted = await call(
      owner,
      `/${project.id}/tasks/${task.id}/attachments`,
      "POST",
      {
        name: "spec.pdf",
        mimeType: "application/pdf",
        size: 1234,
        url: "https://example.test/spec.pdf",
      },
    );
    expect(posted.status).toBe(200);
    const attachment = (await posted.json()) as {
      attachment: { id: string; name: string; taskId: string | null };
    };
    expect(attachment.attachment.name).toBe("spec.pdf");
    expect(attachment.attachment.taskId).toBe(task.id);

    const listed = await call(
      owner,
      `/${project.id}/tasks/${task.id}/attachments`,
      "GET",
    );
    expect(await listed.json()).toMatchObject({
      attachments: [{ id: attachment.attachment.id, name: "spec.pdf" }],
    });
  });

  test("messages and attachments of another person's project are 404", async () => {
    const owner = await seedPerson();
    const stranger = await seedPerson();
    const { project } = (await (
      await call(owner, "", "POST", { title: "P" })
    ).json()) as { project: { id: string } };

    const response = await call(stranger, `/${project.id}/messages`, "GET");
    expect(response.status).toBe(404);
    const response2 = await call(stranger, `/${project.id}/attachments`, "GET");
    expect(response2.status).toBe(404);
  });
});
