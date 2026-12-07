import { integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { siteVersionsTable } from "./site-versions-table";

/**
 * The files in each version: a path and the hash of its content, which is
 * stored once in R2 at `site-files/<content hash>`. Copying a version (a
 * draft, a backup, a restore) copies these rows, never the files.
 */
export const siteVersionFilesTable = sqliteTable(
  "site_version_files",
  {
    versionId: text("version_id")
      .notNull()
      .references(() => siteVersionsTable.id, { onDelete: "cascade" }),
    /** Path in the site folder, e.g. `pages/index.html`. */
    filePath: text("file_path").notNull(),
    /** Cloudflare's Direct Upload asset hash (`site-publisher/published-site-assets-upload.ts`). */
    contentHash: text("content_hash").notNull(),
    /** Bytes. */
    size: integer("size").notNull(),
  },
  (table) => [primaryKey({ columns: [table.versionId, table.filePath] })],
);
