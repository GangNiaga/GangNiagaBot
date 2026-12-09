import {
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

export const workflowRun = pgTable(
  "workflow_run",
  {
    id: text("id").primaryKey(),
    workflowId: text("workflow_id").notNull(),
    versionId: integer("version_id").notNull(),
    status: text("status").notNull().default("pending"),
    input: text("input").notNull(),
    output: text("output"),
    idempotencyKey: text("idempotency_key").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("workflow_run_idempotency_idx").on(table.idempotencyKey),
    index("workflow_run_workflow_idx").on(table.workflowId),
  ],
);

export const workflowStep = pgTable(
  "workflow_step",
  {
    id: text("id").primaryKey(),
    runId: text("run_id").notNull(),
    stepId: text("step_id").notNull(),
    kind: text("kind").notNull(),
    effect: text("effect").notNull(),
    status: text("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    providerId: text("provider_id"),
    idempotencyKey: text("idempotency_key"),
    lastError: text("last_error"),
    output: text("output"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("workflow_step_run_step_idx").on(table.runId, table.stepId),
  ],
);

export const workflowDispatchIntent = pgTable("workflow_dispatch_intent", {
  id: text("id").primaryKey(),
  runId: text("run_id").notNull(),
  stepId: text("step_id").notNull(),
  attempt: integer("attempt").notNull(),
  idempotencyKey: text("idempotency_key").notNull(),
  effect: text("effect").notNull(),
  providerId: text("provider_id"),
  payload: text("payload"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const workflowExternalReceipt = pgTable("workflow_external_receipt", {
  id: text("id").primaryKey(),
  runId: text("run_id").notNull(),
  stepId: text("step_id").notNull(),
  attempt: integer("attempt").notNull(),
  idempotencyKey: text("idempotency_key").notNull(),
  providerId: text("provider_id"),
  status: text("status").notNull(),
  output: text("output"),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
