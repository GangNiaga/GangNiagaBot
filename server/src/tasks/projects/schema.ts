import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { users } from "../../db/schema/core";

/*
 * Project and project-scoped task management. Projects group tasks, and both can carry
 * actor-scoped messages and attachments. Every row is owned by one person; another person's
 * project is the same as no project.
 *
 * These tables are declared here for type documentation and migration generation. Queries run
 * against them through raw SQL in store.ts so the module stays self-contained without registering
 * tables in the shared schema index.
 */

export const projects = pgTable(
  "projects",
  {
    id: text("id").primaryKey(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    idempotencyKey: text("idempotency_key"),
    status: text("status").notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("projects_owner_idx").on(table.ownerUserId),
    uniqueIndex("projects_idempotency_key_idx").on(
      table.ownerUserId,
      table.idempotencyKey,
    ),
  ],
);

export const projectTasks = pgTable(
  "project_tasks",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    status: text("status").notNull().default("open"),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("project_tasks_project_idx").on(table.projectId),
    index("project_tasks_owner_idx").on(table.ownerUserId),
    uniqueIndex("project_tasks_idempotency_key_idx").on(
      table.ownerUserId,
      table.idempotencyKey,
    ),
  ],
);

export const projectMessages = pgTable(
  "project_messages",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    taskId: text("task_id").references(() => projectTasks.id, {
      onDelete: "cascade",
    }),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    content: text("content").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("project_messages_project_idx").on(table.projectId),
    index("project_messages_task_idx").on(table.taskId),
    index("project_messages_owner_idx").on(table.ownerUserId),
  ],
);

export const projectAttachments = pgTable(
  "project_attachments",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    taskId: text("task_id").references(() => projectTasks.id, {
      onDelete: "cascade",
    }),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    mimeType: text("mime_type"),
    size: integer("size"),
    url: text("url"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("project_attachments_project_idx").on(table.projectId),
    index("project_attachments_task_idx").on(table.taskId),
    index("project_attachments_owner_idx").on(table.ownerUserId),
  ],
);
