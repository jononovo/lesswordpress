import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const SUBMISSION_STATUSES = ["new", "reviewed", "archived"] as const;

export const submissionsTable = sqliteTable(
  "submissions",
  {
    id: text("id").primaryKey(),
    siteId: text("site_id"),
    formType: text("form_type").notNull(),
    pagePath: text("page_path"),
    payload: text("payload", { mode: "json" }).$type<Record<string, unknown>>().notNull(),
    contactEmail: text("contact_email"),
    status: text("status", { enum: SUBMISSION_STATUSES }).notNull().default("new"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    userAgent: text("user_agent"),
    referer: text("referer"),
    ipHash: text("ip_hash"),
  },
  // The inbox lists the newest first.
  (table) => [index("submissions_created_at_index").on(table.createdAt)],
);
