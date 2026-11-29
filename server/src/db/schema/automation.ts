import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { users } from "./core";

export const workflowStatus = pgEnum("workflow_status", [
  "active",
  "paused",
  "completed",
]);

export const workflowNodeKind = pgEnum("workflow_node_kind", [
  "tool",
  "condition",
  "approval",
  "delay",
]);

export const workflowNode = pgTable("workflow_node", {
  id: text("id").primaryKey(),
  workflowId: text("workflow_id").notNull(),
  kind: workflowNodeKind("kind").notNull(),
  config: text("config").notNull(),
  outputSchema: text("output_schema").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const workflowEdge = pgTable("workflow_edge", {
  id: text("id").primaryKey(),
  workflowId: text("workflow_id").notNull(),
  from: text("from").notNull(),
  to: text("to").notNull(),
  branch: text("branch"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const workflowRevision = pgTable(
  "workflow_revision",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    workflowId: text("workflow_id").notNull(),
    version: integer("version").notNull().default(1),
    graph: text("graph").notNull(),
    description: text("description"),
    createdBy: text("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    workflowStatus: workflowStatus("status").notNull().default("active"),
  },
  (table) => [
    index("workflow_revision_workflow_idx").on(table.workflowId),
    uniqueIndex("workflow_revision_version_idx").on(
      table.workflowId,
      table.version,
    ),
  ],
);

export const workflow = pgTable(
  "workflow",
  {
    id: text("id").primaryKey(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    currentRevision: integer("current_revision").notNull().default(0),
    status: workflowStatus("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("workflow_owner_idx").on(table.ownerUserId)],
);
