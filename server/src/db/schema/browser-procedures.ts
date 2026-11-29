import { integer, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { users } from "./core";

export const browserProcedures = pgTable("browser_procedures", {
  id: uuid("id").primaryKey().defaultRandom(),
  recordingId: text("recording_id").notNull(),
  revision: integer("revision").notNull().default(1),
  name: text("name").notNull(),
  parameters: text("parameters").notNull(),
  allowedOrigins: text("allowed_origins").array().notNull().default([]),
  preconditions: text("preconditions").array().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type BrowserProcedure = {
  id: string;
  recordingId: string;
  revision: number;
  name: string;
  parameters: { name: string; kind: "text" | "number" | "date" }[];
  allowedOrigins: string[];
  preconditions: string[];
};

export type InsertBrowserProcedure = {
  recordingId: string;
  revision: number;
  name: string;
  parameters: { name: string; kind: "text" | "number" | "date" }[];
  allowedOrigins: string[];
  preconditions: string[];
};
