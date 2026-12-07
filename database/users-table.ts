import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** The roles a member can hold. What each role may do is in `builder-worker/role-permissions/`. */
export const MEMBER_ROLES = ["admin", "editor", "news-contributor"] as const;

export type MemberRole = (typeof MEMBER_ROLES)[number];

/**
 * The install's members: the people Cloudflare Access lets into the
 * builder, by email (trimmed and lower-cased), with their role. An install
 * is one organization, so there is no organizations table.
 */
export const usersTable = sqliteTable("users", {
  email: text("email").primaryKey(),
  role: text("role", { enum: MEMBER_ROLES }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
