import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { sitesTable } from "./sites-table";

/** Every change the builder makes, as hosted LessWordPress names them, plus the changes it adds. */
export const AUDIT_ACTIONS = [
  "site.create",
  "site.update",
  "site.delete",
  "site.lock",
  "site.unlock",
  "file.save",
  "file.move",
  "version.create",
  "version.restore",
  "version.publish",
  "version.discard",
  "version.upload",
  "image.upload",
  "image.delete",
  "member.add",
  "member.update",
  "member.remove",
  "submission.update",
  "master-file.save",
  "published-site.deploy",
  "published-site.preview",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export const auditLogTable = sqliteTable(
  "audit_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** The member who made the change. */
    actorEmail: text("actor_email").notNull(),
    action: text("action", { enum: AUDIT_ACTIONS }).notNull(),
    /** Set to null when the site is deleted; the `site.delete` row keeps the site's id in `target`. */
    siteId: text("site_id").references(() => sitesTable.id, { onDelete: "set null" }),
    target: text("target"),
    metadata: text("metadata", { mode: "json" }).$type<Record<string, unknown>>(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("audit_log_site_id_created_at_index").on(table.siteId, table.createdAt)],
);
