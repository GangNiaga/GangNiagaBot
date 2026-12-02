import { relations } from "drizzle-orm";
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { agents } from "./core";

export const modelPolicies = pgTable(
  "model_policies",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentId: text("agent_id").references(() => agents.id, {
      onDelete: "cascade",
    }),
    primaryAccountId: text("primary_account_id").notNull(),
    primaryModelId: text("primary_model_id").notNull(),
    fallbacks: jsonb("fallbacks").notNull().$type<ModelChoice[]>().default([]),
    allowPaidFallback: boolean("allow_paid_fallback").notNull().default(false),
    maxRunCostMinor: integer("max_run_cost_minor").notNull().default(0),
    currency: text("currency").notNull().default("USD"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (_table) => [],
);

export const modelBudgetReservations = pgTable(
  "model_budget_reservations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: text("run_id").notNull(),
    maximumMinor: integer("maximum_minor").notNull(),
    currency: text("currency").notNull(),
    actualMinor: integer("actual_minor"),
    status: text("status").notNull().default("reserved"),
    reservedAt: timestamp("reserved_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    settledAt: timestamp("settled_at", { withTimezone: true }),
  },
  (_table) => [],
);

export type ModelChoice = {
  accountId: string;
  modelId: string;
};

export type AgentModelPolicy = {
  primary: ModelChoice;
  fallbacks: ModelChoice[];
  allowPaidFallback: boolean;
  maxRunCostMinor: number;
  currency: string;
};

export const modelPoliciesRelations = relations(modelPolicies, ({ one }) => ({
  agent: one(agents, {
    fields: [modelPolicies.agentId],
    references: [agents.id],
  }),
}));
