import {
  boolean,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { jsonb } from "./json";

export const customers = pgTable(
  "customers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    companyId: text("company_id").notNull(),
    name: text("name").notNull(),
    email: text("email"),
    status: text("status").notNull().default("active"),
    tags: text("tags").array().default([]),
    notes: text("notes"),
    activityTimestamp: timestamp("activity_timestamp", {
      withTimezone: true,
    }).defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow(),
    metadata: jsonb("metadata").default({}),
  },
  (table) => [
    uniqueIndex("customers_email_company_unique").on(
      table.companyId,
      table.email,
    ),
  ],
);

export type Customer = {
  id: string;
  companyId: string;
  name: string;
  email: string | null;
  status: string;
  tags: string[];
  notes: string | null;
  activityTimestamp: Date;
  createdAt: Date;
  updatedAt: Date;
  metadata: Record<string, unknown>;
};

export type NewCustomerInput = {
  name: string;
  email: string | null;
  status?: string;
  tags?: string[];
  ownerAgentId?: string | null;
};

export type CustomerPatch = Partial<{
  name: string;
  status: string;
  tags: string[];
  notes: string;
}>;
