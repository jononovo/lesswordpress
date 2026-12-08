import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * One row per site. `id` is the site's slug: a DNS name (lowercase letters
 * and digits joined by single hyphens, at most 30 characters) that names
 * its published Worker, so it never changes.
 */
export const sitesTable = sqliteTable("sites", {
  id: text("id").primaryKey(),
  displayName: text("display_name").notNull(),
  /** The `site_versions` row visitors see once the site is published. */
  liveVersion: text("live_version").notNull(),
  /** The version the builder edits, copied from the live one on the first save after a publish. Null when there is no draft. */
  draftVersion: text("draft_version"),
  /**
   * How many changes the live version has had, its file list's included: a
   * publish, a restore, an upload, and each save that goes straight to it.
   * The batch that makes a change adds one.
   */
  liveVersionChangeCount: integer("live_version_change_count").notNull().default(0),
  /**
   * `liveVersionChangeCount` as it was when the browser built the version it
   * last put online; null until the site is first put online. While the
   * two differ, the site isn't online as it is.
   */
  onlineLiveVersionChangeCount: integer("online_live_version_change_count"),
  /** Set while the site is locked: only new news articles and image uploads still work. */
  lockedAt: integer("locked_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export type SiteRecord = typeof sitesTable.$inferSelect;
