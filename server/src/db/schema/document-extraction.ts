import {
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./core";

export const documentExtractions = pgTable(
  "document_extractions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    fileRef: text("file_ref").notNull(),
    schemaId: text("schema_id").notNull(),
    extractionId: text("extraction_id").notNull().unique(),
    status: text("status").notNull().default("pending"), // pending, processing, completed, failed
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("document_extractions_file_ref_idx").on(table.fileRef),
    index("document_extractions_schema_id_idx").on(table.schemaId),
    index("document_extractions_extraction_id_idx").on(table.extractionId),
    index("document_extractions_owner_idx").on(table.ownerUserId),
  ],
);

export const extractedFields = pgTable(
  "extracted_fields",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    extractionId: text("extraction_id")
      .notNull()
      .references(() => documentExtractions.extractionId, {
        onDelete: "cascade",
      }),
    name: text("name").notNull(),
    value: text("value"),
    pageNumber: integer("page_number"),
    bounds: text("bounds"), // JSON string: [x1, y1, x2, y2] normalized 0..1
    sourceRevision: text("source_revision").notNull(),
    status: text("status").notNull().default("suggested"), // suggested, unreadable, confirmed
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("extracted_fields_extraction_id_idx").on(table.extractionId),
    index("extracted_fields_name_idx").on(table.name),
  ],
);

export const documentReviews = pgTable(
  "document_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    extractionId: text("extraction_id")
      .notNull()
      .references(() => documentExtractions.extractionId, {
        onDelete: "cascade",
      }),
    fieldName: text("field_name").notNull(),
    oldValue: text("old_value"),
    newValue: text("new_value").notNull(),
    reviewedBy: text("reviewed_by").notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    sourceRevision: text("source_revision").notNull(),
  },
  (table) => [
    index("document_reviews_extraction_id_idx").on(table.extractionId),
    index("document_reviews_field_name_idx").on(table.fieldName),
  ],
);
