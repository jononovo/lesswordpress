import { eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { usersTable, type MemberRole } from "../../database/users-table";

/** Emails are kept trimmed and lower-cased, so one person is one member however they type it. */
export function normalizeMemberEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function findMemberRole(database: DrizzleD1Database, memberEmail: string): Promise<MemberRole | undefined> {
  const [member] = await database
    .select({ role: usersTable.role })
    .from(usersTable)
    .where(eq(usersTable.email, normalizeMemberEmail(memberEmail)))
    .limit(1);
  return member?.role;
}
