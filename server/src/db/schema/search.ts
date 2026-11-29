import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const searchIndex = pgTable(
  "search_index",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").notNull(),
    refType: text("ref_type").notNull(),
    refId: text("ref_id").notNull(),
    source: text("source").notNull(),
    sourceRevision: text("source_revision").notNull(),
    title: text("title").notNull(),
    snippet: text("snippet").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("search_index_kind_idx").on(table.kind),
    index("search_index_ref_idx").on(table.refType, table.refId),
    index("search_index_source_idx").on(table.source),
  ],
);
