import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { sitesTable } from "./sites-table";

/**
 * How a version came about: created from the site template, imported from
 * a site's files, saved as a backup, opened as the draft (a draft becomes
 * `publish` when it is published), or restored from an older version.
 */
export const SITE_VERSION_KINDS = ["template", "import", "backup", "draft", "publish", "restore"] as const;

export type SiteVersionKind = (typeof SITE_VERSION_KINDS)[number];

/** A version of a site: its files are listed in `site_version_files`. */
export const siteVersionsTable = sqliteTable(
  "site_versions",
  {
    id: text("id").primaryKey(),
    siteId: text("site_id")
      .notNull()
      .references(() => sitesTable.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: SITE_VERSION_KINDS }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    /** The member's email. */
    createdBy: text("created_by").notNull(),
  },
  (table) => [index("site_versions_site_id_index").on(table.siteId)],
);

export type SiteVersionRecord = typeof siteVersionsTable.$inferSelect;
