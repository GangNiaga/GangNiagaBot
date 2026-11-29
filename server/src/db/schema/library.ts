import {
  type AnyPgColumn,
  boolean,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const libraryFolders = pgTable(
  "library_folders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    parentId: uuid("parent_id").references(
      (): AnyPgColumn => libraryFolders.id,
      { onDelete: "cascade" },
    ),
    ownerScope: text("owner_scope").notNull(),
    resourceRefId: text("resource_ref_id").notNull(),
    revision: integer("revision").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("library_folders_parent_id_idx").on(table.parentId),
    index("library_folders_owner_scope_idx").on(table.ownerScope),
    index("library_folders_resource_ref_id_idx").on(table.resourceRefId),
  ],
);

export const libraryFolderEntries = pgTable(
  "library_folder_entries",
  {
    folderId: uuid("folder_id")
      .notNull()
      .references(() => libraryFolders.id, { onDelete: "cascade" }),
    entryId: text("entry_id").notNull(),
    entryType: text("entry_type").notNull(), // "file" | "folder"
    revision: integer("revision").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.folderId, table.entryId] }),
    index("library_folder_entries_entry_type_idx").on(table.entryType),
  ],
);

export const libraryFavorites = pgTable(
  "library_favorites",
  {
    userId: text("user_id").notNull(),
    resourceRefId: text("resource_ref_id").notNull(),
    addedAt: timestamp("added_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.resourceRefId] }),
    index("library_favorites_user_id_idx").on(table.userId),
  ],
);

export const libraryRecent = pgTable(
  "library_recent",
  {
    userId: text("user_id").notNull(),
    resourceRefId: text("resource_ref_id").notNull(),
    accessedAt: timestamp("accessed_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.resourceRefId] }),
    index("library_recent_user_id_idx").on(table.userId),
  ],
);
